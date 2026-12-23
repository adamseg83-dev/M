import JSZip from 'jszip';
import SOURCE_FILES from 'virtual:source-archive';
import { ZipExportConfig } from '../types';
import { DEFAULT_ZIP_EXPORT_CONFIG } from './SettingsVault';
import {
  SHADER_PACK_ASSETS_README,
  SHADER_PACK_CSS,
  SHADER_PACK_ENGINE_HOOK_TS,
  SHADER_PACK_FEATURE_MANIFEST_MD,
  SHADER_PACK_TYPES_TS,
} from './ShadersFeaturePack';
import {
  adaptStageBuilderForPack,
  STAGE_PACK_ASSETS_README,
  STAGE_PACK_CSS,
  STAGE_PACK_ENGINE_HOOK_TS,
  STAGE_PACK_FEATURE_MANIFEST_MD,
  STAGE_PACK_IMPORTER_TS,
  STAGE_PACK_TYPES_TS,
} from './StagesFeaturePack';

interface CompiledAPKPayload {
  indexHtml: string;
  appJs: string;
  styleCss: string;
}

type SourceArchiveMap = Record<string, string>;

function triggerBlobDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 15000);
}

function looksLikeHtmlDocument(text: string): boolean {
  return /^\s*(?:<!doctype\s+html|<html[\s>])/i.test(text);
}

async function readTextOffline(url: string, rejectHtml = false): Promise<string | null> {
  try {
    const res = await fetch(url, { cache: 'no-store' });
    if (res.ok) {
      const contentType = (res.headers.get('content-type') || '').toLowerCase();
      if (rejectHtml && contentType.includes('text/html')) {
        return null;
      }
      const text = await res.text();
      if (rejectHtml && looksLikeHtmlDocument(text)) {
        return null;
      }
      return text;
    }
  } catch {
    // fetch() rejects file:// URLs inside Android WebView; fall back to XHR below
  }

  return await new Promise<string | null>((resolve) => {
    try {
      const xhr = new XMLHttpRequest();
      xhr.open('GET', url, true);
      xhr.onload = () => {
        if (xhr.status === 200 || (xhr.status === 0 && xhr.responseText.length > 0)) {
          const text = xhr.responseText;
          if (rejectHtml && looksLikeHtmlDocument(text)) {
            resolve(null);
            return;
          }
          resolve(text);
        } else {
          resolve(null);
        }
      };
      xhr.onerror = () => resolve(null);
      xhr.send();
    } catch {
      resolve(null);
    }
  });
}

async function getLatestSourceFiles(preferLiveServerSource: boolean): Promise<SourceArchiveMap> {
  const isFileProtocol = typeof window !== 'undefined' && window.location.protocol === 'file:';
  if (preferLiveServerSource && !isFileProtocol) {
    const urls = ['./source-archive.json', '/source-archive.json'];
    for (const url of urls) {
      try {
        const raw = await readTextOffline(url, true);
        if (!raw) continue;
        const parsed = JSON.parse(raw) as unknown;
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
          const rec = parsed as SourceArchiveMap;
          if (Object.keys(rec).length > 5) {
            return rec;
          }
        }
      } catch {
        // Fall through to bundled virtual:source-archive snapshot
      }
    }
  }
  return SOURCE_FILES as SourceArchiveMap;
}

function getArchiveFileFromMap(archive: SourceArchiveMap, relPath: string): string | null {
  const clean = relPath.startsWith('/') ? relPath.slice(1) : relPath;
  const direct = archive[clean];
  if (typeof direct === 'string') return direct;
  const withSlash = archive[`/${clean}`];
  return typeof withSlash === 'string' ? withSlash : null;
}

function buildZipFilename(cfg: ZipExportConfig, role: string): string {
  const prefix = cfg.customArchivePrefix || 'mmd-studio';
  const stamp = cfg.timestampFilenames ? `-${Date.now()}` : '';
  return `${prefix}-${role}${stamp}.zip`;
}

