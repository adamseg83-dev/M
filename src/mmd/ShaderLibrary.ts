import * as THREE from 'three';
import {
  BodyProportions,
  LoadedMMDModel,
  ModelAnatomyBounds,
  PMXMaterialMeta,
  ShaderId,
  ShaderParams,
  ShaderPresetInfo,
  StageAutoLuminousConfig,
} from '../types';
import {
  AdvancedRenderConfig,
  createDefaultAdvancedRenderConfig,
  createDefaultMaterialSlotOverride,
  MaterialRole,
  materialRoleToIndex,
  MaterialSlotOverride,
} from './AdvancedRenderConfig';
import { detectIsMobileRuntime } from './mmdCommon';
import {
  buildWetCoatDefaultShaderParams,
  WET_COAT_FRAGMENT_PARS,
  WET_COAT_FRAGMENT_POST,
  WET_COAT_VERTEX_PARS,
} from './WetCoatShaderModule';

export const SHADER_PRESETS: ShaderPresetInfo[] = [
  {
    id: 'unified_mmd',
    name: 'Metallic PBR Studio',
    badge: 'Chrome · Satin Hair · Organic Skin',
    summary: 'Smart role-aware Metallic PBR shader: brushed conductor chrome on metals & accessories, silky satin hair, woven cloth, and 100% organic non-metallic skin/face.',
    swatch: '#c4d4e8',
    realistic: true,
  },
  {
    id: 'wet_clearcoat',
    name: 'Wet Coat Clearcoat',
    badge: 'PBR IBL · Clearcoat · Studio ACES',
    summary: 'Bhh Wet Coat Clearcoat PBR shader with studio IBL reflections, glossy clearcoat highlights, micro-cavity AO, and shadow-preserving contrast grade.',
    swatch: '#dbeafe',
    realistic: true,
  },
];

export const DEFAULT_SHADER_PARAMS: ShaderParams = {
  saturation: 1.05,
  contrast: 1.08,
  lightAzimuth: 34,
  lightElevation: 48,
  keyLightTint: '#ffffff',
  rimIntensity: 0.0,
  glossiness: 0.58,
  specularIntensity: 1.0,
  aoStrength: 0.94,
  exposure: 0.96,

  // Organic Skin (8 controls) — STRICTLY 0% metal, realistic dermal warmth
  skinSss: 0.34,
  skinWet: 0.0,
  skinClearcoat: 0.0,
  skinSpecular: 0.44,
  skinRoughness: 0.48,
  skinMicroNormal: 0.40,
  skinTranslucency: 0.18,
  skinToneTint: '#ffefe8',
  skinToneStrength: 0.0,

  // Satin Hair & Tail (5 controls) — silky dual-lobe anisotropic CG sheen
  hairAnisotropy: 0.86,
  hairSpecular: 0.78,
  hairRoughness: 0.25,
  hairRim: 0.16,
  hairStrandDetail: 0.64,

  // Woven Fabric / Cloth (5 controls) — tactile dielectric PBR weave
  fabricPbr: 0.64,
  fabricSheen: 0.28,
  fabricNormalDetail: 0.52,
  fabricTranslucency: 0.12,
  fabricRoughness: 0.60,

  // Cel / Toon / MatCap / Smooth Inverted-Hull Outline
  celShading: 0.0,
  celBands: 3,
  toonShadowStrength: 0.34,
  toonShadowSoftness: 0.18,
  toonShadowColor: '#7c789a',
  matcapStrength: 0.0,
  matcapStyle: 'soft_studio',
  outlineEnabled: true,
  outlineWidth: 0.75,
  outlineOpacity: 0.85,
  outlineSoftness: 0.35,
  outlineColor: '#24192b',

  // Smart Metallic PBR (metals & accessories only — never whole-body/face)
  metallic: 0.92,
  metalAnisotropy: 0.68,
  metalChromeDepth: 0.78,

  // Legacy compatibility fields
  matteVelvet: 0.0,
  matteMicroGrain: 0.0,
  matteScatter: 0.0,
  sssStrength: 0.20,
  dlssSharpness: 0.0,
  dlssClarity: 0.0,
  animeSkinGlow: 0.0,
  animeSkinWarmth: 0.0,
  animeSkinHighlight: 0.0,
  animeColorPop: 1.0,
  animeShadowSaturation: 1.0,
  animeShadowBrightness: 0.62,
  animeCelSharpness: 0.0,
  animeOutlineWidth: 0.0,
  animeOutlineSoftness: 0.35,
  animeOutlineTint: '#24192b',
  animeHairSpecular: 0.52,
  animeRimGlow: 0.0,
  sweatDropletDensity: 0.0,
  sweatDropletScale: 8.5,
  sweatDropletRelief: 0.0,
  sweatSeeThroughRefract: 0.0,
  sweatFlowAmount: 0.0,
  sweatFlowSpeed: 0.45,
  sweatFlowScale: 1.15,
  sweatCoatGloss: 0.92,
  sweatSkinDampness: 0.0,
  sweatSkinSss: 0.0,
  sweatClothBleed: 0.0,
  sweatTintColor: '#e6f7ff',
  clearcoat: 0.0,
};

export const DEFAULT_PER_SHADER_PARAMS: Record<ShaderId, ShaderParams> = {
  unified_mmd: { ...DEFAULT_SHADER_PARAMS },
  wet_clearcoat: buildWetCoatDefaultShaderParams(DEFAULT_SHADER_PARAMS, 'user'),
};

export function createDefaultShaderSettingsMap(): Record<ShaderId, ShaderParams> {
  return {
    unified_mmd: { ...DEFAULT_PER_SHADER_PARAMS.unified_mmd },
    wet_clearcoat: { ...DEFAULT_PER_SHADER_PARAMS.wet_clearcoat },
  };
}

export const DEFAULT_BODY_PROPORTIONS: BodyProportions = {
  boobSize: 1.0,
  boobProjection: 1.0,
  boobSpacing: 1.0,
  boobDrop: 0.0,
  chestUpperCutoff: 0.85,
  assSize: 1.0,
  assLift: 0.0,
  waistSize: 1.0,
  hipWidth: 1.0,
  thighSize: 1.0,
  outfitClearance: 1.0,
  hideInnerBody: false,
};

export interface MMDShaderUniforms {
  // Unified Jiggle Physics (Seam-free L/R Gaussian vertex deformation + squash/volume)
  uChestCenter: { value: THREE.Vector3 };
  uChestOffset: { value: THREE.Vector3 };
  uChestOffsetL: { value: THREE.Vector3 };
  uChestOffsetR: { value: THREE.Vector3 };
  uChestWaveL: { value: THREE.Vector3 };
  uChestWaveR: { value: THREE.Vector3 };
  uHipCenter: { value: THREE.Vector3 };
  uHipOffset: { value: THREE.Vector3 };
  uHipOffsetL: { value: THREE.Vector3 };
  uHipOffsetR: { value: THREE.Vector3 };
  uHipWaveL: { value: THREE.Vector3 };
  uHipWaveR: { value: THREE.Vector3 };
  uThighOffsetL: { value: THREE.Vector3 };
  uThighOffsetR: { value: THREE.Vector3 };
  uBellyOffset: { value: THREE.Vector3 };
  uBreathLift: { value: THREE.Vector3 };
  uFaceOffset: { value: THREE.Vector3 };
  uUseVertexChest: { value: number };
  uUseVertexHip: { value: number };
  uUseVertexThigh: { value: number };
  uUseVertexBelly: { value: number };
  uZZZSquashVolume: { value: THREE.Vector4 };

  // Body Proportions (Boob / Waist / Ass / Thigh Sculpting & Clearance)
  uModelHeight: { value: number };
  uBoobCenter: { value: THREE.Vector3 };
  uChestMaxY: { value: number };
  uBoobSize: { value: number };
  uBoobSculpt: { value: THREE.Vector4 };
  uWaistY: { value: number };
  uWaistHipScale: { value: THREE.Vector4 };
  uAssCenter: { value: THREE.Vector3 };
  uAssSize: { value: number };
  uThighBounds: { value: THREE.Vector4 };
  uThighSize: { value: number };
  uOutfitClearance: { value: number };
  uHideInnerBody: { value: number };
  uClothesCoverActive: { value: number };

  // Shader Mode & Per-Shader Controls
  uShaderMode: { value: number };
  uTime: { value: number };
  uSaturation: { value: number };
  uContrast: { value: number };
  uRimIntensity: { value: number };
  uGlossiness: { value: number };
  uSpecularIntensity: { value: number };
  uAoStrength: { value: number };
  uExposure: { value: number };
  uWetClearcoat: { value: number };
  uSssStrength: { value: number };
  uAnimeParamsA: { value: THREE.Vector4 };
  uAnimeParamsB: { value: THREE.Vector4 };
  uAnimeParamsC: { value: THREE.Vector4 };
  uAnimeOutlineTint: { value: THREE.Color };
  uUniSkinA: { value: THREE.Vector4 };      // skinSss, skinWet, skinClearcoat, skinSpecular
  uUniSkinB: { value: THREE.Vector4 };      // skinRoughness, skinMicroNormal, skinTranslucency, skinToneStrength
  uUniSkinTone: { value: THREE.Color };
  uUniHairA: { value: THREE.Vector4 };      // hairAnisotropy, hairSpecular, hairRoughness, hairRim
  uUniHairB: { value: THREE.Vector4 };      // hairStrandDetail, 0, 0, 0
  uUniFabricA: { value: THREE.Vector4 };    // fabricPbr, fabricSheen, fabricNormalDetail, fabricTranslucency
  uUniFabricB: { value: THREE.Vector4 };    // fabricRoughness, 0, 0, 0
  uUniToonA: { value: THREE.Vector4 };      // celShading, celBands, toonShadowStrength, toonShadowSoftness
  uUniToonShadow: { value: THREE.Color };
  uUniMatCap: { value: THREE.Vector4 };     // matcapStrength, matcapStyleIdx, 0, 0
  uUniMetal: { value: THREE.Vector4 };      // metallic, metalAnisotropy, metalChromeDepth, 0
  uKeyLightColor: { value: THREE.Color };
  uLightDir: { value: THREE.Vector3 };
  uLightDirView: { value: THREE.Vector3 };
  uMaskOutputMode: { value: number };
  uMaskBodyParts: { value: THREE.Vector2 };
  uHasActiveMorphs: { value: number };

  // Advanced Multi-Light Rig & HDR Environment
  uFillLightDirView: { value: THREE.Vector3 };
  uFillLightColor: { value: THREE.Color };
  uRimLightColor: { value: THREE.Color };
  uRimLightWidth: { value: number };
  uPointLightPosView: { value: THREE.Vector3 };
  uPointLightColor: { value: THREE.Color };
  uPointLightRadius: { value: number };
  uSpotLightPosView: { value: THREE.Vector3 };
  uSpotLightDirView: { value: THREE.Vector3 };
  uSpotLightColor: { value: THREE.Color };
  uSpotLightParams: { value: THREE.Vector4 };
  uHdrEnvIntensity: { value: number };
  uAdvAoStrength: { value: number };
  uContactShadowStrength: { value: number };
  uSpecAntialias: { value: number };

  // Modular Rendering Layers (Packed vec4s for tiny WebGL uniform footprint)
  uMicroDetailTex: { value: THREE.DataTexture };
  uSkinParamsA: { value: THREE.Vector4 };
  uSkinParamsB: { value: THREE.Vector4 };
  uSkinParamsC: { value: THREE.Vector4 };
  uSkinParamsD: { value: THREE.Vector4 };
  uSkinSssTint: { value: THREE.Color };
  uWetParamsA: { value: THREE.Vector4 };
  uWetParamsB: { value: THREE.Vector4 };
  uWetParamsC: { value: THREE.Vector4 };
  uWetParamsD: { value: THREE.Vector4 };
  uWetTintColor: { value: THREE.Color };
  uHairParamsA: { value: THREE.Vector4 };
  uHairParamsB: { value: THREE.Vector4 };
  uHairParamsC: { value: THREE.Vector4 };
  uHairStrandFreq: { value: number };
  uToonParamsA: { value: THREE.Vector4 };
  uToonParamsB: { value: THREE.Vector4 };
  uToonParamsC: { value: THREE.Vector4 };
  uToonShadowTint: { value: THREE.Color };
  uOutlineParams: { value: THREE.Vector4 }; // width, distFade, enabled, 0
  uOutlineAdvA: { value: THREE.Vector4 }; // minScreenPx, maxScreenPx, distanceScale, depthBias
  uOutlineAdvB: { value: THREE.Vector4 }; // opacity, softness, faceWeight, hairWeight
  uOutlineViewport: { value: THREE.Vector4 }; // physW, physH, dprScale, 0
  uOutlineColor: { value: THREE.Color };

  // Helio / Mali-G57 GPU Fast-Path Uniforms
  uFastGpuMode: { value: number };
  uMirrorFastPass: { value: number };
}

export interface CharacterMaterialLocalUniforms {
  uMatRole: { value: number };
  uMatOverrideA: { value: THREE.Vector4 }; // overrideEnabled, roughnessOverride, specularOverride, clearcoatOverride
  uMatOverrideB: { value: THREE.Vector4 }; // sssWeight, hairAnisoWeight, wetnessWeight, toonWeight
  uMatOverrideC: { value: THREE.Vector4 }; // rimWeight, normalStrength, outlineWeight, specPowerNorm
  uMatSphereMap: { value: THREE.Texture };
  uMatSphereMode: { value: number };
  uMatDiffuseTint: { value: THREE.Vector4 };
  uMatLiveScreen: { value: number };
  uMatScreenUvTransform: { value: THREE.Vector4 };
}

let cachedMicroDetailTex: THREE.DataTexture | null = null;
let cachedSweatHdTex: THREE.DataTexture | null = null;
let cachedDummyWhiteTex: THREE.DataTexture | null = null;

export function getSharedSweatHdTexture(): THREE.DataTexture {
  if (cachedSweatHdTex) return cachedSweatHdTex;
  const size = 512;
  const data = new Uint8Array(size * size * 4);
  // Pre-fill flat normal (128, 128) in G/B and 0 height in R/A
  for (let i = 0; i < size * size; i++) {
    const idx = i * 4;
    data[idx] = 0;
    data[idx + 1] = 128;
    data[idx + 2] = 128;
    data[idx + 3] = 0;
  }

  let seed = 13374209;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const clampByte = (v: number) => Math.max(0, Math.min(255, Math.round(v)));

  const placed: Array<{ x: number; y: number; r: number }> = [];
  const tryPlace = (rx: number, spacingMult: number, maxTries = 28): { x: number; y: number } | null => {
    for (let t = 0; t < maxTries; t++) {
      const cx = rand() * size;
      const cy = rand() * size;
      let ok = true;
      for (let j = 0; j < placed.length; j++) {
        const p = placed[j];
        let dx = Math.abs(cx - p.x);
        if (dx > size * 0.5) dx = size - dx;
        let dy = Math.abs(cy - p.y);
        if (dy > size * 0.5) dy = size - dy;
        const minD = (rx + p.r) * spacingMult;
        if (dx * dx + dy * dy < minD * minD) {
          ok = false;
          break;
        }
      }
      if (ok) {
        placed.push({ x: cx, y: cy, r: rx });
        return { x: cx, y: cy };
      }
    }
    return null;
  };

  const splatDrop = (cx: number, cy: number, rx: number, ry: number, intensity: number, teardrop: number) => {
    const ix0 = Math.floor(cx - rx - 1);
    const ix1 = Math.ceil(cx + rx + 1);
    const iy0 = Math.floor(cy - ry - 1);
    const iy1 = Math.ceil(cy + ry + 1);
    for (let py = iy0; py <= iy1; py++) {
      const yWrap = ((py % size) + size) % size;
      const dyRaw = py - cy;
      const nyBase = dyRaw / ry;
      // Gravity teardrop: top tail narrows gently while lower belly stays round and plump
      const taper = dyRaw > 0 ? Math.max(0.58, 1.0 - teardrop * 0.30 * nyBase) : 1.0;
      for (let px = ix0; px <= ix1; px++) {
        const dxRaw = px - cx;
        const nx = dxRaw / (rx * taper);
        const ny = nyBase;
        const r2 = nx * nx + ny * ny;
        if (r2 >= 1.0) continue;
        const r = Math.sqrt(r2);
        const h = Math.sqrt(Math.max(0.0, 1.0 - r2));
        // Keep 90% of dome full and spherical, anti-aliasing only on outermost pixel rim
        const edgeFade = r < 0.90 ? 1.0 : (1.0 - r) / 0.10;
        const hVal = clampByte((0.22 + 0.78 * h) * edgeFade * intensity * 255);
        const xWrap = ((px % size) + size) % size;
        const idx = (yWrap * size + xWrap) * 4;
        if (hVal > data[idx]) {
          const invH = 1.0 / Math.max(0.28, h);
          const gx = Math.max(-1.0, Math.min(1.0, nx * invH * 0.76));
          const gy = Math.max(-1.0, Math.min(1.0, ny * invH * 0.76));
          data[idx] = hVal;
          data[idx + 1] = clampByte((0.5 + 0.48 * gx * edgeFade) * 255);
          data[idx + 2] = clampByte((0.5 + 0.48 * gy * edgeFade) * 255);
        }
      }
    }
  };

  // Layer A: 46 Hero plump raindrop sweat beads (non-overlapping spacing)
  for (let i = 0; i < 46; i++) {
    const rx = 10.0 + rand() * 7.0;
    const pos = tryPlace(rx, 1.24, 32);
    if (pos) splatDrop(pos.x, pos.y, rx, rx * 1.22, 0.94 + rand() * 0.06, 0.85);
  }
  // Layer B: 125 Medium round crisp droplets
  for (let i = 0; i < 125; i++) {
    const rx = 5.5 + rand() * 4.5;
    const pos = tryPlace(rx, 1.10, 22);
    if (pos) splatDrop(pos.x, pos.y, rx, rx * 1.10, 0.82 + rand() * 0.16, 0.35);
  }
  // Layer C: 240 Fine mist micro-beads
  for (let i = 0; i < 240; i++) {
    const rx = 2.6 + rand() * 2.4;
    const pos = tryPlace(rx, 0.92, 12);
    if (pos) splatDrop(pos.x, pos.y, rx, rx, 0.65 + rand() * 0.25, 0.0);
  }

  // Channel A: 18 Short downward-sliding teardrop beads (NO long full-body stripes)
  for (let s = 0; s < 18; s++) {
    const xBase = rand() * size;
    const amp = 1.6 + rand() * 3.0;
    const phase = rand() * Math.PI * 2;
    const yStart = rand() * size;
    const len = 34 + rand() * 32;
    const headR = 5.5 + rand() * 2.5;
    const steps = Math.ceil(len * 1.2);

    for (let st = 0; st <= steps; st++) {
      const t = st / steps; // 0 = faint upper wet trail -> 1 = bottom round falling droplet head
      const yPos = (((yStart + (1.0 - t) * len) % size) + size) % size;
      const xPos = xBase + amp * Math.sin(t * Math.PI * 1.5 + phase);
      const r = headR * (0.14 + 0.86 * Math.pow(t, 2.2));
      const strength = t < 0.72 ? Math.pow(t / 0.72, 2.2) * 0.58 : 0.58 + ((t - 0.72) / 0.28) * 0.42;

      const ix0 = Math.floor(xPos - r - 1);
      const ix1 = Math.ceil(xPos + r + 1);
      const iy0 = Math.floor(yPos - r - 1);
      const iy1 = Math.ceil(yPos + r + 1);
      for (let py = iy0; py <= iy1; py++) {
        const dy = py - yPos;
        const yWrap = ((py % size) + size) % size;
        for (let px = ix0; px <= ix1; px++) {
          const dx = px - xPos;
          const dist2 = (dx * dx + dy * dy) / Math.max(0.5, r * r);
          if (dist2 >= 1.0) continue;
          const dome = Math.sqrt(1.0 - dist2);
          const aVal = clampByte((0.18 + 0.82 * dome) * strength * 255);
          const xWrap = ((px % size) + size) % size;
          const idx = (yWrap * size + xWrap) * 4;
          if (aVal > data[idx + 3]) {
            data[idx + 3] = aVal;
          }
        }
      }
    }
  }

  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = detectIsMobileRuntime() ? 1 : 4;
  tex.colorSpace = THREE.NoColorSpace;
  tex.userData.isSharedDummy = true;
  tex.needsUpdate = true;
  cachedSweatHdTex = tex;
  return tex;
}

export function getSharedMicroDetailTexture(): THREE.DataTexture {
  if (cachedMicroDetailTex) return cachedMicroDetailTex;
  const size = 64;
  const data = new Uint8Array(size * size * 4);
  const fract = (v: number) => v - Math.floor(v);
  const hash2 = (x: number, y: number) => fract(Math.sin(x * 127.1 + y * 311.7) * 43758.5453);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = (y * size + x) * 4;
      const nx = x / size;
      const ny = y / size;
      // Tileable trigonometric micro-pores (R), vertical strand noise (G), sweat droplets (B/A)
      const poreA = Math.sin(nx * Math.PI * 12) * Math.cos(ny * Math.PI * 12) * 0.5 + 0.5;
      const poreB = hash2(x, y);
      const skinPore = Math.max(0, Math.min(255, Math.round((poreA * 0.55 + poreB * 0.45) * 255)));

      const strandWave =
        Math.sin(nx * Math.PI * 22 + Math.sin(ny * Math.PI * 4) * 0.8) * 0.5 + 0.5;
      const strandGrain = Math.max(0, Math.min(255, Math.round((strandWave * 0.72 + poreB * 0.28) * 255)));

      const cellX = fract(nx * 6);
      const cellY = fract(ny * 4 + Math.floor(nx * 6) * 0.37);
      const dx = cellX - 0.5;
      const dy = (cellY - 0.5) * 1.4;
      const d2 = dx * dx + dy * dy;
      const dropMask = Math.max(0, 1 - d2 * 11.5);
      const dropVal = Math.max(0, Math.min(255, Math.round(dropMask * 255)));
      const dropSlope = Math.max(0, Math.min(255, Math.round((0.5 + dx * 2.2) * 255)));

      data[idx] = skinPore;
      data[idx + 1] = strandGrain;
      data[idx + 2] = dropVal;
      data[idx + 3] = dropSlope;
    }
  }
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearFilter;
  tex.colorSpace = THREE.NoColorSpace;
  tex.userData.isSharedDummy = true;
  tex.needsUpdate = true;
  cachedMicroDetailTex = tex;
  return tex;
}

export function getSharedDummyWhiteTexture(): THREE.DataTexture {
  if (cachedDummyWhiteTex) return cachedDummyWhiteTex;
  const tex = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1, THREE.RGBAFormat);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.userData.isSharedDummy = true;
  tex.needsUpdate = true;
  cachedDummyWhiteTex = tex;
  return tex;
}

