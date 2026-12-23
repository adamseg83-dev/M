import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import zlib from 'zlib';
import { build as viteBuild, defineConfig, type Plugin } from 'vite';

const rootDir = path.dirname(fileURLToPath(import.meta.url));

interface CompiledAPKPayload {
  indexHtml: string;
  appJs: string;
  styleCss: string;
}

function getLatestSrcMtime(dir: string): number {
  let latest = 0;
  if (!fs.existsSync(dir)) return 0;
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      const sub = getLatestSrcMtime(full);
      if (sub > latest) latest = sub;
    } else {
      const st = fs.statSync(full);
      if (st.mtimeMs > latest) latest = st.mtimeMs;
    }
  }
  return latest;
}

function collectProjectSourceFiles(): Record<string, string> {
  const files: Record<string, string> = {};
  const rootFiles = [
    'index.html',
    'metadata.json',
    'package.json',
    'tsconfig.json',
    'vite.config.ts',
    'server.ts',
    '.env.example',
    '.gitignore',
  ];
  const isBinaryAsset = (name: string) =>
    /\.(png|jpe?g|webp|gif|ico|bmp|tga|woff2?|mp3|wav|ogg|bin)$/i.test(name);
  for (const rel of rootFiles) {
    const abs = path.resolve(rootDir, rel);
    if (fs.existsSync(abs) && fs.statSync(abs).isFile()) {
      files[rel] = fs.readFileSync(abs, 'utf-8');
    }
  }
  const walkDir = (relDir: string) => {
    const absDir = path.resolve(rootDir, relDir);
    if (!fs.existsSync(absDir)) return;
    const entries = fs.readdirSync(absDir, { withFileTypes: true });
    for (const entry of entries) {
      if (entry.name === 'node_modules' || entry.name === 'dist' || entry.name === '.DS_Store') continue;
      const relPath = `${relDir}/${entry.name}`;
      if (entry.isDirectory()) {
        walkDir(relPath);
      } else if (entry.isFile()) {
        const absFile = path.resolve(rootDir, relPath);
        if (isBinaryAsset(entry.name)) {
          files[relPath] = `__b64__:${fs.readFileSync(absFile).toString('base64')}`;
        } else {
          files[relPath] = fs.readFileSync(absFile, 'utf-8');
        }
      }
    }
  };
  walkDir('docs');
  walkDir('public');
  walkDir('src');
  return files;
}

function sourceArchivePlugin(): Plugin {
  const VIRTUAL_ID = 'virtual:source-archive';
  const RESOLVED_ID = `\0${VIRTUAL_ID}`;
  return {
    name: 'mmd-source-archive',
    configureServer(server) {
      server.middlewares.use('/source-archive.json', (req, res) => {
        try {
          const files = collectProjectSourceFiles();
          const rawBuf = Buffer.from(JSON.stringify(files), 'utf-8');
          const acceptEnc = String(req.headers['accept-encoding'] || '');
          res.statusCode = 200;
          res.setHeader('Content-Type', 'application/json; charset=utf-8');
          res.setHeader('Cache-Control', 'no-store');
          if (acceptEnc.includes('gzip')) {
            const gz = zlib.gzipSync(rawBuf, { level: 5 });
            res.setHeader('Content-Encoding', 'gzip');
            res.setHeader('Content-Length', String(gz.length));
            res.end(gz);
          } else {
            res.setHeader('Content-Length', String(rawBuf.length));
            res.end(rawBuf);
          }
        } catch (err) {
          res.statusCode = 500;
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify({ error: err instanceof Error ? err.message : 'Source snapshot failed' }));
        }
      });
    },
    resolveId(id) {
      if (id === VIRTUAL_ID) return RESOLVED_ID;
      return null;
    },
    load(id) {
      if (id === RESOLVED_ID) {
        const files = collectProjectSourceFiles();
        return `export default ${JSON.stringify(files)};`;
      }
      return null;
    },
  };
}

function emptySourceArchivePlugin(): Plugin {
  const VIRTUAL_ID = 'virtual:source-archive';
  const RESOLVED_ID = `\0${VIRTUAL_ID}`;
  return {
    name: 'mmd-source-archive-empty',
    resolveId(id) {
      if (id === VIRTUAL_ID) return RESOLVED_ID;
      return null;
    },
    load(id) {
      if (id === RESOLVED_ID) {
        return 'export default {};';
      }
      return null;
    },
  };
}

