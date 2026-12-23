export const SHADER_PACK_TYPES_TS = `import * as THREE from 'three';

export type ShaderId = 'simple_anime' | 'smart_pbr';

export interface ShaderPresetInfo {
  id: ShaderId;
  name: string;
  badge: string;
  summary: string;
  swatch: string;
  realistic?: boolean;
}

export interface ShaderParams {
  saturation: number;
  contrast: number;
  lightAzimuth: number;
  lightElevation: number;
  keyLightTint: string;
  rimIntensity: number;
  glossiness: number;
  specularIntensity: number;
  aoStrength: number;
  exposure: number;
  matteVelvet: number;
  matteMicroGrain: number;
  matteScatter: number;
  sssStrength: number;
  metallic: number;
  dlssSharpness: number;
  dlssClarity: number;
  metalAnisotropy: number;
  metalChromeDepth: number;
}

export type LightPresetTint = 'warm' | 'daylight' | 'cyan' | 'magenta' | 'sunset';

export type StageBackdrop =
  | 'idol_concert'
  | 'cyberpunk_arena'
  | 'sakura_shrine'
  | 'obsidian'
  | 'studio_grid'
  | 'midnight_cyclorama'
  | 'transparent_dark';

export interface ModelAnatomyBounds {
  minY: number;
  chestCenterY: number;
  chestMaxY: number;
  chestCenterZ: number;
  chestHalfX: number;
  waistY: number;
  hipCenterY: number;
  hipCenterZ: number;
  hipHalfX: number;
  thighTopY: number;
  kneeY: number;
  thighHalfX: number;
  thighCenterZ: number;
}

export interface BodyProportions {
  boobSize: number;
  boobProjection?: number;
  boobSpacing?: number;
  boobDrop?: number;
  chestUpperCutoff?: number;
  assSize: number;
  assLift?: number;
  waistSize?: number;
  hipWidth?: number;
  thighSize: number;
  outfitClearance?: number;
  hideInnerBody?: boolean;
}

export interface ModelPartInfo {
  id: string;
  materialIndex: number;
  meshIndex: number;
  rawName: string;
  name: string;
  category: 'clothing' | 'hair' | 'accessory' | 'body' | 'face';
  visible: boolean;
}

export interface PMXIKLink {
  index: number;
  enabled?: boolean;
  limitation?: THREE.Vector3;
  rotationMin?: THREE.Vector3;
  rotationMax?: THREE.Vector3;
}

export interface PMXIKData {
  target: number;
  effector: number;
  iteration: number;
  maxAngle: number;
  links: PMXIKLink[];
}

export interface PMXGrantData {
  boneIndex: number;
  parentIndex: number;
  ratio: number;
  grantRotation: boolean;
  grantTranslation: boolean;
  localGrant?: boolean;
  layer?: number;
}

export interface LoadedMMDModel {
  id: string;
  name: string;
  source: 'builtin' | 'pmx' | 'pmd';
  builtinVariant?: 'aria_idol' | 'luna_cyber';
  cacheId?: string;
  root: THREE.Group;
  skinnedMeshes: THREE.SkinnedMesh[];
  bones: THREE.Bone[];
  boneNames: string[];
  morphNames: string[];
  parts: ModelPartInfo[];
  iks: PMXIKData[];
  grants: PMXGrantData[];
  movableBones: Set<THREE.Bone>;
  vertexCount: number;
  triangleCount: number;
  materialCount: number;
  chestCenterY: number;
  hipCenterY: number;
  modelHeight: number;
  baseY: number;
  anatomy: ModelAnatomyBounds;
  originalMaterials: Map<
    THREE.Material,
    {
      color: THREE.Color;
      map: THREE.Texture | null;
      emissive: THREE.Color;
      transparent: boolean;
      opacity: number;
      alphaTest: number;
      side: THREE.Side;
      roughness: number;
      metalness: number;
    }
  >;
}

export type UiThemePresetId =
  | 'cyber_neon'
  | 'crystal_clear'
  | 'obsidian_glass'
  | 'sakura_glow'
  | 'stealth_minimal';

export interface UiHudSettings {
  presetId: UiThemePresetId;
  textColor: string;
  accentColor: string;
  secondaryColor: string;
  textGlow: number;
  textShadowDepth: number;
  neonStrength: number;
  panelBgOpacity: number;
  panelBgColor: string;
  panelBlur: number;
  borderOpacity: number;
  panelRadius: number;
  hudScale: number;
  floatingPauseOpacity: number;
  neonPulseEnabled: boolean;
  neonPulseSpeed: number;
  showTopStats: boolean;
}
`;