export function createGlobalShaderUniforms(): MMDShaderUniforms {
  const def = DEFAULT_PER_SHADER_PARAMS.unified_mmd;
  const azRad = (def.lightAzimuth * Math.PI) / 180;
  const elRad = (def.lightElevation * Math.PI) / 180;
  const cosEl = Math.cos(elRad);
  const lDir = new THREE.Vector3(Math.sin(azRad) * cosEl, Math.sin(elRad), Math.cos(azRad) * cosEl).normalize();

  return {
    uChestCenter: { value: new THREE.Vector3(0.0, 1.19, 0.08) },
    uChestOffset: { value: new THREE.Vector3() },
    uChestOffsetL: { value: new THREE.Vector3() },
    uChestOffsetR: { value: new THREE.Vector3() },
    uChestWaveL: { value: new THREE.Vector3() },
    uChestWaveR: { value: new THREE.Vector3() },
    uHipCenter: { value: new THREE.Vector3(0.0, 0.85, -0.04) },
    uHipOffset: { value: new THREE.Vector3() },
    uHipOffsetL: { value: new THREE.Vector3() },
    uHipOffsetR: { value: new THREE.Vector3() },
    uHipWaveL: { value: new THREE.Vector3() },
    uHipWaveR: { value: new THREE.Vector3() },
    uThighOffsetL: { value: new THREE.Vector3() },
    uThighOffsetR: { value: new THREE.Vector3() },
    uBellyOffset: { value: new THREE.Vector3() },
    uBreathLift: { value: new THREE.Vector3() },
    uFaceOffset: { value: new THREE.Vector3() },
    uUseVertexChest: { value: 0.0 },
    uUseVertexHip: { value: 0.0 },
    uUseVertexThigh: { value: 1.0 },
    uUseVertexBelly: { value: 1.0 },
    uZZZSquashVolume: { value: new THREE.Vector4(1.15, 1.05, 0.95, 0.78) },

    uModelHeight: { value: 1.66 },
    uBoobCenter: { value: new THREE.Vector3(0.070, 1.19, 0.072) },
    uChestMaxY: { value: 1.29 },
    uBoobSize: { value: 1.0 },
    uBoobSculpt: { value: new THREE.Vector4(1.0, 1.0, 0.0, 0.85) },
    uWaistY: { value: 1.00 },
    uWaistHipScale: { value: new THREE.Vector4(1.0, 1.0, 0.0, 0.0) },
    uAssCenter: { value: new THREE.Vector3(0.068, 0.83, -0.048) },
    uAssSize: { value: 1.0 },
    uThighBounds: { value: new THREE.Vector4(0.090, 0.81, 0.42, 0.0) },
    uThighSize: { value: 1.0 },
    uOutfitClearance: { value: 1.0 },
    uHideInnerBody: { value: 0.0 },
    uClothesCoverActive: { value: 1.0 },

    uShaderMode: { value: 5.0 },
    uTime: { value: 0.0 },
    uSaturation: { value: def.saturation },
    uContrast: { value: def.contrast },
    uRimIntensity: { value: 0.0 },
    uGlossiness: { value: def.glossiness },
    uSpecularIntensity: { value: def.specularIntensity },
    uAoStrength: { value: def.aoStrength },
    uExposure: { value: def.exposure },
    uWetClearcoat: { value: def.clearcoat ?? 0.0 },
    uSssStrength: { value: def.skinSss },

    uAnimeParamsA: { value: new THREE.Vector4(0, 0, 0, 1) },
    uAnimeParamsB: { value: new THREE.Vector4(1, 0.62, def.celShading, 0) },
    uAnimeParamsC: { value: new THREE.Vector4(0, 0.35, def.hairSpecular, def.metallic) },
    uAnimeOutlineTint: { value: new THREE.Color(def.outlineColor) },

    uUniSkinA: { value: new THREE.Vector4(def.skinSss, def.skinWet, def.skinClearcoat, def.skinSpecular) },
    uUniSkinB: { value: new THREE.Vector4(def.skinRoughness, def.skinMicroNormal, def.skinTranslucency, def.skinToneStrength) },
    uUniSkinTone: { value: new THREE.Color(def.skinToneTint) },
    uUniHairA: { value: new THREE.Vector4(def.hairAnisotropy, def.hairSpecular, def.hairRoughness, def.hairRim) },
    uUniHairB: { value: new THREE.Vector4(def.hairStrandDetail, 0, 0, 0) },
    uUniFabricA: { value: new THREE.Vector4(def.fabricPbr, def.fabricSheen, def.fabricNormalDetail, def.fabricTranslucency) },
    uUniFabricB: { value: new THREE.Vector4(def.fabricRoughness, 0, 0, 0) },
    uUniToonA: { value: new THREE.Vector4(def.celShading, def.celBands, def.toonShadowStrength, def.toonShadowSoftness) },
    uUniToonShadow: { value: new THREE.Color(def.toonShadowColor) },
    uUniMatCap: { value: new THREE.Vector4(def.matcapStrength, 0, 0, 0) },
    uUniMetal: { value: new THREE.Vector4(def.metallic, def.metalAnisotropy, def.metalChromeDepth, 0) },

    uKeyLightColor: { value: new THREE.Color(def.keyLightTint) },
    uLightDir: { value: lDir },
    uLightDirView: { value: lDir.clone() },
    uMaskOutputMode: { value: 0.0 },
    uMaskBodyParts: { value: new THREE.Vector2(0.0, 0.0) },
    uHasActiveMorphs: { value: 0.0 },

    uFillLightDirView: { value: new THREE.Vector3(-0.7, 0.45, -0.55).normalize() },
    uFillLightColor: { value: new THREE.Color('#86aef0').multiplyScalar(0.35) },
    uRimLightColor: { value: new THREE.Color('#dff2ff').multiplyScalar(0.0) },
    uRimLightWidth: { value: 3.2 },
    uPointLightPosView: { value: new THREE.Vector3(1.3, 1.5, 1.5) },
    uPointLightColor: { value: new THREE.Color(0, 0, 0) },
    uPointLightRadius: { value: 5.5 },
    uSpotLightPosView: { value: new THREE.Vector3(0.0, 2.8, 2.5) },
    uSpotLightDirView: { value: new THREE.Vector3(0, -0.55, -0.83).normalize() },
    uSpotLightColor: { value: new THREE.Color(0, 0, 0) },
    uSpotLightParams: { value: new THREE.Vector4(0.82, 0.94, 0, 0) },
    uHdrEnvIntensity: { value: 0.0 },
    uAdvAoStrength: { value: 0.35 },
    uContactShadowStrength: { value: 0.45 },
    uSpecAntialias: { value: 0.65 },

    uMicroDetailTex: { value: getSharedMicroDetailTexture() },
    uSkinParamsA: { value: new THREE.Vector4(0, 0.48, 0.62, 0.72) },
    uSkinParamsB: { value: new THREE.Vector4(0.46, 0.42, 0.62, 0.0) },
    uSkinParamsC: { value: new THREE.Vector4(3.4, 0.58, 0.18, 24.0) },
    uSkinParamsD: { value: new THREE.Vector4(0.65, 0, 0, 0) },
    uSkinSssTint: { value: new THREE.Color('#ff7d6b') },
    uWetParamsA: { value: new THREE.Vector4(0, 0.92, 0.08, 1.12) },
    uWetParamsB: { value: new THREE.Vector4(0.92, 1, 0.16, 0.65) },
    uWetParamsC: { value: new THREE.Vector4(0.58, 0.96, 0.12, 0.22) },
    uWetParamsD: { value: new THREE.Vector4(0.35, 1.22, 0.18, 0.0) },
    uWetTintColor: { value: new THREE.Color('#d8f3ff') },
    uHairParamsA: { value: new THREE.Vector4(0, 0.85, 0.26, 0.78) },
    uHairParamsB: { value: new THREE.Vector4(0.08, 0.64, -0.18, 0.78) },
    uHairParamsC: { value: new THREE.Vector4(0.0, 3.2, 0.52, 0.45) },
    uHairStrandFreq: { value: 28.0 },
    uToonParamsA: { value: new THREE.Vector4(0, 1, 3, 0.12) },
    uToonParamsB: { value: new THREE.Vector4(0.05, 0.36, 0.55, 0.0) },
    uToonParamsC: { value: new THREE.Vector4(3.2, 0.45, 0.38, 0) },
    uToonShadowTint: { value: new THREE.Color('#8a82a8') },
    uOutlineParams: { value: new THREE.Vector4(def.outlineWidth, 30.0, def.outlineEnabled ? 1.0 : 0.0, 0.0) },
    uOutlineAdvA: { value: new THREE.Vector4(0.85, 3.2, 0.35, 0.75) },
    uOutlineAdvB: { value: new THREE.Vector4(def.outlineOpacity, def.outlineSoftness, 0.52, 1.05) },
    uOutlineViewport: { value: new THREE.Vector4(1280, 720, 1.0, 0.0) },
    uOutlineColor: { value: new THREE.Color(def.outlineColor) },

    uFastGpuMode: { value: 0.0 },
    uMirrorFastPass: { value: 0.0 },
  };
}

export function syncAnatomyUniforms(
  uniforms: MMDShaderUniforms,
  anatomy: ModelAnatomyBounds,
  modelHeight: number,
  proportions: BodyProportions
) {
  uniforms.uModelHeight.value = Math.max(0.4, modelHeight);
  uniforms.uBoobCenter.value.set(anatomy.chestHalfX, anatomy.chestCenterY, anatomy.chestCenterZ);
  uniforms.uChestMaxY.value = anatomy.chestMaxY ?? (anatomy.chestCenterY + 0.075 * modelHeight);
  uniforms.uBoobSize.value = proportions.boobSize;
  uniforms.uBoobSculpt.value.set(
    proportions.boobProjection ?? 1.0,
    proportions.boobSpacing ?? 1.0,
    proportions.boobDrop ?? 0.0,
    proportions.chestUpperCutoff ?? 0.85
  );
  uniforms.uWaistY.value = anatomy.waistY ?? (anatomy.hipCenterY + (anatomy.chestCenterY - anatomy.hipCenterY) * 0.42);
  uniforms.uWaistHipScale.value.set(
    proportions.waistSize ?? 1.0,
    proportions.hipWidth ?? 1.0,
    proportions.assLift ?? 0.0,
    0.0
  );
  uniforms.uAssCenter.value.set(anatomy.hipHalfX, anatomy.hipCenterY, anatomy.hipCenterZ);
  uniforms.uAssSize.value = proportions.assSize;
  uniforms.uThighBounds.value.set(
    anatomy.thighHalfX,
    anatomy.thighTopY,
    anatomy.kneeY,
    anatomy.thighCenterZ
  );
  uniforms.uThighSize.value = proportions.thighSize;
  uniforms.uOutfitClearance.value = proportions.outfitClearance ?? 1.0;
  uniforms.uHideInnerBody.value = proportions.hideInnerBody ? 1.0 : 0.0;
}

const SHADER_MODE_MAP: Record<ShaderId, number> = {
  unified_mmd: 5.0,
  wet_clearcoat: 6.0,
};

function buildFragmentKernel(_shaderId: ShaderId): string {
  return `
      // =========================================================================
      // SMART METALLIC PBR STUDIO SHADER (Single-Pass, Mobile-Fast, Zero Halo)
      // Metals & Accessories: Brushed Conductor Chrome PBR (colored F0, high-contrast studio reflections)
      // Skin & Face: STRICTLY 0% metallic (organic dermal SSS, subtle specular, optional wet/clearcoat)
      // Hair & Tail: Silky Dual-Lobe Anisotropic Satin CG Sheen
      // Fabric / Cloth: Tactile Dielectric PBR Weave + Albedo-Tinted Velvet Sheen
      // =========================================================================
      mediump float roleIdx = uMatRole; // 0=cloth, 1=skin, 2=face, 3=hair, 4=eye, 5=metal, 6=accessory
      mediump float skinFlag = (roleIdx > 0.5 && roleIdx < 2.5) ? 1.0 : 0.0;
      mediump float faceFlag = (roleIdx > 1.5 && roleIdx < 2.5) ? 1.0 : 0.0;
      mediump float hairFlag = (roleIdx > 2.5 && roleIdx < 3.5) ? 1.0 : 0.0;
      mediump float eyeFlag  = (roleIdx > 3.5 && roleIdx < 4.5) ? 1.0 : 0.0;
      mediump float metalFlag = (roleIdx > 4.5 && roleIdx < 5.5) ? 1.0 : 0.0;
      mediump float accFlag  = (roleIdx > 5.5) ? 1.0 : 0.0;
      mediump float clothFlag = clamp(1.0 - skinFlag - hairFlag - eyeFlag - metalFlag - accFlag, 0.0, 1.0);
      mediump float fabricMask = clamp(clothFlag + accFlag * 0.65, 0.0, 1.0);

      // Per-material overrides from Material Slots tab
      mediump float ovEnU = step(0.5, uMatOverrideA.x);
      mediump float ovSpecU = mix(1.0, uMatOverrideA.z, ovEnU);
      mediump float ovCoatU = mix(1.0, uMatOverrideA.w, ovEnU);
      mediump float ovSssU = mix(1.0, uMatOverrideB.x, ovEnU);
      mediump float ovHairU = mix(1.0, uMatOverrideB.y, ovEnU);
      mediump float ovWetU = mix(1.0, uMatOverrideB.z, ovEnU);
      mediump float ovToonU = mix(1.0, uMatOverrideB.w, ovEnU);
      mediump float ovRimU = mix(1.0, uMatOverrideC.x, ovEnU);
      mediump float ovNormU = mix(1.0, uMatOverrideC.y, ovEnU);

      // View-anchored 360° softbox key + gentle fill (even front/side/back)
      mediump vec3 Lkey = normalize(mix(L, normalize(vec3(0.24, 0.56, 0.79)), 0.70));
      mediump vec3 LfillU = normalize(vec3(-0.66, 0.36, 0.66));
      mediump vec3 rawHu = Lkey + V;
      mediump vec3 Hu = dot(rawHu, rawHu) > 1e-6 ? rawHu * inversesqrt(dot(rawHu, rawHu)) : V;

      // Tangent frame for micro normals & anisotropic hair
      mediump vec3 uRefAxis = abs(N.y) < 0.94 ? vec3(0.0, 1.0, 0.0) : vec3(0.0, 0.0, 1.0);
      mediump vec3 Tu = normalize(cross(uRefAxis, N));
      mediump vec3 Bu = normalize(cross(N, Tu));

      mediump vec3 Nsurf = N;
      mediump vec4 microSamp = vec4(0.5);

      // Skin Tone / Albedo Control
      mediump vec3 baseAlbedo = albedo;
      if (skinFlag > 0.5 && uUniSkinB.w > 0.005) {
        mediump float skinLuma = dot(albedo, vec3(0.2126, 0.7152, 0.0722));
        mediump vec3 tintedSkin = uUniSkinTone * max(0.32, skinLuma * 1.38);
        baseAlbedo = mix(albedo, mix(albedo * uUniSkinTone * 1.12, tintedSkin, 0.52), clamp(uUniSkinB.w, 0.0, 1.0));
      }

      // Micro Normal Detail per material role (single texture fetch on mobile)
      if (skinFlag > 0.5 && uUniSkinB.y * ovNormU > 0.01) {
        microSamp = texture2D(uMicroDetailTex, vMmdUv * 24.0);
        mediump float pX = (microSamp.r - 0.5) * uUniSkinB.y * ovNormU * (faceFlag > 0.5 ? 0.18 : 0.34);
        mediump float pY = (microSamp.g - 0.5) * uUniSkinB.y * ovNormU * (faceFlag > 0.5 ? 0.12 : 0.26);
        Nsurf = normalize(N + Tu * pX + Bu * pY);
      } else if (hairFlag > 0.5 && uUniHairB.x * ovNormU > 0.01) {
        microSamp = texture2D(uMicroDetailTex, vec2(vMmdUv.x * 26.0, vMmdUv.y * 8.0));
        mediump float strandBump = (microSamp.g - 0.5) * uUniHairB.x * ovNormU * 0.36;
        Nsurf = normalize(N + Tu * strandBump);
      } else if (fabricMask > 0.01 && uUniFabricA.z * ovNormU > 0.01) {
        microSamp = texture2D(uMicroDetailTex, vMmdUv * 32.0);
        mediump float wX = (microSamp.r - 0.5) * uUniFabricA.z * ovNormU * 0.40;
        mediump float wY = (microSamp.g - 0.5) * uUniFabricA.z * ovNormU * 0.34;
        Nsurf = normalize(N + Tu * wX + Bu * wY);
      }

      mediump float uNdL = dot(Nsurf, Lkey);
      mediump float uNdV = clamp(dot(Nsurf, V), 0.001, 1.0);
      mediump float uNdH = max(dot(Nsurf, Hu), 0.0);
      mediump float uFill = max(dot(Nsurf, LfillU), 0.0);

      // Live Look sliders wired directly into shader math (zero dead sliders)
      mediump float lookGlossShift = (0.58 - clamp(uGlossiness, 0.0, 1.0)) * 0.46;
      mediump float lookSpecMul = clamp(uSpecularIntensity, 0.0, 2.2);

      // Roughness per role (skin/face keep organic roughness, metals tighten to crisp chrome)
      mediump float activeRough =
        uUniSkinB.x * skinFlag +
        uUniHairA.z * hairFlag +
        0.07 * eyeFlag +
        clamp(uUniFabricB.x * 0.28 + 0.06, 0.05, 0.42) * metalFlag +
        uUniFabricB.x * fabricMask;
      activeRough = clamp(activeRough + lookGlossShift * (1.0 - eyeFlag), 0.04, 0.96);
      if (ovEnU > 0.5 && uMatOverrideA.y >= 0.0) {
        activeRough = clamp(uMatOverrideA.y, 0.04, 0.96);
      }
      activeRough = clamp(activeRough, 0.04, 0.96);

      // Sculptural Studio Diffuse Lighting (clear key/fill contrast so form pops cleanly)
      mediump float wrapBias = mix(0.14, 0.32, skinFlag);
      mediump float wrapNdL = clamp((uNdL + wrapBias) / (1.0 + wrapBias), 0.0, 1.0);
      mediump float pbrShade = 0.14 + 0.86 * wrapNdL;
      mediump vec3 studioKeyCol = mix(vec3(1.0), uKeyLightColor, 0.36);
      mediump vec3 coolFillTint = vec3(0.90, 0.93, 1.02);
      mediump vec3 pbrDiffuse = baseAlbedo * (pbrShade * 0.80 * studioKeyCol + uFill * 0.13 * coolFillTint + 0.04);

      // Cel Shading & Toon Shadow (smoothstep banded, never pixelated)
      mediump float celAmt = clamp(uUniToonA.x * ovToonU, 0.0, 1.0) * (1.0 - eyeFlag * 0.85);
      mediump vec3 litDiffuse = pbrDiffuse;
      if (celAmt > 0.005) {
        mediump float bands = max(2.0, floor(uUniToonA.y + 0.5));
        mediump float soft = clamp(uUniToonA.w, 0.02, 0.45);
        mediump float celInput = clamp(wrapNdL * 0.80 + uFill * 0.20, 0.0, 1.0);
        mediump float sc = celInput * bands;
        mediump float bi = floor(sc);
        mediump float celBand = (bi + smoothstep(0.5 - soft, 0.5 + soft, sc - bi)) / bands;
        mediump float shDepth = clamp(uUniToonA.z, 0.0, 1.0);
        mediump vec3 shColor = baseAlbedo * mix(vec3(1.0), uUniToonShadow * 1.05, shDepth * 0.92) * (1.0 - shDepth * 0.36);
        mediump vec3 celCol = mix(shColor, baseAlbedo * studioKeyCol * 0.98, celBand);
        litDiffuse = mix(pbrDiffuse, celCol, celAmt);
      }

      // -------------------------------------------------------------------------
      // 1. SKIN MODULE (SSS, Translucency, Dual-Lobe Specular, Wet, Clearcoat)
      // -------------------------------------------------------------------------
      mediump vec3 skinAdd = vec3(0.0);
      mediump vec3 skinRefl = vec3(0.0);
      mediump float wetDampMul = 1.0;
      if (skinFlag > 0.5) {
        // Rich dermal SSS terminator scatter (natural rose-peach warmth, preserves texture)
        mediump float sssAmt = clamp(uUniSkinA.x * ovSssU, 0.0, 1.8);
        if (sssAmt > 0.005) {
          mediump float sssArg = (uNdL + 0.10) / 0.38;
          mediump float sssBand = exp2(-(sssArg * sssArg) * 1.442695);
          mediump vec3 dermalTint = baseAlbedo * vec3(1.08, 0.68, 0.62);
          skinAdd += dermalTint * sssBand * 0.42 * sssAmt;
        }
        // Warm Skin Backlight Translucency (no flat white silhouette rim)
        mediump float transAmt = clamp(uUniSkinB.z, 0.0, 1.5);
        if (transAmt > 0.005) {
          mediump float bt = clamp(dot(V, -Lkey) * 0.5 + 0.5, 0.0, 1.0);
          skinAdd += baseAlbedo * vec3(1.08, 0.72, 0.68) * (bt * bt) * smoothstep(0.08, 0.48, uNdV) * 0.34 * transAmt;
        }
        // Skin Specular (dual-lobe soft GGX + gentle organic reflection card — STRICTLY 0% metal)
        mediump float spGain = clamp(uUniSkinA.w * ovSpecU, 0.0, 2.0) * lookSpecMul;
        if (spGain > 0.005) {
          mediump float edgeMaskS = smoothstep(0.06, 0.38, uNdV);
          mediump float Dsk = mmdGGX(uNdH, max(0.08, activeRough * 0.78)) * 0.36 + mmdGGX(uNdH, min(0.88, activeRough + 0.24)) * 0.12;
          skinRefl += studioKeyCol * (0.19 * Dsk) * spGain * edgeMaskS * (0.28 + 0.72 * wrapNdL);
          mediump vec3 envSkin = mmdStudioEnv(reflect(-V, Nsurf), clamp(activeRough + 0.18, 0.22, 0.85));
          skinRefl += envSkin * (0.065 * spGain * (1.0 - activeRough * 0.55)) * edgeMaskS * (0.35 + 0.65 * wrapNdL);
        }
        // Wet Skin / Sweat (single unified implementation, branch-guarded: zero legacy overlap)
        mediump float wetAmt = clamp(uUniSkinA.y * ovWetU, 0.0, 1.5);
        if (wetAmt > 0.01) {
          mediump vec2 wUv = vec2(vMmdUv.x * 9.0, vMmdUv.y * 12.0 + uTime * 0.04);
          mediump vec4 wTex = texture2D(uMicroDetailTex, wUv);
          mediump float dropH = wTex.b;
          mediump float dropS = (wTex.a - 0.5) * dropH * 0.68 * wetAmt;
          mediump vec3 Nwet = normalize(Nsurf + Tu * dropS + Bu * ((dropH - 0.25) * 0.36 * wetAmt));
          mediump float wNdH = max(dot(Nwet, Hu), 0.0);
          mediump float wEdgeMask = smoothstep(0.08, 0.42, clamp(dot(Nwet, V), 0.0, 1.0));
          mediump float wetSpec = mmdGGX(wNdH, max(0.035, 0.095 - wetAmt * 0.035)) * 0.62 * wetAmt * max(0.2, lookSpecMul);
          mediump vec3 envWet = mmdStudioEnv(reflect(-V, Nwet), 0.09);
          skinRefl += (studioKeyCol * wetSpec + envWet * 0.20 * wetAmt * max(0.2, lookSpecMul)) * wEdgeMask * (0.36 + 0.64 * wrapNdL);
          wetDampMul = 1.0 - min(0.28, wetAmt * 0.22);
        }
        // Skin Clearcoat (branch-guarded: crisp lacquered/dewy secondary lobe + env card)
        mediump float coatAmt = clamp(uUniSkinA.z * ovCoatU, 0.0, 1.5);
        if (coatAmt > 0.01) {
          mediump float cRough = 0.07;
          mediump float cEdgeMask = smoothstep(0.08, 0.40, uNdV);
          mediump float Dc = mmdGGX(uNdH, cRough) * 0.48 * max(0.2, lookSpecMul);
          mediump vec3 envCoat = mmdStudioEnv(reflect(-V, Nsurf), 0.08);
          skinRefl += (studioKeyCol * Dc + envCoat * 0.22 * max(0.2, lookSpecMul)) * coatAmt * cEdgeMask * (0.36 + 0.64 * wrapNdL);
        }
      }

      // -------------------------------------------------------------------------
      // 2. HAIR MODULE (Dual-Lobe Anisotropic CG Bands + Backlight-Gated Hair Rim)
      // -------------------------------------------------------------------------
      mediump vec3 hairAdd = vec3(0.0);
      if (hairFlag > 0.5) {
        mediump float anisoAmt = clamp(uUniHairA.x * ovHairU, 0.0, 1.8);
        mediump float hSpecAmt = clamp(uUniHairA.y * ovSpecU, 0.0, 2.2) * lookSpecMul;
        mediump float hRough = clamp(uUniHairA.z + lookGlossShift * 0.55, 0.06, 0.78);
        mediump float strandShift = (microSamp.g - 0.5) * uUniHairB.x * 0.32;
        mediump float lobeExp1 = mix(76.0, 10.0, hRough);
        mediump float lobeExp2 = mix(28.0, 5.2, hRough);
        mediump vec3 T1 = normalize(Bu + Nsurf * (0.12 + strandShift));
        mediump vec3 T2 = normalize(Bu + Nsurf * (-0.20 - strandShift * 0.70));
        mediump float d1 = dot(T1, Hu);
        mediump float d2 = dot(T2, Hu);
        mediump float lobe1 = exp2(-(d1 * d1) * lobeExp1);
        mediump float lobe2 = exp2(-(d2 * d2) * lobeExp2) * 0.64;
        mediump float hVis = smoothstep(0.04, 0.36, uNdV) * smoothstep(-0.22, 0.42, uNdL);
        mediump vec3 hCol1 = mix(baseAlbedo * 1.18, vec3(1.0), 0.46);
        mediump vec3 hCol2 = mix(baseAlbedo * 1.32, studioKeyCol, 0.28);
        hairAdd += (hCol1 * lobe1 * 0.64 + hCol2 * lobe2 * 0.40) * anisoAmt * hSpecAmt * hVis;

        // Directional backlight-gated Hair Rim (ZERO flat white all-around Fresnel halo!)
        mediump float hRimAmt = clamp(uUniHairA.w * ovRimU, 0.0, 1.6);
        if (hRimAmt > 0.005) {
          mediump float backGate = smoothstep(0.08, 0.72, dot(V, -Lkey)) * smoothstep(-0.25, 0.45, uNdL * 0.5 + 0.5);
          mediump float hEdge = pow(clamp(1.0 - uNdV, 0.0, 1.0), 2.8);
          mediump vec3 rimTint = mix(baseAlbedo * 1.25, studioKeyCol, 0.42);
          hairAdd += rimTint * hEdge * backGate * 0.55 * hRimAmt;
        }
      }

      // -------------------------------------------------------------------------
      // 3. SMART METALLIC PBR & FABRIC MODULE
      //    - Metals & Accessories: true conductor colored-F0 chrome + brushed anisotropy
      //    - Cloth: tactile dielectric woven PBR + albedo-tinted velvet sheen
      //    - Skin & Face: NEVER enters this branch (100% organic, 0% metallic)
      // -------------------------------------------------------------------------
      mediump vec3 fabricAdd = vec3(0.0);
      mediump float metalDiffuseKill = 1.0;
      if (metalFlag > 0.5 || accFlag > 0.5) {
        mediump float mStrength = clamp(uUniMetal.x, 0.0, 1.35);
        mediump float mAniso = clamp(uUniMetal.y, 0.0, 1.25);
        mediump float mChrome = clamp(uUniMetal.z, 0.0, 1.5);
        mediump float metalMask = clamp((metalFlag * 0.96 + accFlag * 0.72) * mStrength, 0.0, 1.0);
        mediump float edgeKillM = smoothstep(0.08, 0.36, uNdV);

        // True conductors darken diffusely so colored studio reflections define the metal
        metalDiffuseKill = 1.0 - metalMask * 0.86;
        mediump vec3 metalF0 = mix(vec3(0.04), clamp(baseAlbedo * 1.16, vec3(0.20), vec3(1.0)), metalMask);
        mediump float mRough = clamp(activeRough * mix(1.0, 0.42, mChrome * 0.55), 0.04, 0.62);

        // Crisp primary GGX conductor specular
        mediump float Dm = mmdGGX(uNdH, mRough);
        mediump float Vm = mmdVisSmith(max(uNdL, 0.08), max(uNdV, 0.12), mRough);
        mediump float chromeBoost = 0.68 + mChrome * 0.82;
        fabricAdd += metalF0 * (0.58 * chromeBoost * Dm * Vm * ovSpecU * lookSpecMul) * edgeKillM * max(0.0, uNdL);

        // Brushed anisotropic metal streak (machined gold/steel/chrome highlight)
        if (mAniso > 0.01) {
          mediump float tDotH = dot(Tu, Hu);
          mediump float bDotH = dot(Bu, Hu);
          mediump float anisoExp = mix(10.0, 48.0, 1.0 - mRough);
          mediump float streak = exp2(-(bDotH * bDotH * anisoExp + tDotH * tDotH * 2.2));
          fabricAdd += metalF0 * studioKeyCol * (streak * 0.62 * mAniso * metalMask * ovSpecU * lookSpecMul) * edgeKillM * smoothstep(-0.12, 0.42, uNdL);
        }

        // High-contrast Blender LookDev Studio reflection (no white 360° silhouette rim)
        mediump vec3 envM = mmdStudioEnv(reflect(-V, Nsurf), mRough);
        mediump vec3 shapedEnv = pow(max(envM, vec3(0.0)), vec3(mix(1.0, 1.32, clamp(mChrome, 0.0, 1.0))));
        fabricAdd += shapedEnv * metalF0 * (0.85 * chromeBoost * metalMask * ovSpecU * max(0.25, lookSpecMul)) * edgeKillM;
      }

      if (clothFlag > 0.005) {
        mediump float fPbr = clamp(uUniFabricA.x * ovSpecU, 0.0, 1.6) * lookSpecMul;
        mediump float edgeKill = smoothstep(0.10, 0.42, uNdV);
        mediump float Df = mmdGGX(uNdH, activeRough);
        mediump float Vf = mmdVisSmith(max(uNdL, 0.08), max(uNdV, 0.12), activeRough);
        fabricAdd += studioKeyCol * (0.16 * Df * Vf * fPbr) * edgeKill * max(0.0, uNdL);

        // Albedo-tinted Charlie/velvet microfiber sheen (key-lit only, ZERO white silhouette wash)
        mediump float fSheen = clamp(uUniFabricA.y, 0.0, 1.5);
        if (fSheen > 0.005) {
          mediump float charlie = pow(clamp(1.0 - uNdV, 0.0, 1.0), 2.6) * smoothstep(0.05, 0.48, wrapNdL);
          mediump vec3 sheenCol = mix(baseAlbedo * 1.18, studioKeyCol, 0.24);
          fabricAdd += sheenCol * charlie * (0.48 * fSheen);
        }

        // Subtle grounded sheen on glossy fabrics
        if (activeRough < 0.62) {
          mediump vec3 envF = mmdStudioEnv(reflect(-V, Nsurf), clamp(activeRough + 0.12, 0.22, 0.80));
          fabricAdd += envF * (0.055 * (1.0 - activeRough) * fPbr) * edgeKill * (0.35 + 0.65 * wrapNdL);
        }

        // Thin-Cloth Backlight Translucency (no grazing edge spike)
        mediump float fTrans = clamp(uUniFabricA.w, 0.0, 1.2);
        if (fTrans > 0.005) {
          mediump float btF = clamp(dot(V, -Lkey) * 0.5 + 0.5, 0.0, 1.0);
          fabricAdd += baseAlbedo * studioKeyCol * (btF * btF) * edgeKill * 0.34 * fTrans;
        }
      }

      // -------------------------------------------------------------------------
      // 4. EYE CORNEA (always crisp & lively)
      // -------------------------------------------------------------------------
      mediump vec3 eyeAdd = vec3(0.0);
      if (eyeFlag > 0.5) {
        eyeAdd = mmdStudioEnv(reflect(-V, N), 0.07) * 0.22 + studioKeyCol * pow(uNdH, 76.0) * 0.48;
      }

      mediump float cav = mix(1.0, mmdCavityAO(Nsurf, uNdV, uAoStrength), 0.78);
      mediump vec3 col = (litDiffuse * metalDiffuseKill * wetDampMul + skinAdd) * cav + skinRefl + hairAdd + fabricAdd + eyeAdd;

      // -------------------------------------------------------------------------
      // 5. OPTIONAL MATCAP (default 0.0 — zero cost when off)
      // -------------------------------------------------------------------------
      mediump float mcAmt = clamp(uUniMatCap.x, 0.0, 1.0) * (1.0 - eyeFlag * 0.85);
      if (mcAmt > 0.005) {
        mediump float mcMode = uUniMatCap.y;
        mediump vec2 mcUv = clamp(vec2(Nsurf.x * 0.5 + 0.5, 0.5 - Nsurf.y * 0.5), 0.002, 0.998);
        mediump vec3 mcSample = vec3(1.0);
        if (mcMode > 3.5 && uMatSphereMode > 0.5) {
          mcSample = texture2D(uMatSphereMap, mcUv).rgb;
        } else if (mcMode > 2.5) {
          mediump float band = smoothstep(-0.35, 0.45, Nsurf.y) * 0.72 + 0.18;
          mediump float spec = pow(max(0.0, dot(Nsurf, normalize(vec3(0.28, 0.62, 0.73)))), 18.0);
          mcSample = mix(vec3(0.22, 0.25, 0.34), vec3(0.95, 0.97, 1.0), band) + vec3(0.85) * spec;
        } else if (mcMode > 1.5) {
          mediump float sheen = 0.55 + 0.45 * Nsurf.y;
          mediump float sHi = pow(max(0.0, dot(Nsurf, normalize(vec3(0.18, 0.55, 0.82)))), 8.0);
          mcSample = vec3(0.82, 0.78, 0.86) * sheen + vec3(0.45, 0.42, 0.48) * sHi;
        } else if (mcMode > 0.5) {
          mediump float pWrap = smoothstep(-0.25, 0.75, Nsurf.y * 0.4 + Nsurf.z * 0.6);
          mcSample = mix(vec3(0.82, 0.78, 0.88), vec3(1.08, 1.02, 1.04), pWrap);
        } else {
          mediump float dome = 0.62 + 0.38 * smoothstep(-0.5, 0.85, Nsurf.y);
          mediump float keySpot = pow(max(0.0, dot(Nsurf, normalize(vec3(0.32, 0.52, 0.79)))), 6.0);
          mcSample = vec3(0.88, 0.89, 0.94) * dome + vec3(0.32, 0.30, 0.28) * keySpot;
        }
        col = mix(col, baseAlbedo * mcSample * 0.94, mcAmt);
      }

      // Output clean linear scene radiance; final color grading & sRGB conversion run once in PostFX / renderer.
      // ZERO fwidth(NdotV) screen-space ink outlines here! Outlines use smooth inverted-hull BackSide meshes.
    `;
}