function buildOfflineIndexHtml(rawHtml: string): string {
  // Strip Vite dev/ESM module scripts, external Google Fonts links, and special chars (&, em-dash) that can break APK XML generators
  const cleaned = rawHtml
    .replace(/<script\b[^>]*type=["']module["'][^>]*>[\s\S]*?<\/script>/gi, '')
    .replace(/<script\b[^>]*src=["']\/?assets\/[^>]*>[\s\S]*?<\/script>/gi, '')
    .replace(/<link\b[^>]*rel=["'](stylesheet|manifest|icon|apple-touch-icon|modulepreload)["'][^>]*>/gi, '')
    .replace(/<link\b[^>]*fonts\.googleapis\.com[^>]*>/gi, '')
    .replace(/<link\b[^>]*fonts\.gstatic\.com[^>]*>/gi, '')
    .replace(/<title>[\s\S]*?<\/title>/i, '<title>MMD Studio</title>')
    .replace(
      /<meta\b[^>]*name=["']description["'][^>]*>/i,
      '<meta name="description" content="Offline MMD 3D Model, Motion and Physics Studio" />'
    )
    .replace(
      /<meta\b[^>]*property=["']og:title["'][^>]*>/i,
      '<meta property="og:title" content="MMD Studio" />'
    )
    .replace(
      /<meta\b[^>]*property=["']og:description["'][^>]*>/i,
      '<meta property="og:description" content="Offline MMD 3D Model, Motion and Physics Studio" />'
    )
    .replace(
      '</head>',
      [
        '    <meta name="color-scheme" content="dark" />',
        '    <link rel="icon" type="image/png" sizes="512x512" href="./icon.png" />',
        '    <link rel="manifest" href="./manifest.json" />',
        '    <link rel="stylesheet" href="./style.css" />',
        '  </head>',
      ].join('\n')
    )
    .replace(
      '</body>',
      ['    <script src="./app.js"></script>', '  </body>'].join('\n')
    )
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  return cleaned;
}

async function compileFreeWebToAPKPayload(): Promise<CompiledAPKPayload> {
  const prevFlag = process.env.MMD_APK_SUBBUILD;
  process.env.MMD_APK_SUBBUILD = '1';
  try {
    const result = await viteBuild({
      configFile: false,
      base: './',
      root: rootDir,
      logLevel: 'silent',
      plugins: [react(), tailwindcss(), emptySourceArchivePlugin()],
      resolve: {
        alias: {
          '@': rootDir,
        },
      },
      esbuild: {
        legalComments: 'none',
        drop: ['debugger'],
      },
      define: {
        'import.meta.url': '""',
        'import.meta.env.DEV': 'false',
        'import.meta.env.PROD': 'true',
        'import.meta.env.MODE': '"production"',
        'import.meta': '{}',
      },
      build: {
        target: 'es2020',
        minify: 'esbuild',
        sourcemap: false,
        reportCompressedSize: false,
        write: false,
        emptyOutDir: false,
        cssCodeSplit: false,
        assetsInlineLimit: 10 * 1024 * 1024,
        rollupOptions: {
          output: {
            format: 'iife',
            inlineDynamicImports: true,
          },
        },
      },
    });

    const outputs = Array.isArray(result) ? result[0].output : (result as { output: any[] }).output;
    let appJs = '';
    let styleCss = '';
    let rawHtml = fs.readFileSync(path.resolve(rootDir, 'index.html'), 'utf-8');

    for (const item of outputs) {
      if (item.type === 'chunk' && (item.isEntry || !appJs)) {
        appJs = item.code || '';
      } else if (item.type === 'asset') {
        if (item.fileName.endsWith('.css')) {
          styleCss += typeof item.source === 'string' ? item.source : '';
        } else if (item.fileName === 'index.html') {
          rawHtml = typeof item.source === 'string' ? item.source : rawHtml;
        }
      }
    }

    if (!appJs || appJs.length < 50_000) {
      throw new Error(`FreeWebToAPK build produced invalid app.js (${appJs.length} bytes).`);
    }

    return {
      indexHtml: buildOfflineIndexHtml(rawHtml),
      appJs,
      styleCss,
    };
  } finally {
    if (prevFlag === undefined) {
      delete process.env.MMD_APK_SUBBUILD;
    } else {
      process.env.MMD_APK_SUBBUILD = prevFlag;
    }
  }
}

function freewebtoapkPackagerPlugin(): Plugin {
  let cachedJsonBuf: Buffer | null = null;
  let cachedGzipBuf: Buffer | null = null;
  let cachedMtime = 0;
  let inFlightBuild: Promise<void> | null = null;

  const getCurrentSourceMtime = () => {
    const statMtime = (rel: string) => {
      const p = path.resolve(rootDir, rel);
      return fs.existsSync(p) ? fs.statSync(p).mtimeMs : 0;
    };
    return Math.max(
      getLatestSrcMtime(path.resolve(rootDir, 'src')),
      getLatestSrcMtime(path.resolve(rootDir, 'public')),
      statMtime('index.html'),
      statMtime('vite.config.ts'),
      statMtime('package.json'),
      statMtime('tsconfig.json'),
      statMtime('metadata.json')
    );
  };

  const ensureFreshBundle = async () => {
    const currentMtime = getCurrentSourceMtime();
    if (cachedJsonBuf && cachedGzipBuf && currentMtime <= cachedMtime) {
      return;
    }
    if (inFlightBuild) {
      await inFlightBuild;
      return;
    }
    inFlightBuild = (async () => {
      const targetMtime = getCurrentSourceMtime();
      const distBundlePath = path.resolve(rootDir, 'dist', 'freewebtoapk-bundle.json');
      if (!cachedJsonBuf && fs.existsSync(distBundlePath)) {
        const distMtime = fs.statSync(distBundlePath).mtimeMs;
        if (distMtime >= targetMtime) {
          const rawBuf = fs.readFileSync(distBundlePath);
          const parsed = JSON.parse(rawBuf.toString('utf-8')) as Partial<CompiledAPKPayload>;
          if (parsed.appJs && parsed.appJs.length > 50_000 && parsed.indexHtml) {
            cachedJsonBuf = rawBuf;
            cachedGzipBuf = zlib.gzipSync(rawBuf, { level: 6 });
            cachedMtime = distMtime;
            return;
          }
        }
      }
      const payload = await compileFreeWebToAPKPayload();
      const jsonStr = JSON.stringify(payload);
      const rawBuf = Buffer.from(jsonStr, 'utf-8');
      cachedJsonBuf = rawBuf;
      cachedGzipBuf = zlib.gzipSync(rawBuf, { level: 6 });
      cachedMtime = targetMtime;
    })();
    try {
      await inFlightBuild;
    } finally {
      inFlightBuild = null;
    }
  };

  return {
    name: 'freewebtoapk-offline-packager',
    configureServer(server) {
      const warmTimer = setTimeout(() => {
        ensureFreshBundle().catch(() => {});
      }, 1200);
      if (typeof warmTimer.unref === 'function') warmTimer.unref();

      server.middlewares.use('/freewebtoapk-bundle.json', async (req, res) => {
        try {
          await ensureFreshBundle();
          if (!cachedJsonBuf || !cachedGzipBuf) {
            throw new Error('Compiled FreeWebToAPK bundle is empty.');
          }
          const acceptEnc = String(req.headers['accept-encoding'] || '');
          res.statusCode = 200;
          res.setHeader('Content-Type', 'application/json; charset=utf-8');
          res.setHeader('Cache-Control', 'no-store');
          if (acceptEnc.includes('gzip')) {
            res.setHeader('Content-Encoding', 'gzip');
            res.setHeader('Content-Length', String(cachedGzipBuf.length));
            res.end(cachedGzipBuf);
          } else {
            res.setHeader('Content-Length', String(cachedJsonBuf.length));
            res.end(cachedJsonBuf);
          }
        } catch (err) {
          res.statusCode = 500;
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify({ error: err instanceof Error ? err.message : 'APK compile failed' }));
        }
      });
    },
    async closeBundle(error?: Error) {
      if (error || process.env.MMD_APK_SUBBUILD === '1') {
        return;
      }
      const distDir = path.resolve(rootDir, 'dist');
      if (!fs.existsSync(distDir)) return;
      const payload = await compileFreeWebToAPKPayload();
      fs.writeFileSync(
        path.resolve(distDir, 'freewebtoapk-bundle.json'),
        JSON.stringify(payload),
        'utf-8'
      );
    },
  };
}

export default defineConfig(() => {
  return {
    plugins: [
      react(),
      tailwindcss(),
      sourceArchivePlugin(),
      freewebtoapkPackagerPlugin(),
      // Copies src/assets into dist/ so root-relative URLs like
      // "/src/assets/images/..." (e.g. generate_image output) still resolve
      // in production builds. Do not remove.
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(rootDir, 'dist');
          const srcAssets = path.resolve(rootDir, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
          }
        },
      },
    ],
    resolve: {
      alias: {
        '@': rootDir,
      },
    },
    server: {
      host: '0.0.0.0',
      port: 3000,
      allowedHosts: true as const,
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