export const SHADER_PACK_ENGINE_HOOK_TS = `import * as THREE from 'three';
import { LoadedMMDModel, ShaderId, ShaderParams } from '../types';
import {
  AdvancedRenderConfig,
  createDefaultAdvancedRenderConfig,
} from './AdvancedRenderConfig';
import {
  applyShaderPresetToModel,
  createGlobalShaderUniforms,
  DEFAULT_PER_SHADER_PARAMS,
  MMDShaderUniforms,
  syncAdvancedRenderUniforms,
} from './ShaderLibrary';

export interface ShaderBoundSlot {
  model: LoadedMMDModel;
  uniforms: MMDShaderUniforms;
}

/**
 * Standalone 3D Engine hook for the MMD Studio Shaders & Mobile Render Pipeline.
 * Binds model materials, syncs AdvancedRenderConfig (Skin SSS, Wet Coat, Dual-Lobe Hair,
 * Anime Toon/Outline), and keeps per-frame view-space lighting in sync for WebGL2/mobile GPUs.
 */
export class ShaderEngineController {
  shaderId: ShaderId = 'simple_anime';
  shaderParams: ShaderParams = { ...DEFAULT_PER_SHADER_PARAMS.simple_anime };
  advancedRender: AdvancedRenderConfig = createDefaultAdvancedRenderConfig();

  createUniforms(): MMDShaderUniforms {
    return createGlobalShaderUniforms();
  }

  applyShader(
    slots: ShaderBoundSlot[],
    keyLight: THREE.DirectionalLight,
    camera: THREE.Camera,
    id: ShaderId,
    params: ShaderParams,
    advanced: AdvancedRenderConfig = this.advancedRender
  ): void {
    this.shaderId = id;
    this.shaderParams = params;
    this.advancedRender = advanced;

    const azRad = THREE.MathUtils.degToRad(params.lightAzimuth);
    const elRad = THREE.MathUtils.degToRad(params.lightElevation ?? 42);
    const rHoriz = Math.cos(elRad) * 5.2;
    keyLight.position.set(
      Math.sin(azRad) * rHoriz,
      Math.max(0.6, Math.sin(elRad) * 5.8),
      Math.cos(azRad) * rHoriz
    );
    keyLight.color.set(params.keyLightTint || '#fff5ea');

    camera.updateMatrixWorld();
    camera.matrixWorldInverse.copy(camera.matrixWorld).invert();

    for (let i = 0; i < slots.length; i++) {
      const slot = slots[i];
      applyShaderPresetToModel(slot.model, id, params, slot.uniforms, advanced);
      syncAdvancedRenderUniforms(slot.uniforms, advanced, slot.model);
      slot.uniforms.uLightDirView.value
        .copy(slot.uniforms.uLightDir.value)
        .transformDirection(camera.matrixWorldInverse)
        .normalize();
    }
  }

  /**
   * Call once per animation frame before renderer.render(scene, camera)
   * so camera-space BRDF/SSS/toon lighting and animated CMOS noise stay in sync.
   */
  syncPerFrame(
    slots: ShaderBoundSlot[],
    camera: THREE.Camera,
    elapsedSeconds: number
  ): void {
    camera.updateMatrixWorld();
    camera.matrixWorldInverse.copy(camera.matrixWorld).invert();

    for (let i = 0; i < slots.length; i++) {
      const u = slots[i].uniforms;
      u.uTime.value = elapsedSeconds;
      u.uLightDirView.value
        .copy(u.uLightDir.value)
        .transformDirection(camera.matrixWorldInverse);
      if (u.uLightDirView.value.lengthSq() > 1e-6) {
        u.uLightDirView.value.normalize();
      } else {
        u.uLightDirView.value.set(0.4, 0.7, 0.6).normalize();
      }
    }
  }
}
`;

export const SHADER_PACK_CSS = `:root {
  --ui-text-color: #f4feff;
  --ui-accent-color: #18ffff;
  --ui-accent-rgb: 24, 255, 255;
  --ui-secondary-color: #ff4fd8;
  --ui-secondary-rgb: 255, 79, 216;
  --ui-text-shadow: 1;
}

.font-mono-tabular {
  font-variant-numeric: tabular-nums;
}

.neon-ui {
  color: var(--ui-text-color);
  text-shadow: 0 1px 0 rgba(0, 0, 0, calc(0.95 * min(1, var(--ui-text-shadow))));
}

.neon-cyan {
  color: var(--ui-accent-color);
  text-shadow: 0 1px 0 rgba(0, 0, 0, calc(0.95 * min(1, var(--ui-text-shadow))));
}

.neon-pink {
  color: var(--ui-secondary-color);
  text-shadow: 0 1px 0 rgba(0, 0, 0, calc(0.95 * min(1, var(--ui-text-shadow))));
}

.neon-amber {
  color: #ffe135;
  text-shadow: 0 1px 0 rgba(0, 0, 0, calc(0.95 * min(1, var(--ui-text-shadow))));
}

.neon-green {
  color: #00ffaa;
  text-shadow: 0 1px 0 rgba(0, 0, 0, calc(0.95 * min(1, var(--ui-text-shadow))));
}

.studio-hscroll {
  -ms-overflow-style: none;
  scrollbar-width: none;
}
.studio-hscroll::-webkit-scrollbar {
  display: none;
}
`;