function buildAdvancedLayersCode(
  _activeShaderId: ShaderId,
  complexity: 'minimal' | 'standard' | 'full',
  _skinOn: boolean,
  wetOn: boolean,
  _hairOn: boolean,
  _toonOn: boolean,
  pointOn: boolean,
  spotOn: boolean,
  hdrOn: boolean,
  _rimOn: boolean
): string {
  const isMinimal = complexity === 'minimal';
  const isFull = complexity === 'full';

  return `
    // --- Unified Multi-Light Rig & Optional WetCoat Layer ---
    // Legacy duplicate skin/hair/toon/rim overlays bypassed to prevent white rim halos on tail/body.
    mediump float mRole = uMatRole;
    mediump float isSkinRole = (mRole > 0.5 && mRole < 2.5) ? 1.0 : 0.0;
    mediump float isEyeRole  = (mRole > 3.5 && mRole < 4.5) ? 1.0 : 0.0;
    mediump float isMetalRole = (mRole > 4.5 && mRole < 5.5) ? 1.0 : 0.0;
    mediump float ovEn = step(0.5, uMatOverrideA.x);
    mediump float ovSpec = mix(1.0, uMatOverrideA.z, ovEn);
    mediump float ovCoat = mix(1.0, uMatOverrideA.w, ovEn);
    mediump float ovWet = mix(1.0, uMatOverrideB.z, ovEn);
    mediump float ovNormal = mix(1.0, uMatOverrideC.y, ovEn);
    mediump float specAA = clamp(uSpecAntialias, 0.0, 1.5) * 0.04 * (1.0 - NdotV);

    mediump float footProximity = 1.0 - smoothstep(0.0, 0.36, max(0.0, vWorldY));
    mediump float contactAO = 1.0 - footProximity * clamp(uContactShadowStrength, 0.0, 1.5) * 0.22 * (1.0 - vHemiMix * 0.5);
    mediump float advCav = mmdCavityAO(N, NdotV, uAdvAoStrength * 0.55) * contactAO;

    mediump vec3 extraLights = albedo * uFillLightColor * max(dot(N, uFillLightDirView), 0.0) * 0.16;

    ${pointOn && !isMinimal ? `
    mediump vec3 toPt = uPointLightPosView - vViewPosition;
    mediump float ptDist = length(toPt);
    mediump vec3 Lpt = toPt / max(0.001, ptDist);
    mediump float ptAtt = clamp(1.0 - ptDist / max(0.5, uPointLightRadius), 0.0, 1.0);
    ptAtt *= ptAtt;
    mediump float ptNdL = max(dot(N, Lpt), 0.0);
    mediump vec3 Hpt = normalize(Lpt + V);
    mediump float ptSpec = mmdGGX(max(dot(N, Hpt), 0.0), max(0.12, rough)) * 0.14 * ptNdL * ovSpec;
    extraLights += (albedo * ptNdL * 0.55 + vec3(ptSpec)) * uPointLightColor * ptAtt;
    ` : ''}

    ${spotOn && !isMinimal ? `
    mediump vec3 toSp = uSpotLightPosView - vViewPosition;
    mediump float spDist = length(toSp);
    mediump vec3 Lsp = toSp / max(0.001, spDist);
    mediump float theta = dot(-Lsp, uSpotLightDirView);
    mediump float cone = clamp((theta - uSpotLightParams.x) / max(0.001, uSpotLightParams.y - uSpotLightParams.x), 0.0, 1.0);
    mediump float spNdL = max(dot(N, Lsp), 0.0);
    mediump vec3 Hsp = normalize(Lsp + V);
    mediump float spSpec = mmdGGX(max(dot(N, Hsp), 0.0), max(0.12, rough)) * 0.16 * spNdL * ovSpec;
    mediump float spAtt = 1.0 / (1.0 + 0.09 * spDist * spDist);
    extraLights += (albedo * spNdL * 0.60 + vec3(spSpec)) * uSpotLightColor * cone * spAtt;
    ` : ''}

    col = col * advCav + extraLights * advCav;
    // Overlapping legacy WetCoat & HDR Fresnel rim blocks PERMANENTLY REMOVED (single live skinWet in buildFragmentKernel).
  `;
}

export function createCharacterMaterialLocalUniforms(
  role: MaterialRole = 'cloth',
  meta?: PMXMaterialMeta,
  sphereMap?: THREE.Texture | null
): CharacterMaterialLocalUniforms {
  const spMode = sphereMap && meta && (meta.sphereMode === 1 || meta.sphereMode === 2) ? meta.sphereMode : 0;
  return {
    uMatRole: { value: materialRoleToIndex(role) },
    uMatOverrideA: { value: new THREE.Vector4(0, -1, 1, 1) },
    uMatOverrideB: { value: new THREE.Vector4(1, 1, 1, 1) },
    uMatOverrideC: {
      value: new THREE.Vector4(
        1,
        1,
        1,
        meta ? Math.min(1.0, Math.max(0.0, meta.specularPower / 100)) : 0.0
      ),
    },
    uMatSphereMap: { value: sphereMap || getSharedDummyWhiteTexture() },
    uMatSphereMode: { value: spMode },
    uMatDiffuseTint: {
      value: meta
        ? new THREE.Vector4(meta.diffuse[0], meta.diffuse[1], meta.diffuse[2], meta.diffuse[3])
        : new THREE.Vector4(1, 1, 1, 1),
    },
    uMatLiveScreen: { value: 0.0 },
    uMatScreenUvTransform: { value: new THREE.Vector4(1, 1, 0, 0) },
  };
}

export function resolveAdvRoleKey(role: MaterialRole, overrideEnabled: boolean): 'sk' | 'hr' | 'ot' | 'custom' {
  if (overrideEnabled) return 'custom';
  if (role === 'skin' || role === 'face') return 'sk';
  if (role === 'hair') return 'hr';
  return 'ot';
}

export function configureCharacterMaterialMeta(
  mat: THREE.Material,
  role: MaterialRole,
  meta?: PMXMaterialMeta,
  sphereMap?: THREE.Texture | null
): void {
  mat.userData.materialRole = role;
  const ovEn = Boolean((mat.userData.localUniforms as CharacterMaterialLocalUniforms | undefined)?.uMatOverrideA.value.x);
  const nextRk = resolveAdvRoleKey(role, ovEn);
  if (mat.userData.advRoleKey !== nextRk) {
    mat.userData.advRoleKey = nextRk;
    mat.needsUpdate = true;
  }
  if (meta) mat.userData.materialMeta = meta;
  if (role === 'skin' || role === 'face') {
    mat.userData.isBodySkin = true;
  }
  const existing = mat.userData.localUniforms as CharacterMaterialLocalUniforms | undefined;
  const spMode = sphereMap && meta && (meta.sphereMode === 1 || meta.sphereMode === 2) ? meta.sphereMode : 0;
  if (existing) {
    existing.uMatRole.value = materialRoleToIndex(role);
    existing.uMatSphereMap.value = sphereMap || getSharedDummyWhiteTexture();
    existing.uMatSphereMode.value = spMode;
    if (meta) {
      existing.uMatDiffuseTint.value.set(meta.diffuse[0], meta.diffuse[1], meta.diffuse[2], meta.diffuse[3]);
      existing.uMatOverrideC.value.w = Math.min(1.0, Math.max(0.0, meta.specularPower / 100));
    }
  } else {
    mat.userData.localUniforms = createCharacterMaterialLocalUniforms(role, meta, sphereMap);
  }
}

export function applyMaterialSlotOverrideToMaterial(
  mat: THREE.Material,
  override: MaterialSlotOverride
): void {
  mat.userData.materialRole = override.role;
  const nextRk = resolveAdvRoleKey(override.role, override.overrideEnabled);
  if (mat.userData.advRoleKey !== nextRk) {
    mat.userData.advRoleKey = nextRk;
    mat.needsUpdate = true;
  }
  let local = mat.userData.localUniforms as CharacterMaterialLocalUniforms | undefined;
  if (!local) {
    local = createCharacterMaterialLocalUniforms(override.role, mat.userData.materialMeta);
    mat.userData.localUniforms = local;
  }
  local.uMatRole.value = materialRoleToIndex(override.role);
  local.uMatOverrideA.value.set(
    override.overrideEnabled ? 1.0 : 0.0,
    override.roughnessOverride,
    override.specularOverride,
    override.clearcoatOverride
  );
  local.uMatOverrideB.value.set(
    override.sssWeight,
    override.hairAnisoWeight,
    override.wetnessWeight,
    override.toonWeight
  );
  local.uMatOverrideC.value.set(
    override.rimWeight,
    override.normalStrength,
    override.outlineWeight,
    local.uMatOverrideC.value.w
  );
}

export function syncAdvancedShaderUniforms(
  uniforms: MMDShaderUniforms,
  cfg: AdvancedRenderConfig
): void {
  const { skin, wetCoat, hair, toon, lighting, quality } = cfg;

  uniforms.uSkinParamsA.value.set(
    skin.enabled ? 1.0 : 0.0,
    skin.sssStrength,
    skin.sssRadius,
    skin.softLightingWrap
  );
  uniforms.uSkinParamsB.value.set(
    skin.skinRoughness,
    skin.specularResponse,
    skin.microfacetBrdfBoost,
    skin.fresnelIntensity
  );
  uniforms.uSkinParamsC.value.set(
    skin.fresnelPower,
    skin.softHighlightGain,
    skin.microdetailStrength,
    skin.microdetailScale
  );
  uniforms.uSkinParamsD.value.set(skin.faceSoftnessBias, 0, 0, 0);
  uniforms.uSkinSssTint.value.set(skin.sssTint);

  const wetModeIdx =
    wetCoat.wetnessMaskMode === 'upper_glow'
      ? 1.0
      : wetCoat.wetnessMaskMode === 'sweat_streaks'
        ? 2.0
        : wetCoat.wetnessMaskMode === 'collar_shoulders'
          ? 3.0
          : 0.0;
  uniforms.uWetParamsA.value.set(
    wetCoat.enabled ? 1.0 : 0.0,
    wetCoat.clearcoatStrength,
    wetCoat.clearcoatRoughness,
    wetCoat.specularIntensity
  );
  uniforms.uWetParamsB.value.set(
    wetCoat.fresnelReflections,
    wetModeIdx,
    wetCoat.wetMaskThreshold,
    wetCoat.wetMaskContrast
  );
  uniforms.uWetParamsC.value.set(
    wetCoat.dropletMicroRelief,
    wetCoat.saturationPreserve,
    wetCoat.albedoDarkenLimit,
    wetCoat.wetClothingBleed
  );
  uniforms.uWetParamsD.value.set(
    wetCoat.rainSlideSpeed ?? 0.35,
    wetCoat.wetGlowBoost ?? 1.22,
    wetCoat.wetTintMix ?? 0.18,
    0.0
  );
  uniforms.uWetTintColor.value.set(wetCoat.wetTintColor || '#d8f3ff');

  uniforms.uHairParamsA.value.set(
    hair.enabled ? 1.0 : 0.0,
    hair.anisotropyStrength,
    hair.primaryRoughness,
    hair.primarySpecular
  );
  uniforms.uHairParamsB.value.set(
    hair.primaryHighlightShift,
    hair.secondaryLobeIntensity,
    hair.secondaryLobeShift,
    hair.secondaryLobeTintMix
  );
  uniforms.uHairParamsC.value.set(
    hair.fresnelRimIntensity,
    hair.fresnelRimWidth,
    hair.translucencyStrength,
    hair.normalDetailStrength
  );
  uniforms.uHairStrandFreq.value = hair.strandFrequency;

  const rampModeIdx =
    toon.rampMode === 'pmx_sharp_cel' ? 1.0 : toon.rampMode === 'soft_watercolor' ? 2.0 : 0.0;
  uniforms.uToonParamsA.value.set(
    toon.enabled ? 1.0 : 0.0,
    rampModeIdx,
    toon.celBands,
    toon.shadowTransitionSoftness
  );
  uniforms.uToonParamsB.value.set(
    toon.shadowShiftBias,
    toon.shadowDarkness,
    toon.toonWarmth,
    toon.rimIntensity
  );
  uniforms.uToonParamsC.value.set(
    toon.rimWidth,
    toon.rimThreshold,
    toon.hybridPbrMix,
    0.0
  );
  uniforms.uToonShadowTint.value.set(toon.shadowTint);

  uniforms.uHdrEnvIntensity.value = 0.0;
  uniforms.uAdvAoStrength.value = lighting.ambientOcclusionStrength;
  uniforms.uContactShadowStrength.value = lighting.contactShadowStrength;
  uniforms.uSpecAntialias.value = quality.specularAntialiasing;
  uniforms.uRimLightWidth.value = lighting.rimWidth;
  uniforms.uRimLightColor.value.setRGB(0, 0, 0);

  uniforms.uOutlineParams.value.set(
    toon.outlineWidth,
    toon.outlineDistanceFade,
    toon.outlineEnabled && quality.outlinePassEnabled ? 1.0 : 0.0,
    toon.hdOutlineEnabled ? 1.0 : 0.0
  );
  uniforms.uOutlineAdvA.value.set(
    toon.outlineMinScreenPx,
    toon.outlineMaxScreenPx,
    toon.outlineDistanceScale,
    toon.outlineDepthBias
  );
  uniforms.uOutlineAdvB.value.set(
    toon.outlineOpacity,
    toon.outlineSoftness,
    toon.outlineFaceWeight,
    toon.outlineHairWeight
  );
  uniforms.uOutlineColor.value.set(toon.outlineColor);
}

export function syncAdvancedMaterialVariants(
  model: LoadedMMDModel,
  cfg: AdvancedRenderConfig
): void {
  const cTier = cfg.quality.shaderComplexity;
  const sk = cfg.skin.enabled && cTier !== 'minimal';
  const wt = cfg.wetCoat.enabled;
  const hr = cfg.hair.enabled && cTier !== 'minimal';
  const tn = cfg.toon.enabled && cTier !== 'minimal';
  const pt = cfg.lighting.pointEnabled && cfg.lighting.pointIntensity > 0.005 && cTier !== 'minimal';
  const sp = cfg.lighting.spotEnabled && cfg.lighting.spotIntensity > 0.005 && cTier !== 'minimal';
  const hd = false;
  const rm = false;

  model.originalMaterials.forEach((_, mat) => {
    const std = mat as THREE.MeshStandardMaterial;
    if (!std.isMeshStandardMaterial) return;
    if ((std.userData.shaderId as ShaderId) === 'wet_clearcoat') return;
    const role = (std.userData.materialRole as MaterialRole | undefined) ?? 'cloth';
    const ovEn = Boolean((std.userData.localUniforms as CharacterMaterialLocalUniforms | undefined)?.uMatOverrideA.value.x);
    const rk = resolveAdvRoleKey(role, ovEn);
    const changed =
      std.userData.advComplexity !== cTier ||
      std.userData.advRoleKey !== rk ||
      std.userData.advSkinOn !== sk ||
      std.userData.advWetOn !== wt ||
      std.userData.advHairOn !== hr ||
      std.userData.advToonOn !== tn ||
      std.userData.advPointOn !== pt ||
      std.userData.advSpotOn !== sp ||
      std.userData.advHdrOn !== hd ||
      std.userData.advRimOn !== rm;
    std.userData.advComplexity = cTier;
    std.userData.advRoleKey = rk;
    std.userData.advSkinOn = sk;
    std.userData.advWetOn = wt;
    std.userData.advHairOn = hr;
    std.userData.advToonOn = tn;
    std.userData.advPointOn = pt;
    std.userData.advSpotOn = sp;
    std.userData.advHdrOn = hd;
    std.userData.advRimOn = rm;
    if (changed) {
      std.needsUpdate = true;
    }
  });
}