function buildZipGenOptions(cfg: ZipExportConfig) {
  const level = Math.max(0, Math.min(9, Math.round(cfg.compressionLevel)));
  return {
    type: 'blob' as const,
    compression: level === 0 ? ('STORE' as const) : ('DEFLATE' as const),
    compressionOptions: { level: Math.max(1, level) },
    platform: cfg.platformMode === 'DOS' ? ('DOS' as const) : ('UNIX' as const),
  };
}

async function fetchCompiledFreeWebToAPKPayload(): Promise<CompiledAPKPayload> {
  const isFileProtocol = typeof window !== 'undefined' && window.location.protocol === 'file:';
  const bundleUrls = isFileProtocol
    ? ['./freewebtoapk-bundle.json']
    : ['./freewebtoapk-bundle.json', '/freewebtoapk-bundle.json'];

  for (let attempt = 0; attempt < 2; attempt++) {
    for (const bundleUrl of bundleUrls) {
      try {
        const rawBundle = await readTextOffline(bundleUrl, true);
        if (!rawBundle) continue;
        const data = JSON.parse(rawBundle) as Partial<CompiledAPKPayload>;
        if (
          typeof data.indexHtml === 'string' &&
          data.indexHtml.length > 100 &&
          typeof data.appJs === 'string' &&
          data.appJs.length >= 50_000 &&
          !looksLikeHtmlDocument(data.appJs)
        ) {
          return {
            indexHtml: data.indexHtml,
            appJs: data.appJs,
            styleCss: typeof data.styleCss === 'string' ? data.styleCss : '',
          };
        }
      } catch {
        // Try next candidate URL or retry once
      }
    }
    if (attempt === 0 && !isFileProtocol) {
      await new Promise((r) => setTimeout(r, 800));
    }
  }

  // Fallback ONLY when running inside an already-unpacked offline FreeWebToAPK bundle
  // where ./app.js and ./style.css are real files (never Vite/SPA index.html fallbacks)
  const [indexHtml, appJs, styleCss] = await Promise.all([
    readTextOffline('./index.html', false),
    readTextOffline('./app.js', true),
    readTextOffline('./style.css', true),
  ]);

  if (!indexHtml || !appJs || appJs.length < 50_000 || looksLikeHtmlDocument(appJs)) {
    throw new Error(
      'FreeWebToAPK compiled bundle could not be fetched yet — please wait a second and tap again.'
    );
  }
  return {
    indexHtml,
    appJs,
    styleCss: styleCss && !looksLikeHtmlDocument(styleCss) ? styleCss : '',
  };
}

function createOfflineManifest(): string {
  return JSON.stringify(
    {
      name: 'MMD Studio',
      short_name: 'MMD Studio',
      description: 'Offline MMD 3D Model, Camera Motion, Shaders & Soft Body Physics Studio',
      start_url: './index.html',
      display: 'standalone',
      orientation: 'any',
      background_color: '#0b0d12',
      theme_color: '#0b0d12',
      icons: [
        {
          src: './icon.png',
          sizes: '512x512',
          type: 'image/png',
        },
      ],
    },
    null,
    2
  );
}

async function renderAppIconPng(): Promise<Uint8Array | null> {
  try {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 512;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.fillStyle = '#0b0d12';
    ctx.fillRect(0, 0, 512, 512);
    ctx.strokeStyle = '#22d3ee';
    ctx.lineWidth = 40;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(128, 368);
    ctx.lineTo(128, 144);
    ctx.lineTo(256, 256);
    ctx.lineTo(384, 144);
    ctx.lineTo(384, 368);
    ctx.stroke();
    ctx.fillStyle = '#f43f5e';
    ctx.beginPath();
    ctx.arc(256, 144, 24, 0, Math.PI * 2);
    ctx.fill();
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob((b) => resolve(b), 'image/png'));
    return blob ? new Uint8Array(await blob.arrayBuffer()) : null;
  } catch {
    return null;
  }
}

function escapeJsonForInlineScript(json: string): string {
  return json
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}