export const SHADER_PACK_ASSETS_README = `Assets Note — [SHADERS] Feature Pack
====================================
Includes the Anime Glow shader mode:
1. Anime Glow (Vibrant Cel & Luminous Skin)

Model diffuse maps passed into createMMDShaderMaterial(..., map, ...) are
read dynamically from your loaded 3D model materials.
`;

export const SHADER_PACK_FEATURE_MANIFEST_MD = `# Feature Manifest — [SHADERS] Advanced MMD Rendering & Shader System

This package contains the latest Shader, Advanced Material Roles (Skin SSS, Wet Clearcoat, Dual-Lobe Hair, Anime Toon/Outline), Mobile PostFX, and Shaders UI from MMD Studio, extracted directly from the live workspace.

---

## 1. Exact Dependencies & NPM Packages

| Package | Purpose |
| --- | --- |
| \`three\` | WebGL2 renderer, \`MeshStandardMaterial\`, \`onBeforeCompile\` shader hooks, light & vector math |
| \`@types/three\` | TypeScript definitions for Three.js |
| \`react\` / \`react-dom\` | UI state & memoized shader editor panels |
| \`lucide-react\` | Icons used in \`ShadersTab\` and \`render/*\` panels |
| \`tailwindcss\` | Utility classes used by \`ShadersTab\` and \`SliderRow\` |

---

## 2. Exported Files & Roles

- \`src/mmd/ShaderLibrary.ts\`
  Core shader & material engine: Anime Glow preset (\`simple_anime\`), per-material role uniforms, dual-lobe hair, wrapped SSS skin, Fresnel wet clearcoat, MMD toon shading, HD outline overlay, and compiled program caching.
- \`src/mmd/AdvancedRenderConfig.ts\`
  Typed configuration & presets for Advanced Skin Shader, Wet Clearcoat, Dual-Lobe Anisotropic Hair, Anime Toon & Outline, Three-Point Lighting Rig, Mobile Post-Processing (\`fast_rgba8\` + \`mediump\` Kawase bloom/DOF/vignette/tonemapping), Quality Tiers, and Per-Material Slot Overrides.
- \`src/mmd/MobilePostFX.ts\`
  Phone-optimized dual-Kawase Bloom + Screen-space AO / Tone Mapping / Color Grading / Vignette post-processing passes (\`fast_rgba8\` default on mobile GPUs).
- \`src/mmd/ShaderEngineHook.ts\`
  Standalone Three.js controller (\`ShaderEngineController\`) uniting \`ShaderLibrary\` + \`AdvancedRenderConfig\`.
- \`src/components/dock/ShadersTab.tsx\` & \`src/components/dock/render/*.tsx\`
  React UI panels (\`SkinShaderPanel\`, \`WetCoatPanel\`, \`HairShaderPanel\`, \`ToonOutlinePanel\`, \`LightingRigPanel\`, \`MaterialSlotsPanel\`, \`ShaderPerfDocsPanel\`).
- \`src/components/dock/SliderRow.tsx\` & \`src/mmd/UiTheme.ts\`
  Touch-safe custom slider row and CSS variable theme syncing.
- \`src/types.ts\`
  Live workspace TypeScript definitions.
- \`docs/SHADER_ARCHITECTURE.md\`
  Mobile WebGL2 bottleneck guide, GPU budget notes, and shader architecture docs.

---

## 3. Hooking Into Your 3D Engine & UI

1. **Create Shared Uniforms & Materials when Loading a Mesh/Model**:
   \`\`\`ts
   const uniforms = createGlobalShaderUniforms();
   const mat = createMMDShaderMaterial(
     baseColor,
     diffuseMap,
     transparent,
     opacity,
     alphaTest,
     THREE.FrontSide,
     roughness,
     metalness,
     uniforms
   );
   \`\`\`

2. **Apply Shader Preset & Advanced Render Config**:
   Call \`shaderController.applyShader(slots, keyLight, camera, shaderId, params, advancedRender)\` whenever shader or material settings change.

3. **Sync Per-Frame Camera-Space Lighting**:
   Inside your \`requestAnimationFrame\` loop before \`renderer.render(scene, camera)\`, call:
   \`\`\`ts
   shaderController.syncPerFrame(slots, camera, elapsedSeconds);
   \`\`\`
`;