export function createMMDShaderMaterial(
  baseColor: THREE.Color,
  map: THREE.Texture | null,
  transparent: boolean,
  opacity: number,
  alphaTest: number,
  side: THREE.Side,
  baseRoughness: number,
  baseMetalness: number,
  uniforms: MMDShaderUniforms
): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({
    color: baseColor.clone(),
    map: map || null,
    transparent,
    opacity,
    alphaTest,
    side,
    roughness: baseRoughness,
    metalness: baseMetalness,
    envMapIntensity: 0.0,
  });

  if (transparent) {
    // Identical RGB NormalBlending, while pulling baseRt.a from 1.0 (stage) toward 0.0 (model) for zero-pass scope masking
    mat.blending = THREE.CustomBlending;
    mat.blendEquation = THREE.AddEquation;
    mat.blendSrc = THREE.SrcAlphaFactor;
    mat.blendDst = THREE.OneMinusSrcAlphaFactor;
    mat.blendSrcAlpha = THREE.ZeroFactor;
    mat.blendDstAlpha = THREE.OneMinusSrcAlphaFactor;
  }

  if (map) {
    map.colorSpace = THREE.SRGBColorSpace;
  }

  const defAdv = createDefaultAdvancedRenderConfig();
  mat.userData.shaderId = 'unified_mmd' as ShaderId;
  mat.userData.hasMorphTargets = true;
  mat.userData.inTorsoZone = true;
  mat.userData.sculptActive = false;
  mat.userData.scopeMaskVariant = false;
  mat.userData.advComplexity = defAdv.quality.shaderComplexity;
  mat.userData.advRoleKey = 'ot';
  mat.userData.advSkinOn = defAdv.skin.enabled;
  mat.userData.advWetOn = defAdv.wetCoat.enabled;
  mat.userData.advHairOn = defAdv.hair.enabled;
  mat.userData.advToonOn = defAdv.toon.enabled;
  mat.userData.advPointOn = defAdv.lighting.pointEnabled && defAdv.lighting.pointIntensity > 0.005;
  mat.userData.advSpotOn = defAdv.lighting.spotEnabled && defAdv.lighting.spotIntensity > 0.005;
  mat.userData.advHdrOn = defAdv.lighting.hdrEnvEnabled && defAdv.lighting.hdrEnvIntensity > 0.005;
  mat.userData.advRimOn = defAdv.lighting.rimEnabled && defAdv.lighting.rimIntensity > 0.005;
  mat.userData.materialRole = 'cloth' as MaterialRole;
  mat.userData.localUniforms = createCharacterMaterialLocalUniforms('cloth');

  mat.customProgramCacheKey = () => {
    const sid = (mat.userData.shaderId as ShaderId) || 'unified_mmd';
    const m = mat.userData.hasMorphTargets !== false ? 1 : 0;
    const t = mat.userData.inTorsoZone !== false ? 1 : 0;
    const s = t && mat.userData.sculptActive === true ? 1 : 0;
    const k = mat.userData.scopeMaskVariant === true ? 1 : 0;
    if (sid === 'wet_clearcoat') {
      return `mmd-wet-v1-m${m}-t${t}-s${s}-k${k}`;
    }
    const c = (mat.userData.advComplexity as string) || 'standard';
    const wt = mat.userData.advWetOn ? 1 : 0;
    const pt = mat.userData.advPointOn ? 1 : 0;
    const sp = mat.userData.advSpotOn ? 1 : 0;
    const hd = mat.userData.advHdrOn ? 1 : 0;
    return `mmd-uni-v34-${sid}-m${m}-t${t}-s${s}-k${k}-c${c}-${wt}${pt}${sp}${hd}`;
  };

  mat.onBeforeCompile = (shader) => {
    const activeShaderId: ShaderId = (mat.userData.shaderId as ShaderId) || 'unified_mmd';
    const hasMorph = mat.userData.hasMorphTargets !== false;
    const inTorso = mat.userData.inTorsoZone !== false;
    const sculpt = mat.userData.sculptActive === true;
    const scopeMask = mat.userData.scopeMaskVariant === true;
    const emitSculpt = inTorso && (sculpt || scopeMask);
    const advComplexity: 'minimal' | 'standard' | 'full' =
      mat.userData.advComplexity === 'minimal' || mat.userData.advComplexity === 'full'
        ? mat.userData.advComplexity
        : 'standard';
    const advRoleKey = (mat.userData.advRoleKey as string) || 'ot';
    const advSkinOn = Boolean(mat.userData.advSkinOn) && (advRoleKey === 'sk' || advRoleKey === 'custom');
    const advWetOn = Boolean(mat.userData.advWetOn);
    const advHairOn = Boolean(mat.userData.advHairOn) && (advRoleKey === 'hr' || advRoleKey === 'custom');
    const advToonOn = Boolean(mat.userData.advToonOn);
    const advPointOn = Boolean(mat.userData.advPointOn);
    const advSpotOn = Boolean(mat.userData.advSpotOn);
    const advHdrOn = Boolean(mat.userData.advHdrOn);
    const advRimOn = Boolean(mat.userData.advRimOn);
    const localUniforms =
      (mat.userData.localUniforms as CharacterMaterialLocalUniforms | undefined) ??
      createCharacterMaterialLocalUniforms((mat.userData.materialRole as MaterialRole) || 'cloth');
    mat.userData.localUniforms = localUniforms;

    shader.uniforms.uClothShell = { value: mat.userData.isCloth ? 1.0 : 0.0 };
    Object.assign(shader.uniforms, uniforms, localUniforms);

    shader.vertexShader = `
      uniform float uClothShell;
      uniform float uOutfitClearance;
      uniform float uHideInnerBody;
      uniform float uClothesCoverActive;
      uniform float uMaskOutputMode;
      uniform float uHasActiveMorphs;
      uniform float uMirrorFastPass;
      uniform float uModelHeight;
      uniform vec3 uBoobCenter;
      uniform float uChestMaxY;
      uniform float uBoobSize;
      uniform vec4 uBoobSculpt;
      uniform float uWaistY;
      uniform vec4 uWaistHipScale;
      uniform vec3 uAssCenter;
      uniform float uAssSize;
      uniform vec4 uThighBounds;
      uniform float uThighSize;
      uniform vec3 uChestCenter;
      uniform vec3 uChestOffsetL;
      uniform vec3 uChestOffsetR;
      uniform vec3 uChestWaveL;
      uniform vec3 uChestWaveR;
      uniform vec3 uHipCenter;
      uniform vec3 uHipOffsetL;
      uniform vec3 uHipOffsetR;
      uniform vec3 uHipWaveL;
      uniform vec3 uHipWaveR;
      uniform vec3 uThighOffsetL;
      uniform vec3 uThighOffsetR;
      uniform vec3 uBellyOffset;
      uniform vec3 uBreathLift;
      uniform vec3 uFaceOffset;
      uniform float uUseVertexChest;
      uniform float uUseVertexHip;
      uniform float uUseVertexThigh;
      uniform float uUseVertexBelly;
      uniform vec4 uZZZSquashVolume;
      varying float vHemiMix;
      varying vec2 vMmdUv;
      varying float vNormHeight;
      varying float vWorldY;
      varying vec3 vObjPos;
      varying vec3 vObjNormal;
      ${scopeMask ? 'varying vec4 vBodyZoneMask;' : ''}
      ${activeShaderId === 'wet_clearcoat' ? WET_COAT_VERTEX_PARS : ''}
    ` + shader.vertexShader;

    if (hasMorph) {
      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <morphnormal_vertex>',
          `if (uHasActiveMorphs > 0.5) {\n#include <morphnormal_vertex>\n}`
        )
        .replace(
          '#include <morphtarget_vertex>',
          `if (uHasActiveMorphs > 0.5) {\n#include <morphtarget_vertex>\n}`
        );
    } else {
      shader.vertexShader = shader.vertexShader
        .replace('#include <morphnormal_vertex>', '')
        .replace('#include <morphtarget_vertex>', '');
    }

    const sculptVertexCode = emitSculpt
      ? `
      float coverB = 0.0;
      float coverA = 0.0;
      float zoneChestMask = 0.0;
      float zoneAssMask = 0.0;
      float zoneThighMask = 0.0;

      bool innerCullActive = uHideInnerBody > 0.5 && uClothesCoverActive > 0.5 && uClothShell < 0.5;
      bool needBoobSculpt = abs(uBoobSize - 1.0) > 0.005 || abs(uBoobSculpt.x - 1.0) > 0.003 || abs(uBoobSculpt.y - 1.0) > 0.003 || abs(uBoobSculpt.z) > 0.003 || (uClothShell > 0.5 && abs(uOutfitClearance - 1.0) > 0.005) || innerCullActive;
      bool needAssSculpt = abs(uAssSize - 1.0) > 0.005 || abs(uWaistHipScale.z) > 0.003 || (uClothShell > 0.5 && abs(uOutfitClearance - 1.0) > 0.005) || innerCullActive;
      bool needThighSculpt = abs(uThighSize - 1.0) > 0.005 || (uClothShell > 0.5 && abs(uOutfitClearance - 1.0) > 0.005);
      ${scopeMask ? 'bool needMaskZones = uMaskOutputMode > 0.5;' : 'const bool needMaskZones = false;'}

      // --- BOOB PROPORTIONS (strictly locked below clavicle/neck) ---
      float cutoffSpan = clamp(uBoobSculpt.w, 0.45, 1.15);
      float ceilingY = min(uBoobCenter.y + 0.068 * hScale * cutoffSpan, uChestMaxY);
      if ((needBoobSculpt || needMaskZones) && transformed.y > uBoobCenter.y - 0.185 * hScale && transformed.y < ceilingY) {
        float sideSignB = transformed.x >= 0.0 ? 1.0 : -1.0;
        float spacingShift = (uBoobSculpt.y - 1.0) * 0.025 * hScale;
        vec3 bCenter = vec3(sideSignB * max(0.015 * hScale, uBoobCenter.x + spacingShift), uBoobCenter.y, uBoobCenter.z);
        vec3 toVertB = transformed - bCenter;
        float distB = length(toVertB);

        float rMaxB = 0.138 * hScale;
        float radialB = 1.0 - smoothstep(0.012 * hScale, rMaxB, distB);
        float frontMaskB = smoothstep(-0.025 * hScale, 0.032 * hScale, toVertB.z);

        float vertMaskB = smoothstep(uBoobCenter.y - 0.18 * hScale, uBoobCenter.y - 0.075 * hScale, transformed.y)
                        * (1.0 - smoothstep(ceilingY - 0.042 * hScale, ceilingY, transformed.y));

        float weightB = radialB * frontMaskB * vertMaskB;
        if (needMaskZones) {
          zoneChestMask = smoothstep(0.05, 0.45, weightB);
        }

        if (innerCullActive) {
          float cupInnerY = smoothstep(uBoobCenter.y - 0.16 * hScale, uBoobCenter.y - 0.08 * hScale, transformed.y)
                          * (1.0 - smoothstep(uBoobCenter.y - 0.025 * hScale, uBoobCenter.y + 0.005 * hScale, transformed.y));
          float cupDepth = smoothstep(0.012 * hScale, 0.038 * hScale, toVertB.z);
          coverB = radialB * cupInnerY * cupDepth;
        }

        float deltaB = uBoobSize - 1.0;
        float projBias = (uBoobSculpt.x - 1.0) * 0.055;
        if (abs(deltaB) > 0.005 || abs(projBias) > 0.003 || abs(uBoobSculpt.z) > 0.003) {
          vec3 sculptedDir = vec3(
            toVertB.x * 0.72,
            min(toVertB.y * 0.14, 0.0015 * hScale) - max(0.0, deltaB) * 0.014 * hScale,
            max(0.0, toVertB.z) + 0.036 * hScale
          );
          vec3 pushDirB = length(sculptedDir) > 1e-5 ? normalize(sculptedDir) : vec3(0.0, 0.0, 1.0);
          float scaleMultB = (uClothShell > 0.5 && deltaB > 0.0) ? 0.138 : 0.115;
          transformed += pushDirB * ((deltaB * scaleMultB + projBias) * hScale * weightB);
          transformed.y -= uBoobSculpt.z * hScale * weightB;
          transformed.x += sideSignB * spacingShift * 0.65 * weightB;
        }

        if (uClothShell > 0.5 && weightB > 0.01) {
          float clearMult = max(0.0, uOutfitClearance);
          float normalPushB = (max(0.0, deltaB) * 0.016 + (clearMult - 1.0) * 0.012) * hScale * weightB;
          transformed += vec3(objectNormal.x, min(objectNormal.y, 0.05), max(0.0, objectNormal.z)) * normalPushB;
        }
      }

      // --- WAIST & HIP WIDTH SCULPT ---
      {
        float waistDelta = uWaistHipScale.x - 1.0;
        if (abs(waistDelta) > 0.005 && abs(transformed.y - uWaistY) < 0.34 * hScale) {
          float wSpan = 0.13 * hScale;
          float wDiff = (transformed.y - uWaistY) / max(0.03, wSpan);
          float wMask = exp2(-wDiff * wDiff * 1.442695);
          float rXZ = length(transformed.xz);
          if (rXZ > 0.02 * hScale && rXZ < 0.24 * hScale) {
            transformed.x += (transformed.x / rXZ) * waistDelta * 0.055 * hScale * wMask;
            transformed.z += (transformed.z / rXZ) * waistDelta * 0.038 * hScale * wMask;
          }
        }
        float hipWDelta = uWaistHipScale.y - 1.0;
        if (abs(hipWDelta) > 0.005 && transformed.y > uAssCenter.y - 0.145 * hScale && transformed.y < uAssCenter.y + 0.145 * hScale) {
          float hMask = smoothstep(uAssCenter.y - 0.14 * hScale, uAssCenter.y - 0.02 * hScale, transformed.y)
                      * (1.0 - smoothstep(uAssCenter.y + 0.04 * hScale, uAssCenter.y + 0.14 * hScale, transformed.y));
          transformed.x *= 1.0 + hipWDelta * 0.22 * hMask;
        }
      }

      // --- ASS PROPORTIONS ---
      if ((needAssSculpt || needMaskZones) && transformed.y > uAssCenter.y - 0.175 * hScale && transformed.y < uAssCenter.y + 0.145 * hScale) {
        float sideSignA = transformed.x >= 0.0 ? 1.0 : -1.0;
        vec3 aCenter = vec3(sideSignA * uAssCenter.x, uAssCenter.y, uAssCenter.z);
        vec3 toVertA = transformed - aCenter;
        float distA = length(toVertA);

        float rMaxA = 0.155 * hScale;
        float radialA = 1.0 - smoothstep(0.015 * hScale, rMaxA, distA);
        float backMaskA = smoothstep(0.025 * hScale, -0.022 * hScale, toVertA.z);
        float vertMaskA = smoothstep(uAssCenter.y - 0.17 * hScale, uAssCenter.y - 0.075 * hScale, transformed.y)
                        * (1.0 - smoothstep(uAssCenter.y + 0.02 * hScale, uAssCenter.y + 0.14 * hScale, transformed.y));

        float weightA = radialA * backMaskA * vertMaskA;
        if (needMaskZones) {
          zoneAssMask = smoothstep(0.05, 0.45, weightA);
        }

        if (innerCullActive) {
          float gluteInnerY = smoothstep(uAssCenter.y - 0.14 * hScale, uAssCenter.y - 0.06 * hScale, transformed.y)
                            * (1.0 - smoothstep(uAssCenter.y + 0.02 * hScale, uAssCenter.y + 0.05 * hScale, transformed.y));
          float gluteDepth = smoothstep(-0.010 * hScale, -0.035 * hScale, toVertA.z);
          coverA = radialA * gluteInnerY * gluteDepth;
        }

        if (abs(uAssSize - 1.0) > 0.005 || abs(uWaistHipScale.z) > 0.003) {
          float deltaA = uAssSize - 1.0;
          vec3 rawPushA = vec3(toVertA.x * 0.85, toVertA.y * 0.45, toVertA.z - 0.032 * hScale);
          vec3 pushDirA = length(rawPushA) > 1e-5 ? normalize(rawPushA) : vec3(0.0, 0.0, -1.0);
          float scaleMultA = (uClothShell > 0.5 && deltaA > 0.0) ? 0.15 : 0.118;
          transformed += pushDirA * (deltaA * scaleMultA * hScale * weightA);
          transformed.y += uWaistHipScale.z * hScale * weightA;
        }

        if (uClothShell > 0.5 && weightA > 0.01) {
          float deltaA = max(0.0, uAssSize - 1.0);
          float clearMult = max(0.0, uOutfitClearance);
          float normalPushA = (deltaA * 0.018 + (clearMult - 1.0) * 0.012) * hScale * weightA;
          transformed += objectNormal * normalPushA;
        }
      }

      float bodyCover = max(coverB, coverA);
      if (innerCullActive && bodyCover > 0.01) {
        transformed -= objectNormal * (bodyCover * 0.022 * hScale);
        if (bodyCover > 0.88) {
          mmdClipHiddenInner = 1.0;
        }
      }

      // --- THIGH PROPORTIONS ---
      if ((needThighSculpt || needMaskZones) && transformed.y > uThighBounds.z && transformed.y < uThighBounds.y + 0.042 * hScale) {
        float sideSignT = transformed.x >= 0.0 ? 1.0 : -1.0;
        float legAxisX = sideSignT * uThighBounds.x;
        float hipTopY = uThighBounds.y;
        float kneeY = uThighBounds.z;

        float vertMaskT = smoothstep(kneeY, kneeY + 0.05 * hScale, transformed.y)
                        * (1.0 - smoothstep(hipTopY - 0.05 * hScale, hipTopY + 0.04 * hScale, transformed.y));

        vec2 toThigh = vec2(transformed.x - legAxisX, transformed.z - uThighBounds.w);
        float distT = length(toThigh);
        float rMaxT = 0.118 * hScale;
        float radialT = 1.0 - smoothstep(0.02 * hScale, rMaxT, distT);

        float weightT = vertMaskT * radialT;
        if (needMaskZones) {
          zoneThighMask = smoothstep(0.05, 0.45, weightT);
        }

        if (abs(uThighSize - 1.0) > 0.005) {
          float deltaT = uThighSize - 1.0;
          vec2 rawPushT = toThigh + vec2(0.01 * sideSignT, 0.0);
          vec2 pushDirT = length(rawPushT) > 1e-5 ? normalize(rawPushT) : vec2(sideSignT, 0.0);
          float scaleMultT = (uClothShell > 0.5 && deltaT > 0.0) ? 0.125 : 0.09;
          transformed.x += pushDirT.x * deltaT * scaleMultT * hScale * weightT;
          transformed.z += pushDirT.y * deltaT * scaleMultT * hScale * weightT;
        }

        if (uClothShell > 0.5 && weightT > 0.01) {
          float deltaT = max(0.0, uThighSize - 1.0);
          float clearMult = max(0.0, uOutfitClearance);
          float normalPushT = (deltaT * 0.015 + (clearMult - 1.0) * 0.010) * hScale * weightT;
          transformed += objectNormal * normalPushT;
        }
      }
      `
      : '';

    const maskWriteCode = scopeMask
      ? emitSculpt
        ? `
      float zoneHeadMask = needMaskZones ? smoothstep(uChestMaxY + 0.03 * hScale, uChestMaxY + 0.14 * hScale, transformed.y) : 0.0;
      vBodyZoneMask = vec4(zoneChestMask, zoneAssMask, zoneThighMask, zoneHeadMask);
      `
        : `
      float zoneHeadMask = uMaskOutputMode > 0.5 ? smoothstep(uChestMaxY + 0.03 * hScale, uChestMaxY + 0.14 * hScale, transformed.y) : 0.0;
      vBodyZoneMask = vec4(0.0, 0.0, 0.0, zoneHeadMask);
      `
      : '';

    const jiggleVertexCode = inTorso
      ? `
      // --- UNIFIED JIGGLE VERTEX DEFORMATION (C2 seam-free radial jelly cushion) ---
      float chestRMagSq = dot(uChestOffsetL, uChestOffsetL) + dot(uChestOffsetR, uChestOffsetR) + dot(uChestWaveL, uChestWaveL) + dot(uChestWaveR, uChestWaveR);
      if (uUseVertexChest > 0.001 && chestRMagSq > 1e-9 && transformed.y > uBoobCenter.y - 0.215 * hScale && transformed.y < uChestMaxY + 0.055 * hScale) {
        float lrChest = smoothstep(-0.048 * hScale, 0.048 * hScale, transformed.x);
        vec3 cOffRaw = mix(uChestOffsetR, uChestOffsetL, lrChest);
        float cLen = length(cOffRaw);
        vec3 cOff = cOffRaw / (1.0 + cLen / max(0.09 * hScale, 0.21 * hScale));
        vec3 cWave = mix(uChestWaveR, uChestWaveL, lrChest);
        float cSideX = mix(-uBoobCenter.x, uBoobCenter.x, lrChest);
        vec3 dC = transformed - vec3(cSideX, uBoobCenter.y, uBoobCenter.z);
        float sizeScaleC = clamp(uBoobSize, 0.85, 1.85);
        float rMaxC = 0.222 * hScale * (0.78 + 0.22 * sizeScaleC);
        vec3 dCEll = vec3(dC.x * 0.86, dC.y * 0.92, dC.z * 0.82);
        float uC = 1.0 - smoothstep(0.036 * hScale, rMaxC, length(dCEll));
        float rC = uC * uC * (3.0 - 2.0 * uC);
        float fC = smoothstep(-0.048 * hScale, 0.042 * hScale, dC.z);
        float vC = smoothstep(uBoobCenter.y - 0.210 * hScale, uBoobCenter.y - 0.062 * hScale, transformed.y)
                 * (1.0 - smoothstep(uChestMaxY - 0.032 * hScale, uChestMaxY + 0.048 * hScale, transformed.y));
        float pivotYC = uChestMaxY - 0.012 * hScale;
        float leverY = clamp((pivotYC - transformed.y) / max(0.055 * hScale, 0.20 * hScale), 0.0, 1.32);
        float wC = rC * fC * vC * uUseVertexChest;
        float wPend = wC * (0.22 + 1.04 * smoothstep(0.0, 1.32, leverY));
        float crestMask = smoothstep(0.0, 0.085 * hScale, max(0.0, dC.z));
        float bulgeBellC = rC * (1.0 - rC) * 4.0;
        float wCrestC = wC * crestMask;
        float sqGainC = clamp(uZZZSquashVolume.x, 0.0, 2.2);
        float volGainC = clamp(uZZZSquashVolume.y, 0.0, 2.2);
        float squashY = clamp(-cOff.y / max(0.02 * hScale, 0.068 * hScale), -0.85, 1.05);
        float bulgeAmtC = squashY * 0.18 * volGainC + abs(cOff.z) * 0.28 * sqGainC;
        vec2 radXZC = vec2(dC.x, max(0.0, dC.z));
        float radLenC = length(radXZC);
        vec2 bulgeDirC = radLenC > 1e-4 ? (radXZC / radLenC) : vec2(0.0, 1.0);
        vec3 poissonBulgeC = vec3(
          bulgeDirC.x * bulgeAmtC * bulgeBellC * 0.034 * hScale,
          cOff.y * 0.14 * (0.48 - leverY),
          bulgeDirC.y * bulgeAmtC * bulgeBellC * 0.024 * hScale
        );
        transformed += (cOff + poissonBulgeC) * wPend + cWave * (wCrestC * 0.58);
      }
      float hipRMagSq = dot(uHipOffsetL, uHipOffsetL) + dot(uHipOffsetR, uHipOffsetR) + dot(uHipWaveL, uHipWaveL) + dot(uHipWaveR, uHipWaveR);
      if (uUseVertexHip > 0.001 && hipRMagSq > 1e-9 && transformed.y > uAssCenter.y - 0.220 * hScale && transformed.y < uAssCenter.y + 0.165 * hScale) {
        float lrHip = smoothstep(-0.052 * hScale, 0.052 * hScale, transformed.x);
        vec3 hOffRaw = mix(uHipOffsetR, uHipOffsetL, lrHip);
        float hLen = length(hOffRaw);
        vec3 hOff = hOffRaw / (1.0 + hLen / max(0.09 * hScale, 0.21 * hScale));
        vec3 hWave = mix(uHipWaveR, uHipWaveL, lrHip);
        float hSideX = mix(-uAssCenter.x, uAssCenter.x, lrHip);
        vec3 dH = transformed - vec3(hSideX, uAssCenter.y, uAssCenter.z);
        float sizeScaleH = clamp(uAssSize, 0.85, 1.85);
        float rMaxH = 0.236 * hScale * (0.78 + 0.22 * sizeScaleH);
        vec3 dHEll = vec3(dH.x * 0.84, dH.y * 0.90, dH.z * 0.86);
        float uH = 1.0 - smoothstep(0.044 * hScale, rMaxH, length(dHEll));
        float rH = uH * uH * (3.0 - 2.0 * uH);
        float bH = smoothstep(0.048 * hScale, -0.045 * hScale, dH.z);
        float vH = smoothstep(uAssCenter.y - 0.210 * hScale, uAssCenter.y - 0.068 * hScale, transformed.y)
                 * (1.0 - smoothstep(uAssCenter.y + 0.032 * hScale, uAssCenter.y + 0.155 * hScale, transformed.y));
        float pivotYH = uAssCenter.y + 0.135 * hScale;
        float leverYH = clamp((pivotYH - transformed.y) / max(0.055 * hScale, 0.22 * hScale), 0.0, 1.32);
        float wH = rH * bH * vH * uUseVertexHip;
        float wPendH = wH * (0.24 + 1.02 * smoothstep(0.0, 1.32, leverYH));
        float crestH = smoothstep(0.0, 0.085 * hScale, max(0.0, -dH.z));
        float bulgeBellH = rH * (1.0 - rH) * 4.0;
        float wCrestH = wH * crestH;
        float sqGainH = clamp(uZZZSquashVolume.x, 0.0, 2.2);
        float volGainH = clamp(uZZZSquashVolume.y, 0.0, 2.2);
        float squashYH = clamp(-hOff.y / max(0.02 * hScale, 0.068 * hScale), -0.85, 1.05);
        float bulgeAmtH = squashYH * 0.18 * volGainH + abs(hOff.z) * 0.26 * sqGainH;
        vec2 radXZH = vec2(dH.x, min(0.0, dH.z));
        float radLenH = length(radXZH);
        vec2 bulgeDirH = radLenH > 1e-4 ? (radXZH / radLenH) : vec2(0.0, -1.0);
        vec3 poissonBulgeH = vec3(
          bulgeDirH.x * bulgeAmtH * bulgeBellH * 0.034 * hScale,
          -hOff.y * 0.12 * (0.45 - leverYH),
          bulgeDirH.y * bulgeAmtH * bulgeBellH * 0.024 * hScale
        );
        transformed += (hOff + poissonBulgeH) * wPendH + hWave * (wCrestH * 0.58);
      }
      float thighMagSq = dot(uThighOffsetL, uThighOffsetL) + dot(uThighOffsetR, uThighOffsetR);
      if (uUseVertexThigh > 0.001 && thighMagSq > 1e-9 && transformed.y > uThighBounds.z && transformed.y < uThighBounds.y + 0.03 * hScale) {
        float sideSignTh = transformed.x >= 0.0 ? 1.0 : -1.0;
        float lrTh = smoothstep(-0.03 * hScale, 0.03 * hScale, transformed.x);
        vec3 tOff = mix(uThighOffsetR, uThighOffsetL, lrTh);
        float yMidT = 0.5 * (uThighBounds.y + uThighBounds.z);
        float yHalfT = max(0.05 * hScale, 0.5 * (uThighBounds.y - uThighBounds.z));
        float wYT = max(0.0, 1.0 - abs(transformed.y - yMidT) / yHalfT);
        float rMaxTh = 0.132 * hScale * max(0.85, clamp(uThighSize, 0.80, 1.85));
        float distTh = length(vec2(transformed.x - sideSignTh * uThighBounds.x, transformed.z - uThighBounds.w));
        float radTh = 1.0 - smoothstep(0.025 * hScale, rMaxTh, distTh);
        float wT = wYT * wYT * radTh * uUseVertexThigh;
        transformed += tOff * wT;
      }
      if (uUseVertexBelly > 0.001 && dot(uBellyOffset, uBellyOffset) > 1e-9) {
        float bY = uWaistY - 0.025 * hScale;
        float wBY = 1.0 - smoothstep(0.02 * hScale, 0.155 * hScale, abs(transformed.y - bY));
        float wBZ = smoothstep(-0.025 * hScale, 0.055 * hScale, transformed.z);
        float wBX = smoothstep(0.165 * hScale, 0.045 * hScale, abs(transformed.x));
        transformed += uBellyOffset * (wBY * wBZ * wBX * uUseVertexBelly);
      }
      if (dot(uBreathLift, uBreathLift) > 1e-9 && transformed.y > uWaistY - 0.04 * hScale && transformed.y < uChestMaxY + 0.06 * hScale) {
        float rBY = smoothstep(uWaistY - 0.04 * hScale, uBoobCenter.y - 0.03 * hScale, transformed.y)
                  * (1.0 - smoothstep(uChestMaxY - 0.02 * hScale, uChestMaxY + 0.06 * hScale, transformed.y));
        float rBX = smoothstep(0.195 * hScale, 0.04 * hScale, abs(transformed.x));
        float rBZ = smoothstep(-0.11 * hScale, 0.06 * hScale, transformed.z);
        transformed += uBreathLift * (rBY * rBX * rBZ);
      }
      if (dot(uFaceOffset, uFaceOffset) > 1e-9 && transformed.y > uChestMaxY + 0.12 * hScale && transformed.y < uChestMaxY + 0.28 * hScale) {
        float wF = smoothstep(0.025 * hScale, 0.08 * hScale, abs(transformed.x))
                 * (1.0 - smoothstep(0.085 * hScale, 0.145 * hScale, abs(transformed.x)))
                 * smoothstep(0.005 * hScale, 0.05 * hScale, transformed.z);
        transformed += uFaceOffset * (wF * 0.36);
      }
      `
      : '';

    if (inTorso || scopeMask) {
      shader.vertexShader = shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
      #include <begin_vertex>
      ${activeShaderId === 'wet_clearcoat' ? 'vWetRestPos = position;\n      vWetLocalNorm = normal;' : ''}
      float hScale = max(0.25, uModelHeight * 0.60241);
      float mmdClipHiddenInner = 0.0;
      ${sculptVertexCode}
      ${jiggleVertexCode}
      ${maskWriteCode}
      `
      );
    } else if (activeShaderId === 'wet_clearcoat') {
      shader.vertexShader = shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
      #include <begin_vertex>
      vWetRestPos = position;
      vWetLocalNorm = normal;
      `
      );
    }

    shader.vertexShader = shader.vertexShader.replace(
      '#include <project_vertex>',
      scopeMask
        ? `
      #ifdef USE_UV
        vMmdUv = uv;
      #else
        vMmdUv = vec2(0.5);
      #endif
      vObjPos = position * (1.66 / max(0.5, uModelHeight));
      vObjNormal = normal * inversesqrt(max(1e-8, dot(normal, normal)));
      vNormHeight = clamp(transformed.y / max(0.4, uModelHeight), 0.0, 1.25);
      vWorldY = (modelMatrix * vec4(transformed, 1.0)).y;
      #include <project_vertex>
      if (uMaskOutputMode < 0.5) {
        ${emitSculpt ? 'if (mmdClipHiddenInner > 0.5) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); }' : ''}
        vec3 upRow = vec3(modelMatrix[0][1], modelMatrix[1][1], modelMatrix[2][1]);
        vHemiMix = clamp(dot(upRow, objectNormal) * inversesqrt(max(1e-8, dot(upRow, upRow))) * 0.5 + 0.5, 0.0, 1.0);
      } else {
        vHemiMix = 0.5;
      }
      `
        : `
      #ifdef USE_UV
        vMmdUv = uv;
      #else
        vMmdUv = vec2(0.5);
      #endif
      vObjPos = position * (1.66 / max(0.5, uModelHeight));
      vObjNormal = normal * inversesqrt(max(1e-8, dot(normal, normal)));
      vNormHeight = clamp(transformed.y / max(0.4, uModelHeight), 0.0, 1.25);
      vWorldY = (modelMatrix * vec4(transformed, 1.0)).y;
      #include <project_vertex>
      ${emitSculpt ? 'if (mmdClipHiddenInner > 0.5) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); }' : ''}
      vec3 upRow = vec3(modelMatrix[0][1], modelMatrix[1][1], modelMatrix[2][1]);
      vHemiMix = clamp(dot(upRow, objectNormal) * inversesqrt(max(1e-8, dot(upRow, upRow))) * 0.5 + 0.5, 0.0, 1.0);
      `
    );

    if (activeShaderId === 'wet_clearcoat') {
      shader.fragmentShader = `
        uniform float uMaskOutputMode;
        uniform float uMatLiveScreen;
        uniform vec4 uMatScreenUvTransform;
        ${scopeMask ? 'uniform vec2 uMaskBodyParts;\n        varying vec4 vBodyZoneMask;' : ''}
        ${WET_COAT_FRAGMENT_PARS}
      ` + shader.fragmentShader;

      const wetLiveScreenPrefix = `
#include <opaque_fragment>
if (uMaskOutputMode > 0.5) {
  if (diffuseColor.a < 0.08) discard;
  ${scopeMask ? `float pBloom = 0.0;
  float bCode = uMaskBodyParts.x;
  if (bCode > 0.5 && bCode < 1.5) pBloom = vBodyZoneMask.x;
  else if (bCode >= 1.5 && bCode < 2.5) pBloom = vBodyZoneMask.y;
  else if (bCode >= 2.5 && bCode < 3.5) pBloom = vBodyZoneMask.z;
  else if (bCode >= 3.5) pBloom = vBodyZoneMask.w;
  else pBloom = max(max(vBodyZoneMask.x, vBodyZoneMask.y), vBodyZoneMask.z);
  float pBlur = 0.0;
  float mCode = uMaskBodyParts.y;
  if (mCode > 0.5 && mCode < 1.5) pBlur = vBodyZoneMask.x;
  else if (mCode >= 1.5 && mCode < 2.5) pBlur = vBodyZoneMask.y;
  else if (mCode >= 2.5 && mCode < 3.5) pBlur = vBodyZoneMask.z;
  else if (mCode >= 3.5) pBlur = vBodyZoneMask.w;
  else pBlur = max(max(vBodyZoneMask.x, vBodyZoneMask.y), vBodyZoneMask.z);
  gl_FragColor = vec4(1.0, clamp(pBloom, 0.0, 1.0), clamp(pBlur, 0.0, 1.0), 1.0);` : 'gl_FragColor = vec4(1.0, 0.0, 0.0, 1.0);'}
  return;
}
if (uMatLiveScreen > 0.5) {
  #ifdef USE_MAP
    mediump vec2 scrUvW = clamp(vMapUv * uMatScreenUvTransform.xy + uMatScreenUvTransform.zw, vec2(0.001), vec2(0.999));
    mediump vec3 scrSrgb = max(texture2D(map, scrUvW).rgb, vec3(0.0));
  #else
    mediump vec3 scrSrgb = max(diffuseColor.rgb, vec3(0.0));
  #endif
  gl_FragColor = vec4(scrSrgb * scrSrgb * (0.8 * scrSrgb + 0.2), clamp(opacity, 0.0, 1.0));
} else`;

      const wetMaskReplace = WET_COAT_FRAGMENT_POST.replace(
        /^[\s\S]*?if \(uMaskOutputMode > 0\.5\) \{[\s\S]*?\}\s*/m,
        wetLiveScreenPrefix
      );

      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        wetMaskReplace
      );
      return;
    }

    shader.fragmentShader = `
      uniform float uShaderMode;
      uniform float uFastGpuMode;
      uniform float uMirrorFastPass;
      uniform float uTime;
      uniform float uSaturation;
      uniform float uContrast;
      uniform float uRimIntensity;
      uniform float uGlossiness;
      uniform float uSpecularIntensity;
      uniform float uAoStrength;
      uniform float uExposure;
      uniform float uSssStrength;
      uniform vec4 uAnimeParamsA;
      uniform vec4 uAnimeParamsB;
      uniform vec4 uAnimeParamsC;
      uniform vec3 uAnimeOutlineTint;
      uniform vec4 uUniSkinA;
      uniform vec4 uUniSkinB;
      uniform vec3 uUniSkinTone;
      uniform vec4 uUniHairA;
      uniform vec4 uUniHairB;
      uniform vec4 uUniFabricA;
      uniform vec4 uUniFabricB;
      uniform vec4 uUniToonA;
      uniform vec3 uUniToonShadow;
      uniform vec4 uUniMatCap;
      uniform vec4 uUniMetal;
      uniform vec3 uKeyLightColor;
      uniform vec3 uLightDirView;
      uniform float uClothShell;
      uniform float uHideInnerBody;
      uniform float uMaskOutputMode;
      uniform vec2 uMaskBodyParts;

      uniform vec3 uFillLightDirView;
      uniform vec3 uFillLightColor;
      uniform vec3 uRimLightColor;
      uniform float uRimLightWidth;
      uniform vec3 uPointLightPosView;
      uniform vec3 uPointLightColor;
      uniform float uPointLightRadius;
      uniform vec3 uSpotLightPosView;
      uniform vec3 uSpotLightDirView;
      uniform vec3 uSpotLightColor;
      uniform vec4 uSpotLightParams;
      uniform float uHdrEnvIntensity;
      uniform float uAdvAoStrength;
      uniform float uContactShadowStrength;
      uniform float uSpecAntialias;

      uniform sampler2D uMicroDetailTex;
      uniform vec4 uSkinParamsA;
      uniform vec4 uSkinParamsB;
      uniform vec4 uSkinParamsC;
      uniform vec4 uSkinParamsD;
      uniform vec3 uSkinSssTint;
      uniform vec4 uWetParamsA;
      uniform vec4 uWetParamsB;
      uniform vec4 uWetParamsC;
      uniform vec4 uWetParamsD;
      uniform vec3 uWetTintColor;
      uniform vec4 uHairParamsA;
      uniform vec4 uHairParamsB;
      uniform vec4 uHairParamsC;
      uniform float uHairStrandFreq;
      uniform vec4 uToonParamsA;
      uniform vec4 uToonParamsB;
      uniform vec4 uToonParamsC;
      uniform vec3 uToonShadowTint;

      uniform float uMatRole;
      uniform vec4 uMatOverrideA;
      uniform vec4 uMatOverrideB;
      uniform vec4 uMatOverrideC;
      uniform sampler2D uMatSphereMap;
      uniform float uMatSphereMode;
      uniform vec4 uMatDiffuseTint;
      uniform float uMatLiveScreen;
      uniform vec4 uMatScreenUvTransform;

      varying float vHemiMix;
      varying vec2 vMmdUv;
      varying float vNormHeight;
      varying float vWorldY;
      varying vec3 vObjPos;
      varying vec3 vObjNormal;
      ${scopeMask ? 'varying vec4 vBodyZoneMask;' : ''}

      #ifdef GL_FRAGMENT_PRECISION_HIGH
      highp float mmdGGX(highp float NdotH, highp float rough) {
        highp float a = max(rough * rough, 0.0004);
        highp float a2 = max(a * a, 1.0e-6);
        highp float d = NdotH * NdotH * (a2 - 1.0) + 1.0;
        return a2 / max(0.00001, 3.14159265 * d * d);
      }

      highp float mmdVisSmith(highp float NdotL, highp float NdotV, highp float rough) {
        highp float a = max(rough * rough, 0.0004);
        highp float ggxV = NdotL * (NdotV * (1.0 - a) + a);
        highp float ggxL = NdotV * (NdotL * (1.0 - a) + a);
        return 0.5 / max(0.0001, ggxV + ggxL);
      }
      #else
      float mmdGGX(float NdotH, float rough) {
        float a = max(rough * rough, 0.0016);
        float a2 = max(a * a, 0.00001);
        float d = NdotH * NdotH * (a2 - 1.0) + 1.0;
        return a2 / max(0.0001, 3.14159265 * d * d);
      }

      float mmdVisSmith(float NdotL, float NdotV, float rough) {
        float a = max(rough * rough, 0.0016);
        float ggxV = NdotL * (NdotV * (1.0 - a) + a);
        float ggxL = NdotV * (NdotL * (1.0 - a) + a);
        return 0.5 / max(0.0002, ggxV + ggxL);
      }
      #endif

      // mmdFresnel() permanently removed — eliminates semi-transparent white rim halos on body/tail/cloth/hair.

      mediump vec3 mmdACES(mediump vec3 x) {
        mediump vec3 c = max(x, vec3(0.0));
        return clamp((c * (2.51 * c + 0.03)) / (c * (2.43 * c + 0.59) + 0.14), 0.0, 1.0);
      }

      mediump float mmdCavityAO(mediump vec3 N, mediump float NdotV, mediump float aoStrength) {
        mediump float grazingOcc = NdotV / (NdotV + 0.16);
        mediump float crease = (1.0 - abs(N.y)) * (1.0 - NdotV);
        mediump float ao = mix(1.0, 0.74 + 0.26 * grazingOcc, clamp(aoStrength, 0.0, 1.5));
        return clamp(ao * (1.0 - crease * 0.22 * aoStrength), 0.48, 1.0);
      }

      mediump vec3 mmdStudioEnv(mediump vec3 refl, mediump float rough) {
        // Blender LookDev Studio HDRI: high-contrast negative-fill studio + crisp overhead & side softbox light cards
        mediump float rSoft = clamp(rough * 0.65, 0.02, 0.60);
        mediump float horizon = smoothstep(-0.18 - rSoft, 0.24 + rSoft, refl.y);
        mediump vec3 studioFloor = vec3(0.045, 0.052, 0.075);
        mediump vec3 studioCeiling = vec3(0.22, 0.27, 0.38);
        mediump vec3 env = mix(studioFloor, studioCeiling, horizon);

        // Overhead Main Softbox Card (neutral daylight so whites stay crisp and skin stays true)
        mediump float keyCard = smoothstep(0.60 - rSoft * 0.65, 0.90, refl.y) * smoothstep(0.75, 0.14 + rSoft * 0.4, abs(refl.x));
        env += vec3(1.55, 1.56, 1.60) * keyCard * (1.0 - rough * 0.52);

        // Balanced Side Studio Strip Cards (left cool neutral, right soft neutral)
        mediump float yBand = smoothstep(-0.22 - rSoft * 0.5, 0.30, refl.y) * smoothstep(0.88, 0.45, refl.y);
        mediump float leftStrip = smoothstep(-0.42 + rSoft * 0.25, -0.78, refl.x) * yBand;
        mediump float rightStrip = smoothstep(0.42 - rSoft * 0.25, 0.78, refl.x) * yBand;
        env += vec3(0.80, 0.92, 1.08) * leftStrip * (0.95 - rough * 0.50);
        env += vec3(1.06, 1.04, 1.02) * rightStrip * (0.95 - rough * 0.50);

        // Studio Horizon Rim Accent Band
        mediump float horizonGlint = exp2(-(refl.y * refl.y) * mix(22.0, 3.0, rough));
        env += vec3(0.36, 0.40, 0.46) * horizonGlint * (1.0 - rough * 0.45);
        return env;
      }
    ` + shader.fragmentShader;

    // Bypass Three.js multi-light PBR, CubeUV IBL, PCF shadow sampling, and unused standard map chunks (massive Mali-G57 speedup!)
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <roughnessmap_fragment>', '')
      .replace('#include <metalnessmap_fragment>', '')
      .replace('#include <envmap_fragment>', '')
      .replace('#include <iridescence_fragment>', '')
      .replace('#include <clearcoat_normal_fragment>', '')
      .replace('#include <lights_physical_fragment>', '')
      .replace('#include <lights_fragment_begin>', '')
      .replace('#include <lights_fragment_maps>', '')
      .replace('#include <lights_fragment_end>', '')
      .replace('#include <aomap_fragment>', '')
      .replace('#include <transmission_fragment>', '')
      .replace('#include <dithering_fragment>', '');

    const maskFragBlock = scopeMask
      ? `
      if (uMaskOutputMode > 0.5) {
        if (diffuseColor.a < 0.08) discard;
        float pBloom = 0.0;
        float bCode = uMaskBodyParts.x;
        if (bCode > 0.5 && bCode < 1.5) pBloom = vBodyZoneMask.x;
        else if (bCode >= 1.5 && bCode < 2.5) pBloom = vBodyZoneMask.y;
        else if (bCode >= 2.5 && bCode < 3.5) pBloom = vBodyZoneMask.z;
        else if (bCode >= 3.5) pBloom = vBodyZoneMask.w;
        else pBloom = max(max(vBodyZoneMask.x, vBodyZoneMask.y), vBodyZoneMask.z);

        float pBlur = 0.0;
        float mCode = uMaskBodyParts.y;
        if (mCode > 0.5 && mCode < 1.5) pBlur = vBodyZoneMask.x;
        else if (mCode >= 1.5 && mCode < 2.5) pBlur = vBodyZoneMask.y;
        else if (mCode >= 2.5 && mCode < 3.5) pBlur = vBodyZoneMask.z;
        else if (mCode >= 3.5) pBlur = vBodyZoneMask.w;
        else pBlur = max(max(vBodyZoneMask.x, vBodyZoneMask.y), vBodyZoneMask.z);

        gl_FragColor = vec4(1.0, clamp(pBloom, 0.0, 1.0), clamp(pBlur, 0.0, 1.0), 1.0);
        return;
      }
      `
      : '';

    const kernelCode = buildFragmentKernel(activeShaderId);
    const layersCode = buildAdvancedLayersCode(
      activeShaderId,
      advComplexity,
      advSkinOn,
      advWetOn,
      advHairOn,
      advToonOn,
      advPointOn,
      advSpotOn,
      advHdrOn,
      advRimOn
    );
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <opaque_fragment>',
      `
      #include <opaque_fragment>
      ${maskFragBlock}
      if (uMatLiveScreen > 0.5) {
        #ifdef USE_MAP
          mediump vec2 scrUvC = clamp(vMapUv * uMatScreenUvTransform.xy + uMatScreenUvTransform.zw, vec2(0.001), vec2(0.999));
          mediump vec3 scrSrgb = max(texture2D(map, scrUvC).rgb, vec3(0.0));
        #else
          mediump vec3 scrSrgb = max(diffuseColor.rgb, vec3(0.0));
        #endif
        gl_FragColor.rgb = scrSrgb * scrSrgb * (0.8 * scrSrgb + 0.2);
        gl_FragColor.a = ${transparent ? 'clamp(opacity, 0.0, 1.0)' : '1.0'};
      } else if (uMirrorFastPass > 0.5) {
        mediump float nSqM = dot(normal, normal);
        mediump vec3 Nm = nSqM > 1e-6 ? normal * inversesqrt(nSqM) : vec3(0.0, 0.0, 1.0);
        mediump float halfLamM = clamp(dot(Nm, uLightDirView) * 0.5 + 0.5, 0.0, 1.0);
        gl_FragColor.rgb = diffuseColor.rgb * mix(vec3(0.28, 0.30, 0.35), uKeyLightColor, halfLamM) * uExposure;
        ${transparent ? '' : 'gl_FragColor.a = 1.0;'}
      } else {
      mediump float nSq = dot(normal, normal);
      mediump vec3 N = nSq > 1e-6 ? normal * inversesqrt(nSq) : vec3(0.0, 0.0, 1.0);
      mediump float vSq = dot(vViewPosition, vViewPosition);
      mediump vec3 V = vSq > 1e-6 ? vViewPosition * inversesqrt(vSq) : vec3(0.0, 0.0, 1.0);
      mediump vec3 L = uLightDirView;
      mediump vec3 Lback = normalize(vec3(-L.x * 0.85, max(0.32, L.y * 0.65), -L.z));
      mediump vec3 rawH = L + V;
      mediump float hSq = dot(rawH, rawH);
      mediump vec3 H = hSq > 1e-6 ? rawH * inversesqrt(hSq) : V;

      mediump vec3 rawHback = Lback + V;
      mediump float hbSq = dot(rawHback, rawHback);
      mediump vec3 Hback = hbSq > 1e-6 ? rawHback * inversesqrt(hbSq) : V;

      mediump float NdotV = clamp(dot(N, V), 0.001, 1.0);
      mediump float NdotL = dot(N, L);
      mediump float NdotH = max(dot(N, H), 0.0);
      mediump float backNdotL = max(dot(N, Lback), 0.0);
      mediump float backNdotH = max(dot(N, Hback), 0.0);

      mediump vec3 albedo = diffuseColor.rgb;
      mediump vec3 sphereAdditive = vec3(0.0);
      if (uMatSphereMode > 0.5) {
        mediump vec2 spUv = clamp(vec2(N.x * 0.5 + 0.5, 0.5 - N.y * 0.5), 0.002, 0.998);
        mediump vec3 spCol = texture2D(uMatSphereMap, spUv).rgb;
        if (uMatSphereMode < 1.5) {
          albedo *= mix(vec3(1.0), spCol, 0.72);
        } else {
          // Strongly attenuate PMX .spa additive sphere map at grazing angles to prevent white root/rim streaks on tail & fur
          sphereAdditive = spCol * (0.07 * smoothstep(0.26, 0.65, NdotV));
        }
      }

      mediump float rough = clamp(0.68 - uGlossiness * 0.58, 0.06, 0.88);
      if (uMatOverrideA.x > 0.5 && uMatOverrideA.y >= 0.0) {
        rough = clamp(uMatOverrideA.y, 0.04, 0.98);
      }
      ${kernelCode}
      col += sphereAdditive;
      ${layersCode}

      // Apply linear exposure once (including extraLights/hdrEnv/wetCoat), then gentle linear saturation & contrast
      col *= uExposure;
      mediump float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
      col = max(vec3(0.0), mix(vec3(luma), col, uSaturation));
      col = max(col * 0.12, (col - 0.18) * uContrast + 0.18);
      gl_FragColor.rgb = col;
      ${transparent ? '' : 'gl_FragColor.a = 1.0;'}
      }
      `
    );
  };

  return mat;
}