function buildBakedSettingsPayloadJson(
  currentSettingsJson: string,
  extraLocalStorage?: Record<string, string>
): string | null {
  try {
    const parsed = JSON.parse(currentSettingsJson) as {
      version?: number;
      updatedAt?: number;
      jigglePhysics?: unknown;
      customPresets?: unknown;
      studioSettings?: unknown;
    };
    if (!parsed || typeof parsed !== 'object') return null;
    const vault = parsed.jigglePhysics
      ? {
          version: typeof parsed.version === 'number' ? parsed.version : 1,
          updatedAt: typeof parsed.updatedAt === 'number' ? parsed.updatedAt : Date.now(),
          jigglePhysics: parsed.jigglePhysics,
          ...(Array.isArray(parsed.customPresets) ? { customPresets: parsed.customPresets } : {}),
        }
      : undefined;
    const studioSettings =
      parsed.studioSettings && typeof parsed.studioSettings === 'object'
        ? parsed.studioSettings
        : undefined;
    const extras =
      extraLocalStorage && Object.keys(extraLocalStorage).length > 0
        ? extraLocalStorage
        : undefined;
    if (!vault && !studioSettings && !extras) return null;
    return escapeJsonForInlineScript(JSON.stringify({ vault, studioSettings, extras }));
  } catch {
    return null;
  }
}

