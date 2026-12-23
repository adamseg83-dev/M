import * as THREE from 'three';

export type RealisticFloorFinishId =
  | 'pearl'
  | 'marble'
  | 'slate'
  | 'satin'
  | 'velvet_dark'
  | 'frosted_grid'
  | 'office'
  | 'mosaic'
  | 'white'
  | 'grid'
  | 'mirror';

export interface ProceduralPBRSet {
  map: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
  dispose: () => void;
}

// Fast deterministic value noise & fBM for smooth organic stone/marble/plaster veining
function hash2(ix: number, iy: number, seed: number): number {
  let n = ix * 374761393 + iy * 668265263 + seed * 1442695041;
  n = (n ^ (n >> 13)) * 1274126177;
  return ((n ^ (n >> 16)) >>> 0) / 4294967295;
}

function tileableValueNoise(x: number, y: number, period: number, seed: number): number {
  const fx = x - Math.floor(x);
  const fy = y - Math.floor(y);
  const ix = ((Math.floor(x) % period) + period) % period;
  const iy = ((Math.floor(y) % period) + period) % period;
  const ix1 = (ix + 1) % period;
  const iy1 = (iy + 1) % period;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const a = hash2(ix, iy, seed);
  const b = hash2(ix1, iy, seed);
  const c = hash2(ix, iy1, seed);
  const d = hash2(ix1, iy1, seed);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}

function tileableFbm(u: number, v: number, basePeriod: number, octaves: number, seed: number): number {
  let sum = 0;
  let amp = 0.5;
  let norm = 0;
  let period = basePeriod;
  for (let o = 0; o < octaves; o++) {
    sum += tileableValueNoise(u * period, v * period, period, seed + o * 31) * amp;
    norm += amp;
    amp *= 0.5;
    period *= 2;
  }
  return sum / norm;
}

// Smooth tileable Voronoi/Worley aggregate helper for authentic Italian terrazzo chips
function tileableTerrazzoChip(u: number, v: number, cells: number, seed: number): { dist: number; id: number; edge: number } {
  const gx = u * cells;
  const gy = v * cells;
  const ix = Math.floor(gx);
  const iy = Math.floor(gy);
  const fx = gx - ix;
  const fy = gy - iy;
  let minD1 = 9;
  let minD2 = 9;
  let bestId = 0;
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      const cx = ((ix + dx) % cells + cells) % cells;
      const cy = ((iy + dy) % cells + cells) % cells;
      const jx = 0.15 + hash2(cx, cy, seed) * 0.7;
      const jy = 0.15 + hash2(cx, cy, seed + 17) * 0.7;
      const px = dx + jx - fx;
      const py = dy + jy - fy;
      const d = Math.sqrt(px * px + py * py);
      if (d < minD1) {
        minD2 = minD1;
        minD1 = d;
        bestId = cx * 73 + cy * 151;
      } else if (d < minD2) {
        minD2 = d;
      }
    }
  }
  return { dist: minD1, id: bestId, edge: minD2 - minD1 };
}