export function createOutlineShaderMaterial(
  uniforms: MMDShaderUniforms,
  inTorsoZone: boolean,
  hasMorphTargets: boolean,
  isCloth: boolean,
  edgeSize: number,
  edgeColor?: THREE.Color,
  roleIdx = 0
): THREE.MeshBasicMaterial {
  const mat = new THREE.MeshBasicMaterial({
    color: edgeColor ? edgeColor.clone() : new THREE.Color('#1f1624'),
    side: THREE.BackSide,
    depthWrite: false,
    depthTest: true,
    transparent: true,
    toneMapped: false,
    blending: THREE.CustomBlending,
    blendEquation: THREE.AddEquation,
    blendSrc: THREE.SrcAlphaFactor,
    blendDst: THREE.OneMinusSrcAlphaFactor,
    blendSrcAlpha: THREE.OneFactor,
    blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
  });

  mat.userData.isOutlineMaterial = true;
  mat.userData.inTorsoZone = inTorsoZone;
  mat.userData.hasMorphTargets = hasMorphTargets;
  mat.userData.isCloth = isCloth;
  mat.userData.sculptActive = false;
  mat.userData.edgeScale = new THREE.Vector4(Math.max(0.15, edgeSize), 1.0, roleIdx, 0);

  mat.customProgramCacheKey = () => {
    const m = mat.userData.hasMorphTargets !== false ? 1 : 0;
    const t = mat.userData.inTorsoZone !== false ? 1 : 0;
    const s = t && mat.userData.sculptActive === true ? 1 : 0;
    return `mmd-outline-smooth-v5-m${m}-t${t}-s${s}`;
  };

  mat.onBeforeCompile = (shader) => {
    const hasMorph = mat.userData.hasMorphTargets !== false;
    const inTorso = mat.userData.inTorsoZone !== false;
    const sculpt = mat.userData.sculptActive === true;
    const emitSculpt = inTorso && sculpt;

    shader.uniforms.uClothShell = { value: mat.userData.isCloth ? 1.0 : 0.0 };
    shader.uniforms.uEdgeScale = { value: mat.userData.edgeScale as THREE.Vector4 };
    Object.assign(shader.uniforms, uniforms);

    shader.vertexShader = `
      uniform float uClothShell;
      uniform vec4 uEdgeScale;
      uniform float uOutfitClearance;
      uniform float uHideInnerBody;
      uniform float uClothesCoverActive;
      uniform float uHasActiveMorphs;
      uniform float uModelHeight;
      uniform vec3 uBoobCenter;
      uniform float uChestMaxY;
      uniform float uBoobSize;
      uniform vec4 uBoobSculpt;
      uniform float uWaistY;
      uniform vec4 uWaistHipScale;
      uniform vec3 uAssCenter;
      uniform float uAssSize;
      uniform vec4 uThighBounds;
      uniform float uThighSize;
      uniform vec3 uChestOffsetL;
      uniform vec3 uChestOffsetR;
      uniform vec3 uChestWaveL;
      uniform vec3 uChestWaveR;
      uniform vec3 uHipOffsetL;
      uniform vec3 uHipOffsetR;
      uniform vec3 uHipWaveL;
      uniform vec3 uHipWaveR;
      uniform vec3 uBellyOffset;
      uniform vec3 uBreathLift;
      uniform float uUseVertexChest;
      uniform float uUseVertexHip;
      uniform float uUseVertexBelly;
      uniform vec4 uZZZSquashVolume;
      uniform vec4 uOutlineParams;
      uniform vec4 uOutlineAdvA;
      uniform vec4 uOutlineAdvB;
      uniform vec4 uOutlineViewport;
      varying float vOutlineFade;
      varying float vOutlineCov;
      varying float vEdgeGrazing;
    ` + shader.vertexShader;

    if (hasMorph) {
      shader.vertexShader = shader.vertexShader
        .replace('#include <morphnormal_vertex>', `if (uHasActiveMorphs > 0.5) {\n#include <morphnormal_vertex>\n}`)
        .replace('#include <morphtarget_vertex>', `if (uHasActiveMorphs > 0.5) {\n#include <morphtarget_vertex>\n}`);
    } else {
      shader.vertexShader = shader.vertexShader
        .replace('#include <morphnormal_vertex>', '')
        .replace('#include <morphtarget_vertex>', '');
    }

    const sculptOut = emitSculpt
      ? `
      float cutoffSpan = clamp(uBoobSculpt.w, 0.45, 1.15);
      float ceilingY = min(uBoobCenter.y + 0.068 * hScale * cutoffSpan, uChestMaxY);
      if ((abs(uBoobSize - 1.0) > 0.005 || abs(uBoobSculpt.x - 1.0) > 0.003 || abs(uBoobSculpt.z) > 0.003) && transformed.y > uBoobCenter.y - 0.185 * hScale && transformed.y < ceilingY) {
        float sideSignB = transformed.x >= 0.0 ? 1.0 : -1.0;
        float spacingShift = (uBoobSculpt.y - 1.0) * 0.025 * hScale;
        vec3 bCenter = vec3(sideSignB * max(0.015 * hScale, uBoobCenter.x + spacingShift), uBoobCenter.y, uBoobCenter.z);
        vec3 toVertB = transformed - bCenter;
        float radialB = 1.0 - smoothstep(0.012 * hScale, 0.138 * hScale, length(toVertB));
        float frontMaskB = smoothstep(-0.025 * hScale, 0.032 * hScale, toVertB.z);
        float vertMaskB = smoothstep(uBoobCenter.y - 0.18 * hScale, uBoobCenter.y - 0.075 * hScale, transformed.y)
                        * (1.0 - smoothstep(ceilingY - 0.042 * hScale, ceilingY, transformed.y));
        float weightB = radialB * frontMaskB * vertMaskB;
        float deltaB = uBoobSize - 1.0;
        float projBias = (uBoobSculpt.x - 1.0) * 0.055;
        vec3 sculptedDir = vec3(toVertB.x * 0.72, min(toVertB.y * 0.14, 0.0015 * hScale) - max(0.0, deltaB) * 0.014 * hScale, max(0.0, toVertB.z) + 0.036 * hScale);
        vec3 pushDirB = length(sculptedDir) > 1e-5 ? normalize(sculptedDir) : vec3(0.0, 0.0, 1.0);
        transformed += pushDirB * ((deltaB * ((uClothShell > 0.5 && deltaB > 0.0) ? 0.138 : 0.115) + projBias) * hScale * weightB);
        transformed.y -= uBoobSculpt.z * hScale * weightB;
      }
      if (abs(uAssSize - 1.0) > 0.005 && transformed.y > uAssCenter.y - 0.175 * hScale && transformed.y < uAssCenter.y + 0.145 * hScale) {
        float sideSignA = transformed.x >= 0.0 ? 1.0 : -1.0;
        vec3 toVertA = transformed - vec3(sideSignA * uAssCenter.x, uAssCenter.y, uAssCenter.z);
        float weightA = (1.0 - smoothstep(0.015 * hScale, 0.155 * hScale, length(toVertA))) * smoothstep(0.025 * hScale, -0.022 * hScale, toVertA.z);
        vec3 rawPushA = vec3(toVertA.x * 0.85, toVertA.y * 0.45, toVertA.z - 0.032 * hScale);
        vec3 pushDirA = length(rawPushA) > 1e-5 ? normalize(rawPushA) : vec3(0.0, 0.0, -1.0);
        transformed += pushDirA * ((uAssSize - 1.0) * 0.118 * hScale * weightA);
      }
      `
      : '';

    shader.vertexShader = shader.vertexShader.replace(
      '#include <begin_vertex>',
      `
      #include <begin_vertex>
      float hScale = max(0.25, uModelHeight * 0.60241);
      ${sculptOut}
      ${inTorso ? `
      if (uUseVertexChest > 0.001 && (dot(uChestOffsetL, uChestOffsetL) + dot(uChestOffsetR, uChestOffsetR) + dot(uChestWaveL, uChestWaveL) + dot(uChestWaveR, uChestWaveR)) > 1e-9 && transformed.y > uBoobCenter.y - 0.215 * hScale && transformed.y < uChestMaxY + 0.055 * hScale) {
        float lrC = smoothstep(-0.048 * hScale, 0.048 * hScale, transformed.x);
        vec3 cOffRaw = mix(uChestOffsetR, uChestOffsetL, lrC);
        vec3 cOff = cOffRaw / (1.0 + length(cOffRaw) / max(0.09 * hScale, 0.21 * hScale));
        vec3 cWave = mix(uChestWaveR, uChestWaveL, lrC);
        vec3 dC = transformed - vec3(mix(-uBoobCenter.x, uBoobCenter.x, lrC), uBoobCenter.y, uBoobCenter.z);
        float sizeScaleC = clamp(uBoobSize, 0.85, 1.85);
        float rMaxC = 0.222 * hScale * (0.78 + 0.22 * sizeScaleC);
        vec3 dCEll = vec3(dC.x * 0.86, dC.y * 0.92, dC.z * 0.82);
        float uC = 1.0 - smoothstep(0.036 * hScale, rMaxC, length(dCEll));
        float rC = uC * uC * (3.0 - 2.0 * uC);
        float vC = smoothstep(uBoobCenter.y - 0.210 * hScale, uBoobCenter.y - 0.062 * hScale, transformed.y)
                 * (1.0 - smoothstep(uChestMaxY - 0.032 * hScale, uChestMaxY + 0.048 * hScale, transformed.y));
        float leverY = clamp((uChestMaxY - 0.012 * hScale - transformed.y) / max(0.055 * hScale, 0.20 * hScale), 0.0, 1.32);
        float wC0 = rC * smoothstep(-0.048 * hScale, 0.042 * hScale, dC.z) * vC * uUseVertexChest;
        float wC = wC0 * (0.22 + 1.04 * smoothstep(0.0, 1.32, leverY));
        float crestMask = smoothstep(0.0, 0.085 * hScale, max(0.0, dC.z));
        float bulgeBellC = rC * (1.0 - rC) * 4.0;
        float sqGainC = clamp(uZZZSquashVolume.x, 0.0, 2.2);
        float volGainC = clamp(uZZZSquashVolume.y, 0.0, 2.2);
        float squashY = clamp(-cOff.y / max(0.02 * hScale, 0.068 * hScale), -0.85, 1.05);
        float bulgeAmtC = squashY * 0.18 * volGainC + abs(cOff.z) * 0.28 * sqGainC;
        vec2 radXZC = vec2(dC.x, max(0.0, dC.z));
        float radLenC = length(radXZC);
        vec2 bulgeDirC = radLenC > 1e-4 ? (radXZC / radLenC) : vec2(0.0, 1.0);
        vec3 poissonBulgeC = vec3(
          bulgeDirC.x * bulgeAmtC * bulgeBellC * 0.034 * hScale,
          cOff.y * 0.14 * (0.48 - leverY),
          bulgeDirC.y * bulgeAmtC * bulgeBellC * 0.024 * hScale
        );
        transformed += (cOff + poissonBulgeC) * wC + cWave * (wC0 * crestMask * 0.58);
      }
      if (uUseVertexHip > 0.001 && (dot(uHipOffsetL, uHipOffsetL) + dot(uHipOffsetR, uHipOffsetR) + dot(uHipWaveL, uHipWaveL) + dot(uHipWaveR, uHipWaveR)) > 1e-9 && transformed.y > uAssCenter.y - 0.220 * hScale && transformed.y < uAssCenter.y + 0.165 * hScale) {
        float lrH = smoothstep(-0.052 * hScale, 0.052 * hScale, transformed.x);
        vec3 hOffRaw = mix(uHipOffsetR, uHipOffsetL, lrH);
        vec3 hOff = hOffRaw / (1.0 + length(hOffRaw) / max(0.09 * hScale, 0.21 * hScale));
        vec3 hWave = mix(uHipWaveR, uHipWaveL, lrH);
        vec3 dH = transformed - vec3(mix(-uAssCenter.x, uAssCenter.x, lrH), uAssCenter.y, uAssCenter.z);
        float sizeScaleH = clamp(uAssSize, 0.85, 1.85);
        float rMaxH = 0.236 * hScale * (0.78 + 0.22 * sizeScaleH);
        vec3 dHEll = vec3(dH.x * 0.84, dH.y * 0.90, dH.z * 0.86);
        float uH = 1.0 - smoothstep(0.044 * hScale, rMaxH, length(dHEll));
        float rH = uH * uH * (3.0 - 2.0 * uH);
        float vH = smoothstep(uAssCenter.y - 0.210 * hScale, uAssCenter.y - 0.068 * hScale, transformed.y)
                 * (1.0 - smoothstep(uAssCenter.y + 0.032 * hScale, uAssCenter.y + 0.155 * hScale, transformed.y));
        float leverYH = clamp((uAssCenter.y + 0.135 * hScale - transformed.y) / max(0.055 * hScale, 0.22 * hScale), 0.0, 1.32);
        float wH0 = rH * smoothstep(0.048 * hScale, -0.045 * hScale, dH.z) * vH * uUseVertexHip;
        float wH = wH0 * (0.24 + 1.02 * smoothstep(0.0, 1.32, leverYH));
        float crestH = smoothstep(0.0, 0.085 * hScale, max(0.0, -dH.z));
        float bulgeBellH = rH * (1.0 - rH) * 4.0;
        float sqGainH = clamp(uZZZSquashVolume.x, 0.0, 2.2);
        float volGainH = clamp(uZZZSquashVolume.y, 0.0, 2.2);
        float squashYH = clamp(-hOff.y / max(0.02 * hScale, 0.068 * hScale), -0.85, 1.05);
        float bulgeAmtH = squashYH * 0.18 * volGainH + abs(hOff.z) * 0.26 * sqGainH;
        vec2 radXZH = vec2(dH.x, min(0.0, dH.z));
        float radLenH = length(radXZH);
        vec2 bulgeDirH = radLenH > 1e-4 ? (radXZH / radLenH) : vec2(0.0, -1.0);
        vec3 poissonBulgeH = vec3(
          bulgeDirH.x * bulgeAmtH * bulgeBellH * 0.034 * hScale,
          -hOff.y * 0.12 * (0.45 - leverYH),
          bulgeDirH.y * bulgeAmtH * bulgeBellH * 0.024 * hScale
        );
        transformed += (hOff + poissonBulgeH) * wH + hWave * (wH0 * crestH * 0.58);
      }
      if (uUseVertexBelly > 0.001 && dot(uBellyOffset, uBellyOffset) > 1e-9) {
        float bY = uWaistY - 0.025 * hScale;
        float wBY = 1.0 - smoothstep(0.02 * hScale, 0.155 * hScale, abs(transformed.y - bY));
        float wBZ = smoothstep(-0.025 * hScale, 0.055 * hScale, transformed.z);
        float wBX = smoothstep(0.165 * hScale, 0.045 * hScale, abs(transformed.x));
        transformed += uBellyOffset * (wBY * wBZ * wBX * uUseVertexBelly);
      }
      if (dot(uBreathLift, uBreathLift) > 1e-9 && transformed.y > uWaistY - 0.04 * hScale && transformed.y < uChestMaxY + 0.06 * hScale) {
        float rBY = smoothstep(uWaistY - 0.04 * hScale, uBoobCenter.y - 0.03 * hScale, transformed.y)
                  * (1.0 - smoothstep(uChestMaxY - 0.02 * hScale, uChestMaxY + 0.06 * hScale, transformed.y));
        float rBX = smoothstep(0.195 * hScale, 0.04 * hScale, abs(transformed.x));
        float rBZ = smoothstep(-0.11 * hScale, 0.06 * hScale, transformed.z);
        transformed += uBreathLift * (rBY * rBX * rBZ);
      }` : ''}
      `
    );

    shader.vertexShader = shader.vertexShader.replace(
      '#include <project_vertex>',
      `
      #include <project_vertex>
      #if defined( USE_ENVMAP ) || defined( USE_SKINNING )
        vec3 vOutNorm = transformedNormal;
      #else
        vec3 vOutNorm = normalMatrix * normal;
      #endif
      float vOutNSq = dot(vOutNorm, vOutNorm);
      vec3 unitViewN = vOutNSq > 1e-8 ? vOutNorm * inversesqrt(vOutNSq) : vec3(0.0, 0.0, 1.0);
      float camDist = max(0.35, -mvPosition.z);
      float outFade = 1.0 - smoothstep(max(2.5, uOutlineParams.y * 0.62), max(4.0, uOutlineParams.y), camDist);
      vOutlineFade = outFade;
      vEdgeGrazing = clamp(abs(unitViewN.z), 0.0, 1.0);

      float roleWeight = 1.0;
      if (uEdgeScale.z > 1.5 && uEdgeScale.z < 2.5) {
        roleWeight = uOutlineAdvB.z;
      } else if (uEdgeScale.z > 0.5 && uEdgeScale.z < 1.5) {
        roleWeight = mix(1.0, uOutlineAdvB.z, 0.52);
      } else if (uEdgeScale.z > 2.5 && uEdgeScale.z < 3.5) {
        roleWeight = uOutlineAdvB.w;
      }

      float matGate = clamp(uEdgeScale.y, 0.0, 1.5);
      float vpW = max(64.0, uOutlineViewport.x);
      float vpH = max(64.0, uOutlineViewport.y);
      float dprScale = max(0.85, uOutlineViewport.z);
      float worldThick = uOutlineParams.x * uEdgeScale.x * matGate * roleWeight * 0.0022 * hScale;
      float perspPx = worldThick * (0.5 * vpH * abs(projectionMatrix[1][1])) / camDist;
      float constPx = uOutlineParams.x * uEdgeScale.x * matGate * roleWeight * 1.32 * dprScale;
      float minPx = uOutlineAdvA.x * dprScale * min(1.0, matGate) * roleWeight;
      float maxPx = max(minPx, uOutlineAdvA.y * dprScale * max(0.45, roleWeight));
      float targetPx = clamp(mix(constPx, perspPx, clamp(uOutlineAdvA.z, 0.0, 1.0)), minPx, maxPx) * outFade;

      float activeGate = (uOutlineParams.z > 0.5 && uEdgeScale.y > 0.01 && outFade > 0.02 && targetPx > 0.02) ? 1.0 : 0.0;
      float rasterPx = activeGate > 0.5 ? max(targetPx, 0.92) : 0.0;
      vOutlineCov = activeGate > 0.5 ? clamp(targetPx / 0.92, 0.0, 1.0) : 0.0;

      if (activeGate < 0.5) {
        gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
      } else {
        float xySq = dot(unitViewN.xy, unitViewN.xy);
        vec2 pxDir = xySq > 1e-6 ? unitViewN.xy * inversesqrt(xySq) : vec2(0.0, 1.0);
        vec2 ndcOff = vec2(pxDir.x * (2.0 * rasterPx / vpW), pxDir.y * (2.0 * rasterPx / vpH));
        gl_Position.xy += ndcOff * gl_Position.w;
        gl_Position.z = min(gl_Position.w * 0.9999, gl_Position.z + uOutlineAdvA.w * 0.00022 * gl_Position.w);
      }
      `
    );

    shader.fragmentShader = `
      uniform vec3 uOutlineColor;
      uniform vec4 uOutlineAdvB;
      varying float vOutlineFade;
      varying float vOutlineCov;
      varying float vEdgeGrazing;
    ` + shader.fragmentShader;

    shader.fragmentShader = shader.fragmentShader
      .replace('#include <tonemapping_fragment>', '')
      .replace('#include <fog_fragment>', '')
      .replace(
        '#include <opaque_fragment>',
        `
        float softW = mix(1.0, smoothstep(0.0, 0.34, vEdgeGrazing + 0.06), clamp(uOutlineAdvB.y, 0.0, 1.0) * 0.72);
        float outAlpha = clamp(uOutlineAdvB.x * vOutlineFade * vOutlineCov * softW, 0.0, 1.0);
        gl_FragColor = vec4(uOutlineColor, outAlpha);
        `
      );
  };

  return mat;
}