function injectBakedSettingsIntoHtml(
  rawIndexHtml: string,
  currentSettingsJson?: string,
  extraLocalStorage?: Record<string, string>
): string {
  const stripped = rawIndexHtml.replace(
    /\s*<script\b[^>]*data-mmd-baked-settings=["']1["'][^>]*>[\s\S]*?<\/script>/gi,
    ''
  );
  if (!currentSettingsJson) return stripped;
  const payloadJson = buildBakedSettingsPayloadJson(currentSettingsJson, extraLocalStorage);
  if (!payloadJson) return stripped;

  // Seed localStorage only when keys are missing so APK first boot matches user's saved settings
  // while preserving any future settings changes made inside the installed APK.
  const seedScript =
    `<script data-mmd-baked-settings="1">` +
    `(function(){try{var b=${payloadJson};window.__MMD_BAKED_SETTINGS__=b;` +
    `if(b&&b.vault&&localStorage.getItem('mmd_studio_user_vault_v1')===null){` +
    `localStorage.setItem('mmd_studio_user_vault_v1',JSON.stringify(b.vault));` +
    `if(b.vault.jigglePhysics&&localStorage.getItem('mmd_studio_unified_jiggle_v1')===null){` +
    `localStorage.setItem('mmd_studio_unified_jiggle_v1',JSON.stringify(b.vault.jigglePhysics));}` +
    `if(b.vault.customPresets&&localStorage.getItem('mmd_studio_unified_custom_presets_v1')===null){` +
    `localStorage.setItem('mmd_studio_unified_custom_presets_v1',JSON.stringify(b.vault.customPresets));}}` +
    `if(b&&b.studioSettings&&localStorage.getItem('mmd_studio_app_settings_v1')===null){` +
    `localStorage.setItem('mmd_studio_app_settings_v1',JSON.stringify(b.studioSettings));` +
    `if(b.studioSettings.cameraPresets&&localStorage.getItem('mmd_studio_camera_presets_v1')===null){` +
    `localStorage.setItem('mmd_studio_camera_presets_v1',JSON.stringify(b.studioSettings.cameraPresets));}}` +
    `if(b&&b.extras){for(var k in b.extras){if(Object.prototype.hasOwnProperty.call(b.extras,k)&&localStorage.getItem(k)===null){` +
    `localStorage.setItem(k,b.extras[k]);}}}}catch(e){}})();` +
    `</script>`;

  if (/<script\b[^>]*src=["']\.\/app\.js["'][^>]*><\/script>/i.test(stripped)) {
    return stripped.replace(
      /(<script\b[^>]*src=["']\.\/app\.js["'][^>]*><\/script>)/i,
      `${seedScript}\n    $1`
    );
  }
  if (/<\/head>/i.test(stripped)) {
    return stripped.replace(/<\/head>/i, `    ${seedScript}\n  </head>`);
  }
  return `${stripped}\n${seedScript}`;
}

async function populateAPKRootFiles(
  zip: JSZip,
  payload: CompiledAPKPayload | null,
  currentSettingsJson?: string,
  extraLocalStorage?: Record<string, string>
): Promise<number> {
  let count = 0;
  if (payload) {
    const htmlWithSettings = injectBakedSettingsIntoHtml(
      payload.indexHtml,
      currentSettingsJson,
      extraLocalStorage
    );
    zip.file('index.html', htmlWithSettings);
    count++;
    zip.file('app.js', payload.appJs);
    count++;
    zip.file('style.css', payload.styleCss);
    count++;
  }
  if (currentSettingsJson) {
    zip.file('studio-settings-snapshot.json', currentSettingsJson);
    count++;
  }
  zip.file('manifest.json', createOfflineManifest());
  count++;
  const iconPng = await renderAppIconPng();
  if (iconPng) {
    zip.file('icon.png', iconPng);
    count++;
  }
  return count;
}

function shouldIncludeSourceFile(cleanPath: string, content: string, cfg: ZipExportConfig): boolean {
  const lower = cleanPath.toLowerCase();
  if (!cfg.includeDocs && (lower.startsWith('docs/') || lower.endsWith('.md'))) {
    return false;
  }
  if (
    !cfg.includeServerFiles &&
    (lower === 'server.ts' ||
      lower === 'vite.config.ts' ||
      lower === 'tsconfig.json' ||
      lower === '.env.example' ||
      lower === '.gitignore')
  ) {
    return false;
  }
  if (
    !cfg.includeAssets &&
    (content.startsWith('__b64__:') || lower.startsWith('public/') || lower.startsWith('src/assets/'))
  ) {
    return false;
  }
  if (
    !cfg.includeStageShaders &&
    (lower === 'src/mmd/mobilepostfx.ts' ||
      lower === 'src/mmd/shadersfeaturepack.ts' ||
      lower === 'src/mmd/stagesfeaturepack.ts')
  ) {
    return false;
  }
  return true;
}

export async function downloadFreeWebToAPKBundle(
  config: ZipExportConfig = DEFAULT_ZIP_EXPORT_CONFIG,
  currentSettingsJson?: string,
  extraLocalStorage?: Record<string, string>
): Promise<{ fileCount: number; sizeBytes: number; appJsBytes: number }> {
  const payload = await fetchCompiledFreeWebToAPKPayload();
  const zip = new JSZip();
  const fileCount = await populateAPKRootFiles(zip, payload, currentSettingsJson, extraLocalStorage);
  const blob = await zip.generateAsync(buildZipGenOptions(config));
  if (blob.size < 100_000) {
    throw new Error(`FreeWebToAPK .ZIP incomplete (${blob.size} bytes). Please retry.`);
  }
  triggerBlobDownload(blob, buildZipFilename(config, 'freewebtoapk'));
  return { fileCount, sizeBytes: blob.size, appJsBytes: payload.appJs.length };
}

export async function downloadFullSourceZip(
  config: ZipExportConfig = DEFAULT_ZIP_EXPORT_CONFIG,
  currentSettingsJson?: string
): Promise<{ fileCount: number; sizeBytes: number }> {
  const zip = new JSZip();
  let fileCount = 0;

  if (config.includeCompiledApkRoot) {
    let payload: CompiledAPKPayload | null = null;
    try {
      payload = await fetchCompiledFreeWebToAPKPayload();
    } catch {
      payload = null;
    }
    fileCount += await populateAPKRootFiles(
      zip,
      payload,
      config.autoExportCurrentSettings ? currentSettingsJson : undefined
    );
  }

  if (config.includeSourceFolder) {
    const archive = await getLatestSourceFiles(config.preferLiveServerSource);
    const sourceEntries = Object.entries(archive);
    if (sourceEntries.length === 0) {
      throw new Error('Source archive is empty in this build.');
    }

    for (const [rawPath, content] of sourceEntries) {
      if (typeof content !== 'string') continue;
      const cleanPath = rawPath.startsWith('/') ? rawPath.slice(1) : rawPath;
      if (!shouldIncludeSourceFile(cleanPath, content, config)) continue;

      if (content.startsWith('__b64__:')) {
        zip.file(`source/${cleanPath}`, content.slice(8), { base64: true });
      } else {
        zip.file(`source/${cleanPath}`, content);
      }
      fileCount++;
    }
  }

  if (config.autoExportCurrentSettings && currentSettingsJson) {
    const snapshotTarget = config.includeSourceFolder
      ? 'source/studio-settings-snapshot.json'
      : 'studio-settings-snapshot.json';
    zip.file(snapshotTarget, currentSettingsJson);
    fileCount++;
  }

  if (config.includeDocs || fileCount === 0) {
    zip.file(
      'README.txt',
      `MMD Studio - Offline FreeWebToAPK Bundle + Complete Live Source Code
===========================================================================
Root files (index.html, app.js, style.css, icon.png, manifest.json):
- 100% offline compiled HTML5 bundle ready to upload directly to FreeWebToAPK / WebFreeAPK.
- Zero external CDN fonts or internet dependencies required.
- In FreeWebToAPK: enable JavaScript, DOM Storage, File Access, and Hardware Acceleration.
- Set Minimum Android SDK to Android 7.0 (API 24) or 5.0 (API 21).

Editable TypeScript/Vite source code is located in the source/ folder:
1. cd source
2. npm install
3. npm run build`
    );
    fileCount++;
  }

  const blob = await zip.generateAsync(buildZipGenOptions(config));
  if (blob.size < 1000) {
    throw new Error(`Source .ZIP incomplete (${blob.size} bytes). Please retry.`);
  }
  triggerBlobDownload(blob, buildZipFilename(config, 'source'));
  return { fileCount, sizeBytes: blob.size };
}

export async function downloadShadersFeaturePackZip(
  config: ZipExportConfig = DEFAULT_ZIP_EXPORT_CONFIG
): Promise<{ fileCount: number }> {
  const archive = await getLatestSourceFiles(config.preferLiveServerSource);
  const zip = new JSZip();
  let fileCount = 0;

  const requiredFiles = [
    'src/mmd/ShaderLibrary.ts',
    'src/mmd/AdvancedRenderConfig.ts',
    'src/components/dock/ShadersTab.tsx',
    'src/components/dock/SliderRow.tsx',
    'src/mmd/UiTheme.ts',
  ];

  for (const relPath of requiredFiles) {
    const content = getArchiveFileFromMap(archive, relPath);
    if (!content) {
      throw new Error(`Missing shader source file in archive: ${relPath}`);
    }
    zip.file(relPath, content);
    fileCount++;
  }

  const optionalModernShaderFiles = [
    ...(config.includeStageShaders ? ['src/mmd/MobilePostFX.ts'] : []),
    'src/components/dock/render/SkinShaderPanel.tsx',
    'src/components/dock/render/WetCoatPanel.tsx',
    'src/components/dock/render/HairShaderPanel.tsx',
    'src/components/dock/render/ToonOutlinePanel.tsx',
    'src/components/dock/render/LightingRigPanel.tsx',
    'src/components/dock/render/MaterialSlotsPanel.tsx',
    'src/components/dock/render/ShaderPerfDocsPanel.tsx',
  ];

  for (const relPath of optionalModernShaderFiles) {
    const content = getArchiveFileFromMap(archive, relPath);
    if (content) {
      if (content.startsWith('__b64__:')) {
        zip.file(relPath, content.slice('__b64__:'.length), { base64: true });
      } else {
        zip.file(relPath, content);
      }
      fileCount++;
    }
  }

  const liveTypes = getArchiveFileFromMap(archive, 'src/types.ts');
  zip.file('src/types.ts', liveTypes ?? SHADER_PACK_TYPES_TS);
  fileCount++;

  zip.file('src/mmd/ShaderEngineHook.ts', SHADER_PACK_ENGINE_HOOK_TS);
  fileCount++;

  zip.file('src/styles/shader-ui.css', SHADER_PACK_CSS);
  fileCount++;

  if (config.includeDocs) {
    const shaderDocs = getArchiveFileFromMap(archive, 'docs/SHADER_ARCHITECTURE.md');
    if (shaderDocs) {
      zip.file('docs/SHADER_ARCHITECTURE.md', shaderDocs);
      fileCount++;
    }
    zip.file('assets/README.md', SHADER_PACK_ASSETS_README);
    fileCount++;
    zip.file('FEATURE_MANIFEST.md', SHADER_PACK_FEATURE_MANIFEST_MD);
    fileCount++;
  }

  const blob = await zip.generateAsync(buildZipGenOptions(config));
  triggerBlobDownload(blob, buildZipFilename(config, 'shaders-feature-pack'));
  return { fileCount };
}

export async function downloadStagesFeaturePackZip(
  config: ZipExportConfig = DEFAULT_ZIP_EXPORT_CONFIG
): Promise<{ fileCount: number }> {
  const archive = await getLatestSourceFiles(config.preferLiveServerSource);
  const zip = new JSZip();
  let fileCount = 0;

  const liveStageTextFiles = [
    'src/mmd/KawaiiStageEngine.ts',
    'src/mmd/StageDecorGeometry.ts',
    'src/mmd/StageThemes.ts',
    'src/mmd/AdvancedRenderConfig.ts',
    'src/mmd/AutoTranslator.ts',
    'src/mmd/PMXParser.ts',
    'src/mmd/DirectXLoader.ts',
    'src/mmd/VMDParser.ts',
    ...(config.includeStageShaders ? ['src/mmd/ShaderLibrary.ts'] : []),
    'src/components/dock/StagesTab.tsx',
    'src/components/dock/SliderRow.tsx',
    'src/mmd/UiTheme.ts',
  ];

  for (const relPath of liveStageTextFiles) {
    const content = getArchiveFileFromMap(archive, relPath);
    if (!content) {
      throw new Error(`Missing stage source file in archive: ${relPath}`);
    }
    zip.file(relPath, content);
    fileCount++;
  }

  const rawStageBuilder = getArchiveFileFromMap(archive, 'src/mmd/StageBuilder.ts');
  if (!rawStageBuilder) {
    throw new Error('Missing stage source file in archive: src/mmd/StageBuilder.ts');
  }
  zip.file('src/mmd/StageBuilder.ts', adaptStageBuilderForPack(rawStageBuilder));
  fileCount++;

  if (config.includeAssets) {
    const stageTextureAssets = [
      'src/assets/images/love_neon_outline_1796182713274.jpg',
      'src/assets/images/sakura_neon_outline_1796183022130.jpg',
      'src/assets/images/butterfly_neon_outline_1796183023208.jpg',
      'src/assets/images/crystal_bow_outline_1796183024434.jpg',
      'src/assets/images/girly_sparkle_glint_1796182713800.jpg',
      'src/assets/images/neon_flame_ribbon_1796354250958.jpg',
      'src/assets/images/neon_fire_orb_1796354251223.jpg',
    ];

    for (const assetPath of stageTextureAssets) {
      const content = getArchiveFileFromMap(archive, assetPath);
      if (!content) {
        throw new Error(`Missing stage texture asset in archive: ${assetPath}`);
      }
      if (content.startsWith('__b64__:')) {
        zip.file(assetPath, content.slice(8), { base64: true });
      } else {
        zip.file(assetPath, content);
      }
      fileCount++;
    }
  }

  const liveTypes = getArchiveFileFromMap(archive, 'src/types.ts');
  zip.file('src/types.ts', liveTypes ?? STAGE_PACK_TYPES_TS);
  fileCount++;

  zip.file('src/mmd/StageImporter.ts', STAGE_PACK_IMPORTER_TS);
  fileCount++;

  zip.file('src/mmd/StageEngineHook.ts', STAGE_PACK_ENGINE_HOOK_TS);
  fileCount++;

  zip.file('src/styles/stage-ui.css', STAGE_PACK_CSS);
  fileCount++;

  if (config.includeDocs) {
    zip.file('assets/README.md', STAGE_PACK_ASSETS_README);
    fileCount++;
    zip.file('FEATURE_MANIFEST.md', STAGE_PACK_FEATURE_MANIFEST_MD);
    fileCount++;
  }

  const blob = await zip.generateAsync(buildZipGenOptions(config));
  triggerBlobDownload(blob, buildZipFilename(config, 'stages-feature-pack'));
  return { fileCount };
}