function clampByte(v: number): number {
  return v < 0 ? 0 : v > 255 ? 255 : Math.round(v);
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / Math.max(1e-6, edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

function finalizeTexture(
  canvas: HTMLCanvasElement,
  isSrgb: boolean,
  repeat: number,
  maxAniso: number
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeat, repeat);
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = Math.max(1, maxAniso);
  tex.colorSpace = isSrgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Converts a tileable float heightfield [0..1] into a crisp tangent-space Sobel normal map.
 * Gives sharp architectural bevels, stone veins & reeded plaster relief at grazing angles.
 */
function buildNormalCanvasFromHeight(heightField: Float32Array, size: number, strength: number): HTMLCanvasElement {
  const cNorm = document.createElement('canvas');
  cNorm.width = cNorm.height = size;
  const ctx = cNorm.getContext('2d')!;
  const img = ctx.createImageData(size, size);
  const out = img.data;
  const mask = size - 1;
  const isPow2 = (size & mask) === 0;
  const sample = (x: number, y: number): number => {
    const wx = isPow2 ? x & mask : ((x % size) + size) % size;
    const wy = isPow2 ? y & mask : ((y % size) + size) % size;
    return heightField[wy * size + wx];
  };

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const tl = sample(x - 1, y - 1);
      const t = sample(x, y - 1);
      const tr = sample(x + 1, y - 1);
      const l = sample(x - 1, y);
      const r = sample(x + 1, y);
      const bl = sample(x - 1, y + 1);
      const b = sample(x, y + 1);
      const br = sample(x + 1, y + 1);

      const dx = (tr + 2 * r + br - (tl + 2 * l + bl)) * strength;
      const dy = (bl + 2 * b + br - (tl + 2 * t + tr)) * strength;
      const nx = -dx;
      const ny = dy;
      const nz = 1.0;
      const invLen = 1 / Math.sqrt(nx * nx + ny * ny + nz * nz);
      const idx = (y * size + x) * 4;
      out[idx] = clampByte((nx * invLen * 0.5 + 0.5) * 255);
      out[idx + 1] = clampByte((ny * invLen * 0.5 + 0.5) * 255);
      out[idx + 2] = clampByte((nz * invLen * 0.5 + 0.5) * 255);
      out[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return cNorm;
}

/**
 * Generates a lightweight shared PMREM studio IBL environment map so metallic trim,
 * brass lamp posts, frosted glass, and polished marble reflect smooth architectural softboxes.
 */
export function createStudioPMREMEnvMap(renderer: THREE.WebGLRenderer): THREE.WebGLRenderTarget | null {
  try {
    const pmrem = new THREE.PMREMGenerator(renderer);
    pmrem.compileEquirectangularShader();

    const envScene = new THREE.Scene();
    envScene.background = new THREE.Color(0x10131c);

    // Subtle gallery sky-to-ground gradient shell
    const domeGeo = new THREE.SphereGeometry(24, 32, 20);
    const domeMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      uniforms: {},
      vertexShader: `
        varying vec3 vDir;
        void main() {
          vDir = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        varying vec3 vDir;
        void main() {
          float y = vDir.y;
          vec3 zenith = vec3(0.09, 0.12, 0.20);
          vec3 horizon = vec3(0.32, 0.29, 0.35);
          vec3 ground = vec3(0.05, 0.05, 0.07);
          vec3 col = y >= 0.0
            ? mix(horizon, zenith, pow(clamp(y, 0.0, 1.0), 0.65))
            : mix(horizon * 0.6, ground, pow(clamp(-y, 0.0, 1.0), 0.7));
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    envScene.add(new THREE.Mesh(domeGeo, domeMat));

    const addSoftbox = (
      w: number,
      h: number,
      pos: [number, number, number],
      look: [number, number, number],
      colorHex: number,
      intensity: number
    ) => {
      const geo = new THREE.PlaneGeometry(w, h);
      const col = new THREE.Color(colorHex).multiplyScalar(intensity);
      const mat = new THREE.MeshBasicMaterial({ color: col, side: THREE.DoubleSide });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(pos[0], pos[1], pos[2]);
      mesh.lookAt(look[0], look[1], look[2]);
      envScene.add(mesh);
    };

    // High-contrast gallery softboxes for crisp architectural specular bands on marble & brass
    addSoftbox(14, 5, [5, 11, 6], [0, 0, 0], 0xfff3e0, 3.2);
    addSoftbox(9, 7, [-11, 5, 3], [0, 1, 0], 0xd2e6ff, 1.9);
    addSoftbox(12, 3.5, [0, 6, -12], [0, 1, 0], 0xffe0ec, 1.75);
    addSoftbox(16, 2.5, [0, 3.5, 13], [0, 1, 0], 0xf4f7ff, 1.1);

    const ringGeo = new THREE.TorusGeometry(6.5, 0.36, 8, 64);
    const ringMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xfff6ea).multiplyScalar(2.4) });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 10;
    envScene.add(ring);

    const rt = pmrem.fromScene(envScene, 0.03);
    envScene.traverse((obj) => {
      const m = obj as THREE.Mesh;
      if (m.geometry) m.geometry.dispose();
      if (m.material) {
        const mats = Array.isArray(m.material) ? m.material : [m.material];
        mats.forEach((mat) => mat.dispose());
      }
    });
    pmrem.dispose();
    return rt;
  } catch {
    return null;
  }
}

/**
 * Generates high-resolution, razor-sharp architectural PBR texture sets
 * (albedo + roughness + bump + Sobel tangent-space normalMap) with slab bevels,
 * champagne-gold/brass veins, terrazzo chips, and true specular polish contrast.
 */
const SHARED_FLOOR_PBR_CACHE = new Map<string, ProceduralPBRSet>();

/**
 * Shared singleton PBR floor texture cache used by both KawaiiStageEngine and StageBuilder.
 * Prevents duplicate 1024x1024 texture allocations (~12 MB each) and speeds up stage switching.
 */
export function getSharedRealisticFloorPBR(
  finish: RealisticFloorFinishId,
  size: number,
  repeat: number,
  maxAniso: number
): ProceduralPBRSet {
  const safeAniso = Math.max(1, Math.min(8, Math.round(maxAniso)));
  const cacheKey = `${finish}_${size}_${repeat}_${safeAniso}`;
  let cached = SHARED_FLOOR_PBR_CACHE.get(cacheKey);
  if (!cached) {
    cached = createRealisticFloorPBR(finish, size, repeat, safeAniso);
    SHARED_FLOOR_PBR_CACHE.set(cacheKey, cached);
  }
  return cached;
}

export function createRealisticFloorPBR(
  finish: RealisticFloorFinishId,
  size: number,
  repeat: number,
  maxAniso: number
): ProceduralPBRSet {
  const cMap = document.createElement('canvas');
  const cRough = document.createElement('canvas');
  const cBump = document.createElement('canvas');
  cMap.width = cRough.width = cBump.width = size;
  cMap.height = cRough.height = cBump.height = size;

  const ctxM = cMap.getContext('2d')!;
  const ctxR = cRough.getContext('2d')!;
  const ctxB = cBump.getContext('2d')!;

  const dM = ctxM.createImageData(size, size);
  const dR = ctxR.createImageData(size, size);
  const dB = ctxB.createImageData(size, size);
  const pxM = dM.data;
  const pxR = dR.data;
  const pxB = dB.data;
  const heightField = new Float32Array(size * size);

  const invSize = 1 / size;
  const normalStrength =
    finish === 'slate' || finish === 'mosaic' || finish === 'office'
      ? 2.8
      : finish === 'frosted_grid' || finish === 'grid'
        ? 2.4
        : finish === 'mirror'
          ? 0.9
          : 1.6;

  for (let y = 0; y < size; y++) {
    const v = y * invSize;
    for (let x = 0; x < size; x++) {
      const u = x * invSize;
      const idx = (y * size + x) * 4;

      let r = 235;
      let g = 232;
      let b = 228;
      let rough = 0.22;
      let bump = 0.5;

      if (finish === 'marble') {
        // Luxury Bookmatched Calacatta Gold Slabs with razor-fine champagne inlay joints
        const tiles = 2;
        const tx = Math.floor(u * tiles);
        const ty = Math.floor(v * tiles);
        const tu = (u * tiles) % 1;
        const tv = (v * tiles) % 1;
        // Bookmatch alternate slabs cleanly
        const mu = (tx & 1) === 1 ? 1 - tu : tu;
        const mv = (ty & 1) === 1 ? 1 - tv : tv;
        const edgeDist = Math.min(tu, 1 - tu, tv, 1 - tv);
        const brassInlay = 1 - smoothstep(0.0028, 0.0052, edgeDist);
        const bevel = smoothstep(0.005, 0.020, edgeDist);

        const qx = tileableFbm(mu * 0.5 + tx * 0.13, mv * 0.5 + ty * 0.17, 3, 4, 11);
        const qy = tileableFbm(mu * 0.5 + 0.37, mv * 0.5 + 0.61, 3, 4, 29);
        const warp = tileableFbm(mu * 0.5 + qx * 0.44, mv * 0.5 + qy * 0.44, 3, 5, 53);
        const micro = tileableFbm(u, v, 16, 2, 83);

        const flow1 = Math.sin((mu * 1.4 + mv * 0.8 + warp * 2.55) * Math.PI * 2);
        const veinMain = Math.pow(Math.max(0, 1 - Math.abs(flow1)), 8.5);
        const flow2 = Math.sin((mu * 0.9 - mv * 2.2 + qx * 2.2 + warp * 1.5) * Math.PI * 2);
        const veinFine = Math.pow(Math.max(0, 1 - Math.abs(flow2)), 15.0);
        const goldThread = Math.pow(Math.max(0, 1 - Math.abs(flow2 + 0.06)), 26.0);
        const cloud = tileableFbm(mu * 0.5, mv * 0.5, 4, 3, 71);
        const slabShift = ((tx + ty * 2) % 3 - 1) * 4;

        let baseR = 238 + slabShift + (cloud - 0.5) * 14 + (micro - 0.5) * 5;
        let baseG = 235 + slabShift + (cloud - 0.5) * 14 + (micro - 0.5) * 5;
        let baseB = 232 + slabShift + (cloud - 0.5) * 12 + (micro - 0.5) * 5;

        const vStr = Math.min(1, veinMain * 0.78 + veinFine * 0.45);
        baseR = baseR * (1 - vStr * 0.36) + goldThread * 18;
        baseG = baseG * (1 - vStr * 0.38) - goldThread * 4;
        baseB = baseB * (1 - vStr * 0.34) - goldThread * 36;

        // Crisp champagne-gold architectural slab inlay
        r = baseR * (1 - brassInlay) + 206 * brassInlay;
        g = baseG * (1 - brassInlay) + 178 * brassInlay;
        b = baseB * (1 - brassInlay) + 126 * brassInlay;

        rough = (0.08 + cloud * 0.05 + vStr * 0.24) * (1 - brassInlay) + 0.20 * brassInlay;
        bump = (0.58 - vStr * 0.16 + (micro - 0.5) * 0.04) * (0.62 + 0.38 * bevel) * (1 - brassInlay) + 0.34 * brassInlay;
      } else if (finish === 'pearl') {
        // Gallery Venetian Mother-of-Pearl Terrazzo with subtle rose/champagne/ivory aggregate & brass grid
        const tiles = 2;
        const tu = (u * tiles) % 1;
        const tv = (v * tiles) % 1;
        const edgeDist = Math.min(tu, 1 - tu, tv, 1 - tv);
        const inlay = 1 - smoothstep(0.0022, 0.0046, edgeDist);
        const bevel = smoothstep(0.0045, 0.016, edgeDist);

        const cloud = tileableFbm(u, v, 3, 4, 97);
        const micro = tileableFbm(u, v, 16, 3, 131);
        const chipA = tileableTerrazzoChip(u, v, 12, 173);
        const chipB = tileableTerrazzoChip(u + 0.23, v + 0.41, 20, 211);
        const isChipA = chipA.dist < 0.16 + hash2(chipA.id, 3, 19) * 0.09 && chipA.edge > 0.025;
        const isChipB = chipB.dist < 0.13 + hash2(chipB.id, 7, 37) * 0.06 && chipB.edge > 0.02;

        let cr = 236 + (cloud - 0.5) * 14 + (micro - 0.5) * 6;
        let cg = 231 + (cloud - 0.5) * 13 + (micro - 0.5) * 5;
        let cb = 237 + (cloud - 0.5) * 14 + (micro - 0.5) * 6;
        let cRough = 0.13 + micro * 0.08;
        let cBump = 0.56 + (micro - 0.5) * 0.08;

        if (isChipA) {
          const t = hash2(chipA.id, 11, 59);
          if (t < 0.35) { cr = 248; cg = 244; cb = 246; cRough = 0.07; } // ivory quartz
          else if (t < 0.68) { cr = 216; cg = 198; cb = 205; cRough = 0.16; } // rose granite
          else { cr = 186; cg = 176; cb = 188; cRough = 0.22; } // dove stone
          cBump = 0.61;
        } else if (isChipB) {
          const t = hash2(chipB.id, 13, 79);
          if (t < 0.5) { cr = 226; cg = 212; cb = 192; cRough = 0.09; } // champagne mica
          else { cr = 202; cg = 192; cb = 206; cRough = 0.19; }
          cBump = 0.59;
        }

        // Subtle pearlescent sheen gradient
        const irides = Math.sin((u * 2.0 - v * 2.0 + cloud * 1.4) * Math.PI * 2) * 0.5 + 0.5;
        cr += irides * 6;
        cb += (1 - irides) * 6;

        r = cr * (1 - inlay) + 214 * inlay;
        g = cg * (1 - inlay) + 188 * inlay;
        b = cb * (1 - inlay) + 150 * inlay;
        rough = cRough * (1 - inlay) + 0.18 * inlay;
        bump = cBump * (0.68 + 0.32 * bevel) * (1 - inlay) + 0.36 * inlay;
      } else if (finish === 'velvet_dark') {
        // Luxury Obsidian Nero Marquina Marble with sharp hairline champagne-gold veins
        const tiles = 2;
        const tu = (u * tiles) % 1;
        const tv = (v * tiles) % 1;
        const edgeDist = Math.min(tu, 1 - tu, tv, 1 - tv);
        const brassLine = 1 - smoothstep(0.0024, 0.0046, edgeDist);
        const bevel = smoothstep(0.004, 0.018, edgeDist);

        const qx = tileableFbm(u, v, 3, 4, 307);
        const qy = tileableFbm(u + 0.41, v + 0.23, 3, 4, 331);
        const warp = tileableFbm(u + qx * 0.38, v + qy * 0.38, 4, 4, 349);
        const micro = tileableFbm(u, v, 16, 2, 373);

        const vein1 = Math.pow(Math.max(0, 1 - Math.abs(Math.sin((u * 2 + v * 1 + warp * 2.4) * Math.PI * 2))), 14.0);
        const vein2 = Math.pow(Math.max(0, 1 - Math.abs(Math.sin((u * 1 - v * 3 + qx * 2.1) * Math.PI * 2))), 20.0);
        const stone = 22 + qx * 16 + (micro - 0.5) * 6;

        let vr = stone * 0.96 + vein1 * 145 + vein2 * 96;
        let vg = stone * 0.98 + vein1 * 124 + vein2 * 88;
        let vb = stone * 1.14 + vein1 * 88 + vein2 * 86;

        r = vr * (1 - brassLine) + 196 * brassLine;
        g = vg * (1 - brassLine) + 168 * brassLine;
        b = vb * (1 - brassLine) + 114 * brassLine;

        rough = (0.09 + qy * 0.09 + vein1 * 0.14) * (1 - brassLine) + 0.22 * brassLine;
        bump = (0.56 + (micro - 0.5) * 0.06 - vein1 * 0.14) * (0.65 + 0.35 * bevel) * (1 - brassLine) + 0.32 * brassLine;
      } else if (finish === 'slate') {
        // Honed Architectural Basalt Slabs (staggered running-bond stone with crisp bevels)
        const rows = 4;
        const rowIdx = Math.floor(v * rows);
        const uShift = (rowIdx & 1) * 0.5;
        const tu = ((u * 2 + uShift) % 1 + 1) % 1;
        const tv = (v * rows) % 1;
        const edgeDist = Math.min(tu * 2.0, (1 - tu) * 2.0, tv, 1 - tv);
        const grout = 1 - smoothstep(0.012, 0.026, edgeDist);
        const bevel = smoothstep(0.020, 0.055, edgeDist);

        const slabSeed = rowIdx * 17 + Math.floor(u * 2 + uShift) * 31;
        const slabTone = (hash2(slabSeed, 5, 191) - 0.5) * 14;
        const strata = tileableFbm(u * 1.5, v * 3.0, 4, 4, 193);
        const micro = tileableFbm(u, v, 16, 3, 223);
        const base = (58 + slabTone + strata * 26 + (micro - 0.5) * 14) * (1 - grout * 0.62);

        r = base * 0.94;
        g = base * 0.99;
        b = base * 1.09;
        rough = Math.min(0.92, 0.28 + (1 - strata) * 0.24 + micro * 0.10 + grout * 0.45);
        bump = (0.58 + strata * 0.16 + (micro - 0.5) * 0.16) * (0.55 + 0.45 * bevel) * (1 - grout * 0.72);
      } else if (finish === 'satin') {
        // Venetian Lime Plaster / Architectural Micro-cement
        const q = tileableFbm(u, v, 3, 4, 257);
        const fine = tileableFbm(u + q * 0.28, v - q * 0.24, 6, 4, 277);
        const micro = tileableFbm(u, v, 16, 2, 293);
        const trowel = Math.sin((u * 1.5 + v * 0.5 + q * 1.1) * Math.PI * 2) * 0.5 + 0.5;
        const lum = 212 + (fine - 0.5) * 26 + (trowel - 0.5) * 12 + (micro - 0.5) * 6;
        r = lum + 3;
        g = lum;
        b = lum + 2;
        rough = 0.26 + fine * 0.22 + (1 - trowel) * 0.08;
        bump = 0.52 + (fine - 0.5) * 0.20 + (micro - 0.5) * 0.08;
      } else if (finish === 'frosted_grid' || finish === 'grid') {
        // Precision Large-Format Architectural Porcelain Tiles with crisp beveled edges & brass/dark joints
        const tiles = 2;
        const tu = (u * tiles) % 1;
        const tv = (v * tiles) % 1;
        const edgeDist = Math.min(tu, 1 - tu, tv, 1 - tv);
        const joint = 1 - smoothstep(0.005, 0.011, edgeDist);
        const bevel = smoothstep(0.010, 0.032, edgeDist);
        const tileId = Math.floor(u * tiles) * 7 + Math.floor(v * tiles) * 13;
        const tileTone = (hash2(tileId, 1, 401) - 0.5) * 12;
        const stone = tileableFbm(u, v, 4, 4, 421);
        const micro = tileableFbm(u, v, 16, 2, 443);

        if (finish === 'frosted_grid') {
          const base = 228 + tileTone + (stone - 0.5) * 16 + (micro - 0.5) * 5;
          r = base * (1 - joint) + 190 * joint;
          g = (base - 2) * (1 - joint) + 172 * joint;
          b = (base + 4) * (1 - joint) + 146 * joint;
          rough = (0.14 + stone * 0.14 + micro * 0.05) * (1 - joint) + 0.42 * joint;
        } else {
          const base = 40 + tileTone * 0.6 + (stone - 0.5) * 14 + (micro - 0.5) * 6;
          r = base * 0.94 * (1 - joint) + 18 * joint;
          g = base * 0.98 * (1 - joint) + 20 * joint;
          b = base * 1.16 * (1 - joint) + 28 * joint;
          rough = (0.14 + stone * 0.16) * (1 - joint) + 0.62 * joint;
        }
        bump = (0.60 + (stone - 0.5) * 0.08 + (micro - 0.5) * 0.04) * (0.48 + 0.52 * bevel) * (1 - joint * 0.68);
      } else if (finish === 'office') {
        // Fine Architectural Herringbone / Bouclé Woven Carpet Tiles
        const tileIdx = (Math.floor(u * 2) + Math.floor(v * 2)) & 1;
        const wU = tileIdx === 0 ? u : v;
        const wV = tileIdx === 0 ? v : u;
        const warp = Math.sin(wU * Math.PI * 128) * 0.5 + 0.5;
        const weft = Math.sin(wV * Math.PI * 48) * 0.5 + 0.5;
        const weave = warp * 0.65 + weft * 0.35;
        const fbm = tileableFbm(u, v, 4, 3, 503);
        const edge = Math.min((u * 2) % 1, 1 - ((u * 2) % 1), (v * 2) % 1, 1 - ((v * 2) % 1));
        const seam = 1 - smoothstep(0.005, 0.012, edge);
        const lum = 88 + (fbm - 0.5) * 18 + (weave - 0.5) * 18 - seam * 24;
        r = lum * 0.96;
        g = lum * 0.98;
        b = lum * 1.06;
        rough = 0.72 + (1 - weave) * 0.18 + seam * 0.08;
        bump = 0.42 + weave * 0.36 - seam * 0.28;
      } else if (finish === 'mosaic') {
        // Honed Travertine & Calacatta Diamond-Inset Stone Tile Mosaic
        const tiles = 4;
        const tx = Math.floor(u * tiles);
        const ty = Math.floor(v * tiles);
        const tu = (u * tiles) % 1;
        const tv = (v * tiles) % 1;
        const edge = Math.min(tu, 1 - tu, tv, 1 - tv);
        const grout = 1 - smoothstep(0.018, 0.036, edge);
        const bevel = smoothstep(0.030, 0.075, edge);
        const dCorner = Math.min(
          tu + tv,
          (1 - tu) + tv,
          tu + (1 - tv),
          (1 - tu) + (1 - tv)
        );
        const diamond = 1 - smoothstep(0.14, 0.165, dCorner);
        const tone = hash2(tx, ty, 607);
        const cloud = tileableFbm(u, v, 6, 3, 619);
        const micro = tileableFbm(u, v, 16, 2, 631);
        const base = 192 + (tone - 0.5) * 38 + (cloud - 0.5) * 18 + (micro - 0.5) * 6;
        const sr = (base + 5) * (1 - diamond) + 64 * diamond;
        const sg = base * (1 - diamond) + 58 * diamond;
        const sb = (base - 6) * (1 - diamond) + 56 * diamond;
        r = sr * (1 - grout) + 116 * grout;
        g = sg * (1 - grout) + 110 * grout;
        b = sb * (1 - grout) + 104 * grout;
        rough = (0.16 + cloud * 0.14) * (1 - grout) + 0.68 * grout;
        bump = (0.62 + (micro - 0.5) * 0.06) * (0.45 + 0.55 * bevel) * (1 - grout * 0.72);
      } else if (finish === 'mirror') {
        // Architectural Smoked Sapphire Mirror Glass with micro-bevel seam
        const edgeDist = Math.min((u * 2) % 1, 1 - ((u * 2) % 1), (v * 2) % 1, 1 - ((v * 2) % 1));
        const seam = 1 - smoothstep(0.002, 0.005, edgeDist);
        const sheen = tileableFbm(u, v, 2, 3, 709);
        const lum = 22 + sheen * 14 - seam * 10;
        r = lum * 0.90;
        g = lum * 0.96;
        b = lum * 1.18;
        rough = 0.03 + sheen * 0.04 + seam * 0.35;
        bump = 0.54 + (sheen - 0.5) * 0.02 - seam * 0.32;
      } else {
        // 'white': Museum Limestone Cyclorama Slabs
        const tu = (u * 2) % 1;
        const tv = (v * 2) % 1;
        const edge = Math.min(tu, 1 - tu, tv, 1 - tv);
        const seam = 1 - smoothstep(0.004, 0.009, edge);
        const bevel = smoothstep(0.008, 0.026, edge);
        const fbm = tileableFbm(u, v, 3, 4, 811);
        const micro = tileableFbm(u, v, 16, 2, 829);
        const lum = (242 + (fbm - 0.5) * 12 + (micro - 0.5) * 5) * (1 - seam * 0.22);
        r = lum;
        g = lum - 1;
        b = lum - 3;
        rough = 0.24 + fbm * 0.14 + seam * 0.42;
        bump = (0.56 + (micro - 0.5) * 0.07) * (0.55 + 0.45 * bevel) * (1 - seam * 0.55);
      }

      pxM[idx] = clampByte(r);
      pxM[idx + 1] = clampByte(g);
      pxM[idx + 2] = clampByte(b);
      pxM[idx + 3] = 255;

      const rByte = clampByte(rough * 255);
      pxR[idx] = rByte;
      pxR[idx + 1] = rByte;
      pxR[idx + 2] = rByte;
      pxR[idx + 3] = 255;

      const bClamped = Math.max(0, Math.min(1, bump));
      heightField[y * size + x] = bClamped;
      const bByte = clampByte(bClamped * 255);
      pxB[idx] = bByte;
      pxB[idx + 1] = bByte;
      pxB[idx + 2] = bByte;
      pxB[idx + 3] = 255;
    }
  }

  ctxM.putImageData(dM, 0, 0);
  ctxR.putImageData(dR, 0, 0);
  ctxB.putImageData(dB, 0, 0);

  const cNorm = buildNormalCanvasFromHeight(heightField, size, normalStrength);

  const map = finalizeTexture(cMap, true, repeat, maxAniso);
  const roughnessMap = finalizeTexture(cRough, false, repeat, maxAniso);
  const bumpMap = finalizeTexture(cBump, false, repeat, maxAniso);
  const normalMap = finalizeTexture(cNorm, false, repeat, maxAniso);

  return {
    map,
    roughnessMap,
    bumpMap,
    normalMap,
    dispose: () => {
      map.dispose();
      roughnessMap.dispose();
      bumpMap.dispose();
      normalMap.dispose();
    },
  };
}

/**
 * Architectural vertical fluted panel PBR maps (sculpted reeded plaster/timber walls
 * with crisp Sobel tangent-space normalMap and crevice AO).
 */
export function createFlutedWallPBR(size: number, repeatX: number, maxAniso: number): ProceduralPBRSet {
  const cMap = document.createElement('canvas');
  const cRough = document.createElement('canvas');
  const cBump = document.createElement('canvas');
  cMap.width = cRough.width = cBump.width = size;
  cMap.height = cRough.height = cBump.height = size;

  const ctxM = cMap.getContext('2d')!;
  const ctxR = cRough.getContext('2d')!;
  const ctxB = cBump.getContext('2d')!;

  const dM = ctxM.createImageData(size, size);
  const dR = ctxR.createImageData(size, size);
  const dB = ctxB.createImageData(size, size);
  const heightField = new Float32Array(size * size);

  const flutes = 12;
  const inv = 1 / size;
  for (let y = 0; y < size; y++) {
    const v = y * inv;
    for (let x = 0; x < size; x++) {
      const u = x * inv;
      const idx = (y * size + x) * 4;
      const phase = (u * flutes) % 1;
      const arch = Math.sin(phase * Math.PI);
      const height = Math.pow(Math.max(0, arch), 0.72);
      const ao = 0.58 + 0.42 * height;
      const grain = tileableFbm(u * 2, v, 8, 2, 911);
      const vGrad = 0.90 + 0.14 * (1 - Math.abs(v - 0.5) * 2.0);
      const lum = clampByte((208 + (grain - 0.5) * 18) * ao * vGrad);
      dM.data[idx] = lum;
      dM.data[idx + 1] = clampByte(lum * 0.985);
      dM.data[idx + 2] = clampByte(lum * 0.96);
      dM.data[idx + 3] = 255;

      const rByte = clampByte((0.44 + (1 - height) * 0.30 + (grain - 0.5) * 0.08) * 255);
      dR.data[idx] = rByte;
      dR.data[idx + 1] = rByte;
      dR.data[idx + 2] = rByte;
      dR.data[idx + 3] = 255;

      heightField[y * size + x] = height;
      const bByte = clampByte(height * 255);
      dB.data[idx] = bByte;
      dB.data[idx + 1] = bByte;
      dB.data[idx + 2] = bByte;
      dB.data[idx + 3] = 255;
    }
  }

  ctxM.putImageData(dM, 0, 0);
  ctxR.putImageData(dR, 0, 0);
  ctxB.putImageData(dB, 0, 0);

  const cNorm = buildNormalCanvasFromHeight(heightField, size, 3.0);

  const map = finalizeTexture(cMap, true, 1, maxAniso);
  const roughnessMap = finalizeTexture(cRough, false, 1, maxAniso);
  const bumpMap = finalizeTexture(cBump, false, 1, maxAniso);
  const normalMap = finalizeTexture(cNorm, false, 1, maxAniso);
  map.repeat.set(repeatX, 1);
  roughnessMap.repeat.set(repeatX, 1);
  bumpMap.repeat.set(repeatX, 1);
  normalMap.repeat.set(repeatX, 1);

  return {
    map,
    roughnessMap,
    bumpMap,
    normalMap,
    dispose: () => {
      map.dispose();
      roughnessMap.dispose();
      bumpMap.dispose();
      normalMap.dispose();
    },
  };
}

/**
 * Generates crisp 256×256 anti-aliased optical particle textures with silky smooth edges.
 */
export function createOpticalBokehTexture(): THREE.CanvasTexture {
  const s = 256;
  const c = document.createElement('canvas');
  c.width = c.height = s;
  const ctx = c.getContext('2d')!;
  const half = s * 0.5;
  const grad = ctx.createRadialGradient(half, half, 0, half, half, half);
  grad.addColorStop(0.0, 'rgba(255,255,255,1.0)');
  grad.addColorStop(0.22, 'rgba(255,252,250,0.86)');
  grad.addColorStop(0.52, 'rgba(255,244,248,0.26)');
  grad.addColorStop(0.76, 'rgba(255,248,255,0.14)');
  grad.addColorStop(0.88, 'rgba(255,255,255,0.04)');
  grad.addColorStop(1.0, 'rgba(255,255,255,0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, s, s);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

export function createSoftStarGlintTexture(): THREE.CanvasTexture {
  const s = 256;
  const c = document.createElement('canvas');
  c.width = c.height = s;
  const ctx = c.getContext('2d')!;
  const half = s * 0.5;
  const halo = ctx.createRadialGradient(half, half, 0, half, half, half * 0.72);
  halo.addColorStop(0.0, 'rgba(255,255,255,1.0)');
  halo.addColorStop(0.20, 'rgba(255,255,255,0.52)');
  halo.addColorStop(0.52, 'rgba(255,255,255,0.10)');
  halo.addColorStop(1.0, 'rgba(255,255,255,0.0)');
  ctx.fillStyle = halo;
  ctx.fillRect(0, 0, s, s);

  ctx.save();
  ctx.translate(half, half);
  for (let i = 0; i < 2; i++) {
    ctx.rotate(i * Math.PI * 0.5);
    const spike = ctx.createLinearGradient(-half * 0.94, 0, half * 0.94, 0);
    spike.addColorStop(0.0, 'rgba(255,255,255,0.0)');
    spike.addColorStop(0.42, 'rgba(255,255,255,0.42)');
    spike.addColorStop(0.50, 'rgba(255,255,255,1.0)');
    spike.addColorStop(0.58, 'rgba(255,255,255,0.42)');
    spike.addColorStop(1.0, 'rgba(255,255,255,0.0)');
    ctx.fillStyle = spike;
    ctx.beginPath();
    ctx.ellipse(0, 0, half * 0.94, 4.6, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

export function createSilkPetalTexture(): THREE.CanvasTexture {
  const s = 256;
  const c = document.createElement('canvas');
  c.width = c.height = s;
  const ctx = c.getContext('2d')!;
  ctx.save();
  ctx.translate(s * 0.5, s * 0.52);

  const grad = ctx.createRadialGradient(0, 24, 4, 0, -8, 92);
  grad.addColorStop(0.0, 'rgba(255,255,255,0.98)');
  grad.addColorStop(0.58, 'rgba(255,232,244,0.90)');
  grad.addColorStop(1.0, 'rgba(255,208,230,0.52)');
  ctx.fillStyle = grad;

  ctx.beginPath();
  ctx.moveTo(0, 68);
  ctx.bezierCurveTo(-68, 36, -72, -48, -20, -80);
  ctx.quadraticCurveTo(0, -56, 20, -80);
  ctx.bezierCurveTo(72, -48, 68, 36, 0, 68);
  ctx.closePath();
  ctx.fill();

  ctx.restore();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}