export function createHDDepthOccluderMaterial(
  uniforms: MMDShaderUniforms,
  inTorsoZone: boolean,
  hasMorphTargets: boolean,
  isCloth: boolean,
  map: THREE.Texture | null,
  alphaTest: number,
  side: THREE.Side
): THREE.MeshBasicMaterial {
  const hasCutout = Boolean(map && alphaTest > 0.001);
  const mat = new THREE.MeshBasicMaterial({
    color: 0x000000,
    map: hasCutout ? map : null,
    alphaTest: hasCutout ? alphaTest : 0.0,
    side,
    colorWrite: false,
    depthWrite: true,
    depthTest: true,
    transparent: false,
    toneMapped: false,
  });

  mat.userData.isHDDepthMaterial = true;
  mat.userData.inTorsoZone = inTorsoZone;
  mat.userData.hasMorphTargets = hasMorphTargets;
  mat.userData.isCloth = isCloth;
  mat.userData.sculptActive = false;
  mat.userData.hasCutout = hasCutout;

  mat.customProgramCacheKey = () => {
    const m = mat.userData.hasMorphTargets !== false ? 1 : 0;
    const t = mat.userData.inTorsoZone !== false ? 1 : 0;
    const s = t && mat.userData.sculptActive === true ? 1 : 0;
    const a = mat.userData.hasCutout === true ? 1 : 0;
    return `mmd-hddepth-v3-m${m}-t${t}-s${s}-a${a}`;
  };

  mat.onBeforeCompile = (shader) => {
    const hasMorph = mat.userData.hasMorphTargets !== false;
    const inTorso = mat.userData.inTorsoZone !== false;
    const sculpt = mat.userData.sculptActive === true;
    const emitSculpt = inTorso && sculpt;

    shader.uniforms.uClothShell = { value: mat.userData.isCloth ? 1.0 : 0.0 };
    Object.assign(shader.uniforms, uniforms);

    shader.vertexShader = `
      uniform float uClothShell;
      uniform float uOutfitClearance;
      uniform float uHideInnerBody;
      uniform float uClothesCoverActive;
      uniform float uHasActiveMorphs;
      uniform float uModelHeight;
      uniform vec3 uBoobCenter;
      uniform float uChestMaxY;
      uniform float uBoobSize;
      uniform vec4 uBoobSculpt;
      uniform float uWaistY;
      uniform vec4 uWaistHipScale;
      uniform vec3 uAssCenter;
      uniform float uAssSize;
      uniform vec4 uThighBounds;
      uniform float uThighSize;
      uniform vec3 uChestOffsetL;
      uniform vec3 uChestOffsetR;
      uniform vec3 uChestWaveL;
      uniform vec3 uChestWaveR;
      uniform vec3 uHipOffsetL;
      uniform vec3 uHipOffsetR;
      uniform vec3 uHipWaveL;
      uniform vec3 uHipWaveR;
      uniform vec3 uBellyOffset;
      uniform vec3 uBreathLift;
      uniform float uUseVertexChest;
      uniform float uUseVertexHip;
      uniform float uUseVertexBelly;
      uniform vec4 uZZZSquashVolume;
    ` + shader.vertexShader;

    if (hasMorph) {
      shader.vertexShader = shader.vertexShader
        .replace('#include <morphnormal_vertex>', `if (uHasActiveMorphs > 0.5) {\n#include <morphnormal_vertex>\n}`)
        .replace('#include <morphtarget_vertex>', `if (uHasActiveMorphs > 0.5) {\n#include <morphtarget_vertex>\n}`);
    } else {
      shader.vertexShader = shader.vertexShader
        .replace('#include <morphnormal_vertex>', '')
        .replace('#include <morphtarget_vertex>', '');
    }

    const sculptOut = emitSculpt
      ? `
      float coverB = 0.0;
      float coverA = 0.0;
      float mmdClipHiddenInner = 0.0;
      float cutoffSpan = clamp(uBoobSculpt.w, 0.45, 1.15);
      float ceilingY = min(uBoobCenter.y + 0.068 * hScale * cutoffSpan, uChestMaxY);
      if ((abs(uBoobSize - 1.0) > 0.005 || abs(uBoobSculpt.x - 1.0) > 0.003 || abs(uBoobSculpt.z) > 0.003) && transformed.y > uBoobCenter.y - 0.185 * hScale && transformed.y < ceilingY) {
        float sideSignB = transformed.x >= 0.0 ? 1.0 : -1.0;
        float spacingShift = (uBoobSculpt.y - 1.0) * 0.025 * hScale;
        vec3 bCenter = vec3(sideSignB * max(0.015 * hScale, uBoobCenter.x + spacingShift), uBoobCenter.y, uBoobCenter.z);
        vec3 toVertB = transformed - bCenter;
        float radialB = 1.0 - smoothstep(0.012 * hScale, 0.138 * hScale, length(toVertB));
        float frontMaskB = smoothstep(-0.025 * hScale, 0.032 * hScale, toVertB.z);
        float vertMaskB = smoothstep(uBoobCenter.y - 0.18 * hScale, uBoobCenter.y - 0.075 * hScale, transformed.y)
                        * (1.0 - smoothstep(ceilingY - 0.042 * hScale, ceilingY, transformed.y));
        float weightB = radialB * frontMaskB * vertMaskB;
        coverB = weightB;
        float deltaB = uBoobSize - 1.0;
        float projBias = (uBoobSculpt.x - 1.0) * 0.055;
        vec3 sculptedDir = vec3(toVertB.x * 0.72, min(toVertB.y * 0.14, 0.0015 * hScale) - max(0.0, deltaB) * 0.014 * hScale, max(0.0, toVertB.z) + 0.036 * hScale);
        vec3 pushDirB = length(sculptedDir) > 1e-5 ? normalize(sculptedDir) : vec3(0.0, 0.0, 1.0);
        transformed += pushDirB * ((deltaB * ((uClothShell > 0.5 && deltaB > 0.0) ? 0.138 : 0.115) + projBias) * hScale * weightB);
        transformed.y -= uBoobSculpt.z * hScale * weightB;
      }
      if (abs(uAssSize - 1.0) > 0.005 && transformed.y > uAssCenter.y - 0.175 * hScale && transformed.y < uAssCenter.y + 0.145 * hScale) {
        float sideSignA = transformed.x >= 0.0 ? 1.0 : -1.0;
        vec3 toVertA = transformed - vec3(sideSignA * uAssCenter.x, uAssCenter.y, uAssCenter.z);
        float weightA = (1.0 - smoothstep(0.015 * hScale, 0.155 * hScale, length(toVertA))) * smoothstep(0.025 * hScale, -0.022 * hScale, toVertA.z);
        coverA = weightA;
        vec3 rawPushA = vec3(toVertA.x * 0.85, toVertA.y * 0.45, toVertA.z - 0.032 * hScale);
        vec3 pushDirA = length(rawPushA) > 1e-5 ? normalize(rawPushA) : vec3(0.0, 0.0, -1.0);
        transformed += pushDirA * ((uAssSize - 1.0) * 0.118 * hScale * weightA);
      }
      if (uClothShell < 0.5 && uHideInnerBody > 0.5 && uClothesCoverActive > 0.5 && max(coverB, coverA) > 0.12) {
        mmdClipHiddenInner = 1.0;
      }
      `
      : '';

    shader.vertexShader = shader.vertexShader.replace(
      '#include <begin_vertex>',
      `
      #include <begin_vertex>
      float hScale = max(0.25, uModelHeight * 0.60241);
      ${sculptOut}
      ${inTorso ? `
      if (uUseVertexChest > 0.001 && (dot(uChestOffsetL, uChestOffsetL) + dot(uChestOffsetR, uChestOffsetR) + dot(uChestWaveL, uChestWaveL) + dot(uChestWaveR, uChestWaveR)) > 1e-9 && transformed.y > uBoobCenter.y - 0.215 * hScale && transformed.y < uChestMaxY + 0.055 * hScale) {
        float lrC = smoothstep(-0.048 * hScale, 0.048 * hScale, transformed.x);
        vec3 cOffRaw = mix(uChestOffsetR, uChestOffsetL, lrC);
        vec3 cOff = cOffRaw / (1.0 + length(cOffRaw) / max(0.09 * hScale, 0.21 * hScale));
        vec3 cWave = mix(uChestWaveR, uChestWaveL, lrC);
        vec3 dC = transformed - vec3(mix(-uBoobCenter.x, uBoobCenter.x, lrC), uBoobCenter.y, uBoobCenter.z);
        float sizeScaleC = clamp(uBoobSize, 0.85, 1.85);
        float rMaxC = 0.222 * hScale * (0.78 + 0.22 * sizeScaleC);
        vec3 dCEll = vec3(dC.x * 0.86, dC.y * 0.92, dC.z * 0.82);
        float uC = 1.0 - smoothstep(0.036 * hScale, rMaxC, length(dCEll));
        float rC = uC * uC * (3.0 - 2.0 * uC);
        float vC = smoothstep(uBoobCenter.y - 0.210 * hScale, uBoobCenter.y - 0.062 * hScale, transformed.y)
                 * (1.0 - smoothstep(uChestMaxY - 0.032 * hScale, uChestMaxY + 0.048 * hScale, transformed.y));
        float leverY = clamp((uChestMaxY - 0.012 * hScale - transformed.y) / max(0.055 * hScale, 0.20 * hScale), 0.0, 1.32);
        float wC0 = rC * smoothstep(-0.048 * hScale, 0.042 * hScale, dC.z) * vC * uUseVertexChest;
        float wC = wC0 * (0.22 + 1.04 * smoothstep(0.0, 1.32, leverY));
        float crestMask = smoothstep(0.0, 0.085 * hScale, max(0.0, dC.z));
        float bulgeBellC = rC * (1.0 - rC) * 4.0;
        float sqGainC = clamp(uZZZSquashVolume.x, 0.0, 2.2);
        float volGainC = clamp(uZZZSquashVolume.y, 0.0, 2.2);
        float squashY = clamp(-cOff.y / max(0.02 * hScale, 0.068 * hScale), -0.85, 1.05);
        float bulgeAmtC = squashY * 0.18 * volGainC + abs(cOff.z) * 0.28 * sqGainC;
        vec2 radXZC = vec2(dC.x, max(0.0, dC.z));
        float radLenC = length(radXZC);
        vec2 bulgeDirC = radLenC > 1e-4 ? (radXZC / radLenC) : vec2(0.0, 1.0);
        vec3 poissonBulgeC = vec3(
          bulgeDirC.x * bulgeAmtC * bulgeBellC * 0.034 * hScale,
          cOff.y * 0.14 * (0.48 - leverY),
          bulgeDirC.y * bulgeAmtC * bulgeBellC * 0.024 * hScale
        );
        transformed += (cOff + poissonBulgeC) * wC + cWave * (wC0 * crestMask * 0.58);
      }
      if (uUseVertexHip > 0.001 && (dot(uHipOffsetL, uHipOffsetL) + dot(uHipOffsetR, uHipOffsetR) + dot(uHipWaveL, uHipWaveL) + dot(uHipWaveR, uHipWaveR)) > 1e-9 && transformed.y > uAssCenter.y - 0.220 * hScale && transformed.y < uAssCenter.y + 0.165 * hScale) {
        float lrH = smoothstep(-0.052 * hScale, 0.052 * hScale, transformed.x);
        vec3 hOffRaw = mix(uHipOffsetR, uHipOffsetL, lrH);
        vec3 hOff = hOffRaw / (1.0 + length(hOffRaw) / max(0.09 * hScale, 0.21 * hScale));
        vec3 hWave = mix(uHipWaveR, uHipWaveL, lrH);
        vec3 dH = transformed - vec3(mix(-uAssCenter.x, uAssCenter.x, lrH), uAssCenter.y, uAssCenter.z);
        float sizeScaleH = clamp(uAssSize, 0.85, 1.85);
        float rMaxH = 0.236 * hScale * (0.78 + 0.22 * sizeScaleH);
        vec3 dHEll = vec3(dH.x * 0.84, dH.y * 0.90, dH.z * 0.86);
        float uH = 1.0 - smoothstep(0.044 * hScale, rMaxH, length(dHEll));
        float rH = uH * uH * (3.0 - 2.0 * uH);
        float vH = smoothstep(uAssCenter.y - 0.210 * hScale, uAssCenter.y - 0.068 * hScale, transformed.y)
                 * (1.0 - smoothstep(uAssCenter.y + 0.032 * hScale, uAssCenter.y + 0.155 * hScale, transformed.y));
        float leverYH = clamp((uAssCenter.y + 0.135 * hScale - transformed.y) / max(0.055 * hScale, 0.22 * hScale), 0.0, 1.32);
        float wH0 = rH * smoothstep(0.048 * hScale, -0.045 * hScale, dH.z) * vH * uUseVertexHip;
        float wH = wH0 * (0.24 + 1.02 * smoothstep(0.0, 1.32, leverYH));
        float crestH = smoothstep(0.0, 0.085 * hScale, max(0.0, -dH.z));
        float bulgeBellH = rH * (1.0 - rH) * 4.0;
        float sqGainH = clamp(uZZZSquashVolume.x, 0.0, 2.2);
        float volGainH = clamp(uZZZSquashVolume.y, 0.0, 2.2);
        float squashYH = clamp(-hOff.y / max(0.02 * hScale, 0.068 * hScale), -0.85, 1.05);
        float bulgeAmtH = squashYH * 0.18 * volGainH + abs(hOff.z) * 0.26 * sqGainH;
        vec2 radXZH = vec2(dH.x, min(0.0, dH.z));
        float radLenH = length(radXZH);
        vec2 bulgeDirH = radLenH > 1e-4 ? (radXZH / radLenH) : vec2(0.0, -1.0);
        vec3 poissonBulgeH = vec3(
          bulgeDirH.x * bulgeAmtH * bulgeBellH * 0.034 * hScale,
          -hOff.y * 0.12 * (0.45 - leverYH),
          bulgeDirH.y * bulgeAmtH * bulgeBellH * 0.024 * hScale
        );
        transformed += (hOff + poissonBulgeH) * wH + hWave * (wH0 * crestH * 0.58);
      }
      if (uUseVertexBelly > 0.001 && dot(uBellyOffset, uBellyOffset) > 1e-9) {
        float bY = uWaistY - 0.025 * hScale;
        float wBY = 1.0 - smoothstep(0.02 * hScale, 0.155 * hScale, abs(transformed.y - bY));
        float wBZ = smoothstep(-0.025 * hScale, 0.055 * hScale, transformed.z);
        float wBX = smoothstep(0.165 * hScale, 0.045 * hScale, abs(transformed.x));
        transformed += uBellyOffset * (wBY * wBZ * wBX * uUseVertexBelly);
      }
      if (dot(uBreathLift, uBreathLift) > 1e-9 && transformed.y > uWaistY - 0.04 * hScale && transformed.y < uChestMaxY + 0.06 * hScale) {
        float rBY = smoothstep(uWaistY - 0.04 * hScale, uBoobCenter.y - 0.03 * hScale, transformed.y)
                  * (1.0 - smoothstep(uChestMaxY - 0.02 * hScale, uChestMaxY + 0.06 * hScale, transformed.y));
        float rBX = smoothstep(0.195 * hScale, 0.04 * hScale, abs(transformed.x));
        float rBZ = smoothstep(-0.11 * hScale, 0.06 * hScale, transformed.z);
        transformed += uBreathLift * (rBY * rBX * rBZ);
      }` : ''}
      `
    );

    if (emitSculpt) {
      shader.vertexShader = shader.vertexShader.replace(
        '#include <project_vertex>',
        `
        #include <project_vertex>
        if (mmdClipHiddenInner > 0.5) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); }
        `
      );
    }

    shader.fragmentShader = shader.fragmentShader
      .replace('#include <tonemapping_fragment>', '')
      .replace('#include <colorspace_fragment>', '')
      .replace('#include <opaque_fragment>', 'gl_FragColor = vec4(0.0);');
  };

  return mat;
}

export function hasDefaultBodyProportions(p: BodyProportions): boolean {
  return (
    Math.abs((p.boobSize ?? 1.0) - 1.0) <= 0.005 &&
    Math.abs((p.boobProjection ?? 1.0) - 1.0) <= 0.003 &&
    Math.abs((p.boobSpacing ?? 1.0) - 1.0) <= 0.003 &&
    Math.abs(p.boobDrop ?? 0.0) <= 0.003 &&
    Math.abs((p.waistSize ?? 1.0) - 1.0) <= 0.005 &&
    Math.abs((p.hipWidth ?? 1.0) - 1.0) <= 0.005 &&
    Math.abs((p.assSize ?? 1.0) - 1.0) <= 0.005 &&
    Math.abs(p.assLift ?? 0.0) <= 0.003 &&
    Math.abs((p.thighSize ?? 1.0) - 1.0) <= 0.005 &&
    Math.abs((p.outfitClearance ?? 1.0) - 1.0) <= 0.005 &&
    !p.hideInnerBody
  );
}

export function syncMaterialShaderVariants(
  model: LoadedMMDModel,
  proportions: BodyProportions,
  scopeMaskActive: boolean
): void {
  const nextSculpt = !hasDefaultBodyProportions(proportions);
  model.originalMaterials.forEach((_, mat) => {
    const std = mat as THREE.MeshStandardMaterial;
    if (!std.isMeshStandardMaterial) return;
    const inTorso = std.userData.inTorsoZone !== false;
    const prevSculpt = std.userData.sculptActive === true;
    const prevMask = std.userData.scopeMaskVariant === true;
    const sculptChanged = inTorso && prevSculpt !== nextSculpt;
    const maskChanged = prevMask !== scopeMaskActive;
    std.userData.sculptActive = nextSculpt;
    std.userData.scopeMaskVariant = scopeMaskActive;
    if (sculptChanged || maskChanged) {
      std.needsUpdate = true;
    }
  });
}

export function applyShaderPresetToModel(
  model: LoadedMMDModel,
  shaderId: ShaderId,
  params: ShaderParams,
  uniforms: MMDShaderUniforms
) {
  const modeCode = SHADER_MODE_MAP[shaderId] ?? 3.0;

  const azRad = ((params.lightAzimuth ?? 36) * Math.PI) / 180;
  const elRad = ((params.lightElevation ?? 44) * Math.PI) / 180;
  const cosEl = Math.cos(elRad);
  uniforms.uLightDir.value.set(
    Math.sin(azRad) * cosEl,
    Math.sin(elRad),
    Math.cos(azRad) * cosEl
  ).normalize();

  uniforms.uShaderMode.value = modeCode;
  uniforms.uSaturation.value = params.saturation;
  uniforms.uContrast.value = params.contrast;
  uniforms.uRimIntensity.value = params.rimIntensity;
  uniforms.uGlossiness.value = params.glossiness;
  uniforms.uSpecularIntensity.value = params.specularIntensity;
  const shaderDef = DEFAULT_PER_SHADER_PARAMS[shaderId] ?? DEFAULT_PER_SHADER_PARAMS.unified_mmd;
  uniforms.uAoStrength.value = params.aoStrength ?? DEFAULT_SHADER_PARAMS.aoStrength;
  uniforms.uExposure.value = params.exposure ?? DEFAULT_SHADER_PARAMS.exposure;
  uniforms.uWetClearcoat.value = params.clearcoat ?? shaderDef.clearcoat ?? 0.0;
  uniforms.uSssStrength.value = params.sssStrength ?? DEFAULT_SHADER_PARAMS.sssStrength;

  const matcapStyleIdx =
    (params.matcapStyle ?? shaderDef.matcapStyle) === 'anime_pearl'
      ? 1.0
      : (params.matcapStyle ?? shaderDef.matcapStyle) === 'satin_silk'
        ? 2.0
        : (params.matcapStyle ?? shaderDef.matcapStyle) === 'metallic_chrome'
          ? 3.0
          : (params.matcapStyle ?? shaderDef.matcapStyle) === 'model_sphere'
            ? 4.0
            : 0.0;

  uniforms.uUniSkinA.value.set(
    params.skinSss ?? shaderDef.skinSss,
    params.skinWet ?? shaderDef.skinWet,
    params.skinClearcoat ?? shaderDef.skinClearcoat,
    params.skinSpecular ?? shaderDef.skinSpecular
  );
  uniforms.uUniSkinB.value.set(
    params.skinRoughness ?? shaderDef.skinRoughness,
    params.skinMicroNormal ?? shaderDef.skinMicroNormal,
    params.skinTranslucency ?? shaderDef.skinTranslucency,
    params.skinToneStrength ?? shaderDef.skinToneStrength
  );
  uniforms.uUniSkinTone.value.set(params.skinToneTint || shaderDef.skinToneTint);

  uniforms.uUniHairA.value.set(
    params.hairAnisotropy ?? shaderDef.hairAnisotropy,
    params.hairSpecular ?? shaderDef.hairSpecular,
    params.hairRoughness ?? shaderDef.hairRoughness,
    params.hairRim ?? shaderDef.hairRim
  );
  uniforms.uUniHairB.value.set(params.hairStrandDetail ?? shaderDef.hairStrandDetail, 0, 0, 0);

  uniforms.uUniFabricA.value.set(
    params.fabricPbr ?? shaderDef.fabricPbr,
    params.fabricSheen ?? shaderDef.fabricSheen,
    params.fabricNormalDetail ?? shaderDef.fabricNormalDetail,
    params.fabricTranslucency ?? shaderDef.fabricTranslucency
  );
  uniforms.uUniFabricB.value.set(params.fabricRoughness ?? shaderDef.fabricRoughness, 0, 0, 0);

  uniforms.uUniToonA.value.set(
    params.celShading ?? shaderDef.celShading,
    params.celBands ?? shaderDef.celBands,
    params.toonShadowStrength ?? shaderDef.toonShadowStrength,
    params.toonShadowSoftness ?? shaderDef.toonShadowSoftness
  );
  uniforms.uUniToonShadow.value.set(params.toonShadowColor || shaderDef.toonShadowColor);
  uniforms.uUniMatCap.value.set(params.matcapStrength ?? shaderDef.matcapStrength, matcapStyleIdx, 0, 0);
  uniforms.uUniMetal.value.set(
    params.metallic ?? shaderDef.metallic,
    params.metalAnisotropy ?? shaderDef.metalAnisotropy,
    params.metalChromeDepth ?? shaderDef.metalChromeDepth,
    0
  );

  // Sync smooth inverted-hull outline uniforms directly from unified shader params
  const outOn = shaderId === 'wet_clearcoat' ? false : params.outlineEnabled !== false;
  uniforms.uOutlineParams.value.set(
    params.outlineWidth ?? shaderDef.outlineWidth,
    30.0,
    outOn ? 1.0 : 0.0,
    0.0
  );
  uniforms.uOutlineAdvB.value.set(
    params.outlineOpacity ?? shaderDef.outlineOpacity,
    params.outlineSoftness ?? shaderDef.outlineSoftness,
    0.52,
    1.05
  );
  uniforms.uOutlineColor.value.set(params.outlineColor || shaderDef.outlineColor);

  uniforms.uAnimeParamsA.value.set(0, 0, 0, 1);
  uniforms.uAnimeParamsB.value.set(1, 0.62, params.celShading ?? shaderDef.celShading, 0);
  uniforms.uAnimeParamsC.value.set(0, params.outlineSoftness ?? shaderDef.outlineSoftness, params.hairSpecular ?? shaderDef.hairSpecular, params.metallic ?? shaderDef.metallic);
  uniforms.uAnimeOutlineTint.value.set(params.outlineColor || shaderDef.outlineColor);

  uniforms.uKeyLightColor.value.set(params.keyLightTint || shaderDef.keyLightTint);

  model.originalMaterials.forEach((origMeta, mat) => {
    const std = mat as THREE.MeshStandardMaterial;
    if (!std.isMeshStandardMaterial) return;

    if (std.userData.wetCoatOrigMetalness === undefined) {
      std.userData.wetCoatOrigMetalness = typeof origMeta?.metalness === 'number' ? origMeta.metalness : std.metalness;
    }

    if (std.userData.shaderId !== shaderId) {
      std.userData.shaderId = shaderId;
      std.needsUpdate = true;
    }

    if (shaderId === 'wet_clearcoat') {
      const gloss = THREE.MathUtils.clamp(params.glossiness ?? 0.94, 0.02, 0.98);
      const origMetalness = Number(std.userData.wetCoatOrigMetalness ?? 0);
      std.metalness = THREE.MathUtils.clamp(origMetalness * 0.5, 0, 0.6);
      std.roughness = THREE.MathUtils.clamp(0.45 - gloss * 0.38, 0.05, 0.55);
      std.envMapIntensity = 0.38;
    } else {
      // Metallic PBR runs inside custom onBeforeCompile shader (zero extra PMREM envMap overhead on mobile)
      std.metalness = 0.0;
      std.roughness = Math.max(0.10, 0.62 - params.glossiness * 0.44);
      std.envMapIntensity = 0.0;
    }
  });
}

// =============================================================================
// PC MMD STAGE SHADER + AUTOLUMINOUS (SpecularPower > 100 HDR Glow + SphereMap)
// =============================================================================

export interface StageShaderUniforms {
  uStageALEnabled: { value: number };
  uStageALIntensity: { value: number };
  uStageALPowerThreshold: { value: number };
  uStageALPowerCurve: { value: number };
  uStageALSaturation: { value: number };
  uStageALAmbientBoost: { value: number };
  uStageALDiffuseMix: { value: number };
  uStageALSphereStrength: { value: number };
  uStageALToonLift: { value: number };
  uStageALExposure: { value: number };
  uStageALFallbackNeon: { value: number };
  uStagePreserveColor: { value: number };
  uStageNeutralBalance: { value: number };
  uStageXEmissiveFidelity: { value: number };
  uStageColorSat: { value: number };
  uStageContrast: { value: number };
  uStageNeonAmp: { value: number };
  uStageAntiWhite: { value: number };
  uStageLightDirView: { value: THREE.Vector3 };
  uStageLightColor: { value: THREE.Color };
  uStageHemiSky: { value: THREE.Color };
  uStageHemiGround: { value: THREE.Color };
  uStageFastLight: { value: number };
  uStageMirrorPass: { value: number };
  uStageCpuLinearized: { value: number };
  uStageOLEnabled: { value: number };
  uStageOLIntensity: { value: number };
  uStageOLThreshold: { value: number };
  uStageOLSaturation: { value: number };
}

export interface StageMaterialLocalUniforms {
  uMatDiffuse: { value: THREE.Vector4 };
  uMatAmbient: { value: THREE.Vector3 };
  uMatSpecular: { value: THREE.Vector3 };
  uMatSpecPower: { value: number };
  uMatEmissive: { value: THREE.Vector3 };
  uMatTexCoef: { value: THREE.Vector4 };
  uMatSphereCoef: { value: THREE.Vector4 };
  uMatSphereMap: { value: THREE.Texture | null };
  uMatSphereMode: { value: number };
  uMatHasMap: { value: number };
  uMatNeonHint: { value: number };
  uMatObjectLuminous: { value: number };
  uMatLiveScreen: { value: number };
  uMatScreenUvTransform: { value: THREE.Vector4 };
  uMatSkydome: { value: number };
}

export function srgbToLinearChannel(c: number): number {
  return c > 0 ? Math.pow(c, 2.2) : 0;
}

export function applyStageMaterialColorState(
  mat: THREE.Material,
  cpuLinearized: boolean
): void {
  const lu = mat.userData?.stageMatUniforms as StageMaterialLocalUniforms | undefined;
  const meta = mat.userData?.baseMaterialMeta as PMXMaterialMeta | undefined;
  if (!lu || !meta) return;
  if (cpuLinearized) {
    lu.uMatDiffuse.value.set(
      srgbToLinearChannel(meta.diffuse[0]),
      srgbToLinearChannel(meta.diffuse[1]),
      srgbToLinearChannel(meta.diffuse[2]),
      meta.diffuse[3]
    );
    lu.uMatAmbient.value.set(
      srgbToLinearChannel(meta.ambient[0]),
      srgbToLinearChannel(meta.ambient[1]),
      srgbToLinearChannel(meta.ambient[2])
    );
    lu.uMatSpecular.value.set(
      srgbToLinearChannel(meta.specular[0]),
      srgbToLinearChannel(meta.specular[1]),
      srgbToLinearChannel(meta.specular[2])
    );
    lu.uMatEmissive.value.set(
      srgbToLinearChannel(meta.emissive[0]),
      srgbToLinearChannel(meta.emissive[1]),
      srgbToLinearChannel(meta.emissive[2])
    );
  } else {
    lu.uMatDiffuse.value.set(meta.diffuse[0], meta.diffuse[1], meta.diffuse[2], meta.diffuse[3]);
    lu.uMatAmbient.value.set(meta.ambient[0], meta.ambient[1], meta.ambient[2]);
    lu.uMatSpecular.value.set(meta.specular[0], meta.specular[1], meta.specular[2]);
    lu.uMatEmissive.value.set(meta.emissive[0], meta.emissive[1], meta.emissive[2]);
  }
}

export function createStageShaderUniforms(): StageShaderUniforms {
  return {
    uStageALEnabled: { value: 1.0 },
    uStageALIntensity: { value: 1.85 },
    uStageALPowerThreshold: { value: 100.0 },
    uStageALPowerCurve: { value: 1.0 },
    uStageALSaturation: { value: 1.32 },
    uStageALAmbientBoost: { value: 0.85 },
    uStageALDiffuseMix: { value: 1.0 },
    uStageALSphereStrength: { value: 1.0 },
    uStageALToonLift: { value: 0.08 },
    uStageALExposure: { value: 1.02 },
    uStageALFallbackNeon: { value: 0.0 },
    uStagePreserveColor: { value: 1.0 },
    uStageNeutralBalance: { value: 1.0 },
    uStageXEmissiveFidelity: { value: 1.0 },
    uStageColorSat: { value: 1.12 },
    uStageContrast: { value: 1.08 },
    uStageNeonAmp: { value: 1.45 },
    uStageAntiWhite: { value: 0.9 },
    uStageLightDirView: { value: new THREE.Vector3(0.35, 0.72, 0.58).normalize() },
    uStageLightColor: { value: new THREE.Color(1.0, 1.0, 1.0) },
    uStageHemiSky: { value: new THREE.Color(0.24, 0.24, 0.26) },
    uStageHemiGround: { value: new THREE.Color(0.08, 0.08, 0.09) },
    uStageFastLight: { value: 0.0 },
    uStageMirrorPass: { value: 0.0 },
    uStageCpuLinearized: { value: 0.0 },
    uStageOLEnabled: { value: 0.0 },
    uStageOLIntensity: { value: 0.95 },
    uStageOLThreshold: { value: 0.08 },
    uStageOLSaturation: { value: 1.28 },
  };
}

export function syncStageShaderUniforms(
  u: StageShaderUniforms,
  cfg: StageAutoLuminousConfig,
  lightDirView: THREE.Vector3,
  lightColor: THREE.Color,
  hemiSky?: THREE.Color,
  hemiGround?: THREE.Color
): void {
  u.uStageALEnabled.value = cfg.enabled ? 1.0 : 0.0;
  u.uStageALIntensity.value = cfg.intensity;
  u.uStageALPowerThreshold.value = cfg.powerThreshold;
  u.uStageALPowerCurve.value = cfg.powerCurve;
  u.uStageALSaturation.value = cfg.saturation;
  u.uStageALAmbientBoost.value = cfg.ambientBoost;
  u.uStageALDiffuseMix.value = cfg.diffuseTintMix;
  u.uStageALSphereStrength.value = cfg.sphereMapStrength;
  u.uStageALToonLift.value = cfg.toonShadowLift;
  u.uStageALExposure.value = cfg.stageExposure;
  u.uStageALFallbackNeon.value = cfg.fallbackNeonDetect ? 1.0 : 0.0;
  u.uStagePreserveColor.value = cfg.preserveOriginalColors !== false ? 1.0 : 0.0;
  u.uStageNeutralBalance.value = cfg.neutralLightBalance ?? 1.0;
  u.uStageXEmissiveFidelity.value = cfg.xEmissiveFidelity ?? 1.0;
  u.uStageColorSat.value = cfg.stageColorSaturation ?? 1.05;
  u.uStageContrast.value = cfg.stageContrast ?? 1.0;
  u.uStageNeonAmp.value = cfg.neonAmplifier ?? 1.38;
  u.uStageAntiWhite.value = cfg.antiWhitePreserve ?? 0.85;
  u.uStageLightDirView.value.copy(lightDirView).normalize();
  u.uStageLightColor.value.copy(lightColor);
  u.uStageOLEnabled.value = cfg.objectLuminousEnabled ? 1.0 : 0.0;
  u.uStageOLIntensity.value = cfg.objectLuminousIntensity ?? 0.95;
  u.uStageOLThreshold.value = cfg.objectLuminousThreshold ?? 0.08;
  u.uStageOLSaturation.value = cfg.objectLuminousSaturation ?? 1.28;
  if (hemiSky) u.uStageHemiSky.value.copy(hemiSky);
  if (hemiGround) u.uStageHemiGround.value.copy(hemiGround);
}

const NEON_STAGE_NAME_RE =
  /neon|glow|lumi|emissive|emit|laser|led|autoluminous|bulb|電飾|発光|蛍光|ネオン|自発光/i;

export function detectStageNeonHint(matName: string): boolean {
  return NEON_STAGE_NAME_RE.test(matName || '');
}

export function createStageShaderMaterial(
  meta: PMXMaterialMeta,
  map: THREE.Texture | null,
  sphereMap: THREE.Texture | null,
  transparent: boolean,
  alphaTest: number,
  side: THREE.Side,
  stageUniforms: StageShaderUniforms
): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map,
    transparent,
    opacity: meta.diffuse[3],
    alphaTest: !transparent && alphaTest > 0 ? alphaTest : 0.0,
    side,
    roughness: 0.65,
    metalness: 0.0,
    depthWrite: !transparent,
  });

  const localUniforms: StageMaterialLocalUniforms = {
    uMatDiffuse: {
      value: new THREE.Vector4(meta.diffuse[0], meta.diffuse[1], meta.diffuse[2], meta.diffuse[3]),
    },
    uMatAmbient: {
      value: new THREE.Vector3(meta.ambient[0], meta.ambient[1], meta.ambient[2]),
    },
    uMatSpecular: {
      value: new THREE.Vector3(meta.specular[0], meta.specular[1], meta.specular[2]),
    },
    uMatSpecPower: { value: meta.specularPower },
    uMatEmissive: {
      value: new THREE.Vector3(meta.emissive[0], meta.emissive[1], meta.emissive[2]),
    },
    uMatTexCoef: { value: new THREE.Vector4(1, 1, 1, 1) },
    uMatSphereCoef: { value: new THREE.Vector4(1, 1, 1, 1) },
    uMatSphereMap: { value: sphereMap },
    uMatSphereMode: { value: sphereMap && (meta.sphereMode === 1 || meta.sphereMode === 2) ? meta.sphereMode : 0 },
    uMatHasMap: { value: map ? 1.0 : 0.0 },
    uMatNeonHint: { value: meta.hasNeonHint ? 1.0 : 0.0 },
    uMatObjectLuminous: { value: 1.0 },
    uMatLiveScreen: { value: 0.0 },
    uMatScreenUvTransform: { value: new THREE.Vector4(1, 1, 0, 0) },
    uMatSkydome: { value: 0.0 },
  };

  mat.userData.stageMatUniforms = localUniforms;
  mat.userData.baseMaterialMeta = meta;
  mat.userData.isStageMaterial = true;
  mat.userData.defaultSide = side;
  if (stageUniforms.uStageCpuLinearized.value > 0.5) {
    applyStageMaterialColorState(mat, true);
  }
  const needsAlphaDiscard = !transparent && (alphaTest > 0 || meta.diffuse[3] < 0.99);
  mat.customProgramCacheKey = () =>
    `mmd_stage_al_v9_${transparent ? 't' : 'o'}_${needsAlphaDiscard ? 'd' : 'nd'}_${sphereMap ? 'sp' : 'no'}`;

  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, stageUniforms, localUniforms);

    shader.fragmentShader = `
      uniform float uStageALEnabled;
      uniform float uStageALIntensity;
      uniform float uStageALPowerThreshold;
      uniform float uStageALPowerCurve;
      uniform float uStageALSaturation;
      uniform float uStageALAmbientBoost;
      uniform float uStageALDiffuseMix;
      uniform float uStageALSphereStrength;
      uniform float uStageALToonLift;
      uniform float uStageALExposure;
      uniform float uStageALFallbackNeon;
      uniform float uStagePreserveColor;
      uniform float uStageNeutralBalance;
      uniform float uStageXEmissiveFidelity;
      uniform float uStageColorSat;
      uniform float uStageContrast;
      uniform float uStageNeonAmp;
      uniform float uStageAntiWhite;
      uniform vec3 uStageLightDirView;
      uniform vec3 uStageLightColor;
      uniform vec3 uStageHemiSky;
      uniform vec3 uStageHemiGround;
      uniform float uStageFastLight;
      uniform float uStageMirrorPass;
      uniform float uStageCpuLinearized;
      uniform float uStageOLEnabled;
      uniform float uStageOLIntensity;
      uniform float uStageOLThreshold;
      uniform float uStageOLSaturation;
      uniform vec4 uMatDiffuse;
      uniform vec3 uMatAmbient;
      uniform vec3 uMatSpecular;
      uniform float uMatSpecPower;
      uniform vec3 uMatEmissive;
      uniform vec4 uMatTexCoef;
      uniform vec4 uMatSphereCoef;
      uniform sampler2D uMatSphereMap;
      uniform float uMatSphereMode;
      uniform float uMatHasMap;
      uniform float uMatNeonHint;
      uniform float uMatObjectLuminous;
      uniform float uMatLiveScreen;
      uniform vec4 uMatScreenUvTransform;
      uniform float uMatSkydome;
    ` + shader.fragmentShader;

    shader.fragmentShader = shader.fragmentShader
      .replace('#include <roughnessmap_fragment>', '')
      .replace('#include <metalnessmap_fragment>', '')
      .replace('#include <envmap_fragment>', '')
      .replace('#include <iridescence_fragment>', '')
      .replace('#include <clearcoat_normal_fragment>', '')
      .replace('#include <lights_physical_fragment>', '')
      .replace('#include <lights_fragment_begin>', '')
      .replace('#include <lights_fragment_maps>', '')
      .replace('#include <lights_fragment_end>', '')
      .replace('#include <aomap_fragment>', '')
      .replace('#include <transmission_fragment>', '')
      .replace('#include <dithering_fragment>', '');

    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <opaque_fragment>',
      `
      #include <opaque_fragment>
      mediump float outAlpha = clamp(uMatDiffuse.a * diffuseColor.a * uMatTexCoef.a, 0.0, 1.0);
      ${needsAlphaDiscard ? 'if (outAlpha < 0.02) discard;' : ''}

      // Either CPU-linearized already or fast polynomial sRGB->linear (x^2.2 fit, zero pow/log2/exp2)
      mediump vec3 cDiff = max(uMatDiffuse.rgb, vec3(0.0));
      mediump vec3 cAmb = max(uMatAmbient, vec3(0.0));
      mediump vec3 cSpec = max(uMatSpecular, vec3(0.0));
      mediump vec3 cEmis = max(uMatEmissive, vec3(0.0));
      mediump vec3 linDiffuse = uStageCpuLinearized > 0.5 ? cDiff : (cDiff * cDiff * (0.8 * cDiff + 0.2));
      mediump vec3 linAmbient = uStageCpuLinearized > 0.5 ? cAmb : (cAmb * cAmb * (0.8 * cAmb + 0.2));
      mediump vec3 linSpecular = uStageCpuLinearized > 0.5 ? cSpec : (cSpec * cSpec * (0.8 * cSpec + 0.2));
      mediump vec3 linEmissive = uStageCpuLinearized > 0.5 ? cEmis : (cEmis * cEmis * (0.8 * cEmis + 0.2));

      mediump vec3 effDiff = mix(
        uMatHasMap > 0.5 ? vec3(1.0) : linDiffuse,
        linDiffuse,
        clamp(uStageALDiffuseMix, 0.0, 1.5)
      );
      mediump vec3 texCol = diffuseColor.rgb * uMatTexCoef.rgb;

      if (uMatLiveScreen > 0.5) {
        #ifdef USE_MAP
          mediump vec2 scrUvS = clamp(vMapUv * uMatScreenUvTransform.xy + uMatScreenUvTransform.zw, vec2(0.001), vec2(0.999));
          mediump vec3 scrSrgb = max(texture2D(map, scrUvS).rgb * uMatTexCoef.rgb, vec3(0.0));
        #else
          mediump vec3 scrSrgb = max(texCol, vec3(0.0));
        #endif
        gl_FragColor.rgb = scrSrgb * scrSrgb * (0.8 * scrSrgb + 0.2);
        gl_FragColor.a = clamp(uMatDiffuse.a * uMatTexCoef.a, 0.0, 1.0);
      } else if (uMatSkydome > 0.5) {
        mediump vec3 skyTint = max(effDiff, linAmbient);
        mediump vec3 skyCol = texCol * mix(vec3(1.0), skyTint, 0.35) + linEmissive * (uMatHasMap > 0.5 ? texCol : vec3(1.0)) * 0.5;
        mediump float skyLuma = dot(skyCol, vec3(0.2126, 0.7152, 0.0722));
        skyCol = max(vec3(0.0), mix(vec3(skyLuma), skyCol, uStageColorSat));
        mediump float skyAlDelta = max(0.0, uMatSpecPower - uStageALPowerThreshold);
        mediump vec3 skyGlow = vec3(0.0);
        if (uStageALEnabled > 0.5 && skyAlDelta > 0.05) {
          mediump float skyAlW = clamp((0.16 + pow(skyAlDelta / 10.0, uStageALPowerCurve) * 0.68) * smoothstep(0.0, 2.5, skyAlDelta), 0.0, 1.55);
          mediump float skyDrive = skyAlW * uStageALIntensity * max(0.0, uStageNeonAmp) * 0.95;
          skyGlow = skyCol * min(skyDrive, 2.0);
        }
        gl_FragColor.rgb = skyCol * clamp(uStageALExposure, 0.65, 1.65) + skyGlow;
        gl_FragColor.a = outAlpha;
      } else {

      mediump float nSq = dot(normal, normal);
      mediump vec3 N = nSq > 1e-6 ? normal * inversesqrt(nSq) : vec3(0.0, 0.0, 1.0);
      mediump vec3 L = uStageLightDirView;
      mediump float NdotL = dot(N, L);

      if (uStageMirrorPass > 0.5) {
        mediump float mirrorDiff = clamp(NdotL * 0.5 + 0.5, 0.0, 1.0);
        mediump float preserveM = clamp(uStagePreserveColor * uStageNeutralBalance, 0.0, 1.0);
        mediump vec3 keyM = mix(uStageLightColor, vec3(1.0), preserveM);
        mediump vec3 colM = texCol * (linAmbient * uStageALAmbientBoost + effDiff * keyM * mirrorDiff + vec3(0.07)) + linEmissive * (uMatHasMap > 0.5 ? texCol : vec3(1.0));
        mediump float isAL = (uMatSpecPower > (uStageALPowerThreshold + 0.05) || (uStageALFallbackNeon > 0.5 && uMatNeonHint > 0.5)) ? 1.0 : 0.0;
        mediump float isOL = (uStageOLEnabled > 0.5 && uMatObjectLuminous > 0.5) ? 1.0 : 0.0;
        if ((uStageALEnabled > 0.5 && isAL > 0.5) || isOL > 0.5) {
          mediump vec3 glowM = max(texCol * max(effDiff, linAmbient), linEmissive * (uMatHasMap > 0.5 ? texCol : vec3(1.0)));
          mediump float gmLuma = dot(glowM, vec3(0.2126, 0.7152, 0.0722));
          mediump float olMaskM = isOL > 0.5 ? smoothstep(uStageOLThreshold, uStageOLThreshold + 0.12, gmLuma) : 0.0;
          mediump float useAL = (uStageALEnabled > 0.5 && isAL > 0.5) ? 1.0 : 0.0;
          mediump float gmStrength = max(
            useAL * 0.55 * uStageALIntensity * max(0.0, uStageNeonAmp),
            olMaskM * 0.65 * max(0.0, uStageOLIntensity)
          );
          if (gmStrength > 0.005) {
            mediump float gmBaseSat = useAL > 0.5 ? max(uStageALSaturation, uStageColorSat) : max(uStageOLSaturation, uStageColorSat);
            mediump float gmSatBoost = gmBaseSat * (1.0 + clamp(uStageAntiWhite, 0.0, 1.0) * 0.25);
            mediump vec3 gmSat = max(vec3(0.0), mix(vec3(gmLuma), glowM, gmSatBoost));
            mediump float gmPeak = max(gmSat.r, max(gmSat.g, gmSat.b));
            mediump float gmMin = min(gmSat.r, min(gmSat.g, gmSat.b));
            mediump float gmPurity = (gmPeak - gmMin) / max(0.0001, gmPeak);
            mediump vec3 gmHue = gmSat / max(0.0001, gmPeak);
            mediump vec3 gmVivid = gmHue * mix(vec3(1.0), gmHue, clamp(uStageAntiWhite * gmPurity * 0.48, 0.0, 0.55));
            mediump float gmRad = gmPeak * gmStrength;
            mediump float gmShoulder = (1.28 * gmRad) / (0.85 + gmRad);
            mediump float gmMix = max(useAL, olMaskM);
            colM = colM * mix(1.0, 0.38, gmMix) + gmVivid * gmShoulder;
          }
        }
        gl_FragColor.rgb = colM * uStageALExposure;
        gl_FragColor.a = outAlpha;
      } else {
      mediump float vSq = dot(vViewPosition, vViewPosition);
      mediump vec3 V = vSq > 1e-6 ? vViewPosition * inversesqrt(vSq) : vec3(0.0, 0.0, 1.0);
      mediump vec3 rawH = L + V;
      mediump float hSq = dot(rawH, rawH);
      mediump vec3 H = hSq > 1e-6 ? rawH * inversesqrt(hSq) : V;

      mediump vec3 sphereAdd = vec3(0.0);
      if (uMatSphereMode > 0.5 && uStageALSphereStrength > 0.001) {
        mediump vec2 spUv = clamp(vec2(N.x * 0.5 + 0.5, 0.5 + N.y * 0.5), 0.002, 0.998);
        mediump vec3 spCol = texture2D(uMatSphereMap, spUv).rgb * uMatSphereCoef.rgb;
        if (uMatSphereMode < 1.5) {
          texCol = mix(texCol, texCol * spCol, clamp(uStageALSphereStrength, 0.0, 1.5));
        } else {
          sphereAdd = spCol * uStageALSphereStrength;
        }
      }

      mediump float lambert = clamp(NdotL, 0.0, 1.0);
      mediump float halfLambert = clamp(NdotL * 0.5 + 0.5, 0.0, 1.0);
      mediump float diffFactor = mix(lambert, halfLambert, clamp(uStageALToonLift, 0.0, 1.0));

      mediump float dirShadow = 1.0;
      #if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0
      if (receiveShadow) {
        dirShadow = getShadow(
          directionalShadowMap[0],
          directionalLightShadows[0].shadowMapSize,
          directionalLightShadows[0].shadowIntensity,
          directionalLightShadows[0].shadowBias,
          directionalLightShadows[0].shadowRadius,
          vDirectionalShadowCoord[0]
        );
      }
      #endif

      mediump float preserveMix = clamp(uStagePreserveColor * uStageNeutralBalance, 0.0, 1.0);
      mediump vec3 keyCol = mix(uStageLightColor, vec3(1.0), preserveMix);

      // True PC MMD full.fx lighting: balanced key & ambient preserve deep darks/reds without salmon blowout
      mediump vec3 diffTerm = effDiff * keyCol * diffFactor * dirShadow * 0.78;
      mediump vec3 ambTerm = linAmbient * uStageALAmbientBoost;

      mediump float hemiW = clamp(N.y * 0.5 + 0.5, 0.0, 1.0);
      if (uStageFastLight < 0.5) {
        mediump vec3 upView = vec3(viewMatrix[1].x, viewMatrix[1].y, viewMatrix[1].z);
        mediump float upSq = dot(upView, upView);
        if (upSq > 1e-6) upView *= inversesqrt(upSq);
        hemiW = clamp(dot(N, upView) * 0.5 + 0.5, 0.0, 1.0);
      }
      mediump vec3 neutralBounce = mix(vec3(0.05), vec3(0.11), hemiW);
      mediump vec3 tintedBounce = mix(uStageHemiGround, uStageHemiSky, hemiW);
      mediump vec3 bounceTerm = max(effDiff, vec3(0.15)) * mix(tintedBounce, neutralBounce, preserveMix) * 0.28;

      mediump vec3 directCol = texCol * (ambTerm + diffTerm + bounceTerm) + sphereAdd;

      // PC MMD AutoLuminous standard: smooth ramp above specularPower threshold (keeps SpecPower 101-105 active without blowing out high values)
      mediump float alDelta = max(0.0, uMatSpecPower - uStageALPowerThreshold);
      mediump float alRamp = smoothstep(0.0, 2.5, alDelta);
      mediump float alPowerWeight = (alDelta > 0.05)
        ? clamp((0.16 + pow(alDelta / 10.0, uStageALPowerCurve) * 0.68) * alRamp, 0.0, 1.55)
        : 0.0;
      mediump float fallbackAL = (uStageALFallbackNeon > 0.5 && uMatNeonHint > 0.5 && alPowerWeight < 0.01) ? 0.42 : 0.0;

      // Smoothly crossfade specular highlight as AutoLuminous engages instead of killing it abruptly
      mediump float specKeep = 1.0 - clamp(alPowerWeight * 1.35, 0.0, 1.0);
      if (uStageFastLight < 0.5 && specKeep > 0.02 && uMatSpecPower > 0.5) {
        mediump float specTerm = pow(max(dot(N, H), 0.0), clamp(uMatSpecPower, 1.0, 96.0));
        directCol += linSpecular * keyCol * specTerm * dirShadow * 0.48 * specKeep;
      }

      // Standard .x / .pmx emissive preserves authored color; attenuate when AutoLuminous is active to prevent double-stack blowout
      mediump float emMax = max(linEmissive.r, max(linEmissive.g, linEmissive.b));
      if (emMax > 0.001) {
        mediump vec3 emisBase = linEmissive * (uMatHasMap > 0.5 ? texCol : vec3(1.0));
        mediump float emisStackScale = uStageALEnabled > 0.5 ? (1.0 - clamp(alPowerWeight * 0.72, 0.0, 0.78)) : 1.0;
        directCol += emisBase * clamp(uStageXEmissiveFidelity, 0.0, 1.5) * emisStackScale;
      }

      // Stage Global Saturation, Contrast & Highlight Shoulder (prevents vivid stage walls from washing into pale salmon)
      mediump float stLuma = dot(directCol, vec3(0.2126, 0.7152, 0.0722));
      directCol = max(vec3(0.0), mix(vec3(stLuma), directCol, uStageColorSat));
      if (uStageFastLight < 0.5 && abs(uStageContrast - 1.0) > 0.005) {
        directCol = max(vec3(0.0), (directCol - 0.18) * uStageContrast + 0.18);
      }
      mediump float dirPeak = max(directCol.r, max(directCol.g, directCol.b));
      if (dirPeak > 0.65) {
        mediump float over = dirPeak - 0.65;
        mediump float compPeak = 0.65 + over / (1.0 + over * 1.15);
        directCol *= compPeak / max(dirPeak, 0.0001);
      }

      // Energy-conserving, chroma-preserving AutoLuminous + PC MMD ObjectLuminous (prevents white desaturation under both direct ACES & Bloom)
      mediump vec3 alEmission = vec3(0.0);
      mediump float olActive = 0.0;
      mediump vec3 olGlowBase = max(
        texCol * max(effDiff, linAmbient),
        linEmissive * (uMatHasMap > 0.5 ? texCol : vec3(1.0))
      );
      mediump float olLuma = dot(olGlowBase, vec3(0.2126, 0.7152, 0.0722));
      if (uStageOLEnabled > 0.5 && uMatObjectLuminous > 0.5 && uStageOLIntensity > 0.005) {
        olActive = smoothstep(uStageOLThreshold, uStageOLThreshold + 0.12, olLuma);
      }
      mediump float useALMain = (uStageALEnabled > 0.5 && (alPowerWeight > 0.005 || fallbackAL > 0.005)) ? 1.0 : 0.0;
      if (useALMain > 0.5 || olActive > 0.005) {
        mediump float alActive = useALMain > 0.5 ? clamp(alPowerWeight + fallbackAL, 0.0, 1.0) : 0.0;
        mediump float combinedActive = max(alActive, olActive);
        mediump float effSatBase = useALMain > 0.5
          ? max(uStageALSaturation, max(uStageColorSat, olActive * uStageOLSaturation))
          : max(uStageOLSaturation, uStageColorSat);
        mediump float effSat = effSatBase * (1.0 + clamp(uStageAntiWhite, 0.0, 1.0) * 0.25);
        mediump vec3 satGlow = max(vec3(0.0), mix(vec3(olLuma), olGlowBase, effSat));

        mediump float rawPeak = max(satGlow.r, max(satGlow.g, satGlow.b));
        mediump float rawMin = min(satGlow.r, min(satGlow.g, satGlow.b));
        mediump float glowSat = (rawPeak - rawMin) / max(0.0001, rawPeak);
        mediump vec3 pureHue = satGlow / max(0.0001, rawPeak);
        mediump vec3 vividHue = pureHue * mix(vec3(1.0), pureHue, clamp(uStageAntiWhite * glowSat * 0.48, 0.0, 0.55));

        mediump float alDrive = useALMain > 0.5
          ? (alPowerWeight + fallbackAL) * uStageALIntensity * max(0.0, uStageNeonAmp) * 1.28
          : 0.0;
        mediump float olDrive = olActive * max(0.0, uStageOLIntensity) * 1.05;
        mediump float drive = max(alDrive, olDrive);
        mediump float rawRad = rawPeak * drive;
        mediump vec3 linEmit = satGlow * min(drive, 2.65);
        mediump float shoulder = (3.2 * rawRad) / (0.75 + rawRad);
        mediump float hotCore = smoothstep(1.15, 2.75, rawRad) * (1.0 - clamp(uStageAntiWhite * 0.58, 0.0, 0.58)) * 0.34;
        mediump vec3 coreTint = mix(vividHue, vec3(1.0), hotCore);
        mediump vec3 chromaLocked = coreTint * mix(min(rawRad, 2.65), shoulder, 0.52);
        alEmission = mix(linEmit, chromaLocked, clamp(uStageAntiWhite * (0.65 + glowSat * 0.35), 0.0, 0.96));

        // Attenuate lit diffuse on self-luminous parts so directCol + alEmission do not double-stack into white
        mediump float directKeep = 1.0 - clamp(combinedActive * (0.58 + clamp(uStageAntiWhite, 0.0, 1.0) * 0.24), 0.0, 0.82);
        directCol *= directKeep;
      }

      gl_FragColor.rgb = directCol * uStageALExposure + alEmission;
      gl_FragColor.a = outAlpha;
      }
      }
      `
    );
  };

  return mat;
}

export function upgradeObjectForStageAutoLuminous(
  root: THREE.Object3D,
  stageUniforms: StageShaderUniforms
): PMXMaterialMeta[] {
  const metas: PMXMaterialMeta[] = [];
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh || !mesh.material) return;
    const oldMats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    const nextMats = oldMats.map((srcMat, idx) => {
      if (srcMat.userData?.isStageMaterial) {
        const exMeta = srcMat.userData.baseMaterialMeta as PMXMaterialMeta | undefined;
        if (exMeta) metas.push(exMeta);
        return srcMat;
      }
      const std = srcMat as THREE.MeshStandardMaterial & { specular?: THREE.Color; shininess?: number };
      const col = std.color ? std.color.clone() : new THREE.Color(1, 1, 1);
      const em = std.emissive ? std.emissive.clone() : new THREE.Color(0, 0, 0);
      const emInt = typeof std.emissiveIntensity === 'number' ? std.emissiveIntensity : 1.0;
      em.multiplyScalar(emInt);
      const name = std.name || mesh.name || `StagePart_${metas.length + idx + 1}`;
      const maxEm = Math.max(em.r, em.g, em.b);
      const hasNameNeon = detectStageNeonHint(name);
      const neonHint = hasNameNeon || maxEm > 0.35;
      const specPower =
        maxEm > 0.45 || (hasNameNeon && maxEm > 0.15)
          ? 110
          : typeof std.shininess === 'number'
            ? std.shininess
            : 12;
      const meta: PMXMaterialMeta = {
        index: metas.length,
        name,
        diffuse: [col.r, col.g, col.b, typeof std.opacity === 'number' ? std.opacity : 1.0],
        specular: std.specular ? [std.specular.r, std.specular.g, std.specular.b] : [0.25, 0.25, 0.25],
        specularPower: specPower,
        ambient: [col.r * 0.45, col.g * 0.45, col.b * 0.45],
        edgeColor: [0, 0, 0, 0],
        edgeSize: 0,
        sphereMode: 0,
        hasTexture: Boolean(std.map),
        hasSphereMap: false,
        isAutoLuminous: specPower > 100,
        hasNeonHint: neonHint,
        emissive: [em.r, em.g, em.b],
      };
      metas.push(meta);
      const upgraded = createStageShaderMaterial(
        meta,
        std.map || null,
        null,
        Boolean(std.transparent) || meta.diffuse[3] < 0.99,
        typeof std.alphaTest === 'number' ? std.alphaTest : 0.0,
        std.side ?? THREE.FrontSide,
        stageUniforms
      );
      srcMat.dispose();
      return upgraded;
    });
    mesh.material = Array.isArray(mesh.material) ? nextMats : nextMats[0];
  });
  return metas;
}

