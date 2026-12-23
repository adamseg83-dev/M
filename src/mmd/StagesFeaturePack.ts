export const STAGE_PACK_TYPES_TS = `import * as THREE from 'three';

export type StageBackdrop =
  | 'idol_concert'
  | 'cyberpunk_arena'
  | 'sakura_shrine'
  | 'obsidian'
  | 'studio_grid'
  | 'midnight_cyclorama'
  | 'transparent_dark'
  | 'vanilla_normal'
  | 'sakura_dream'
  | 'butterfly_fairy'
  | 'crystal_prism'
  | 'aurora_borealis'
  | 'sunset_idol'
  | 'midnight_galaxy'
  | 'nothing_at_all'
  | 'neon_light';

export type StageFloorPattern = 'clean' | 'grid' | 'hearts' | 'stars';

export interface StageProperties {
  floorAmbient: number;         // 0.03 to 0.55
  spotlightIntensity: number;   // 0.0 to 2.2
  neonGlow: number;             // 0.0 to 2.2
  skyBrightness: number;        // 0.0 to 2.0
  skyRotationSpeed: number;     // 0.0 to 2.0
  particleDensity: number;      // 0.0 to 1.0
  particleSpeed: number;        // 0.1 to 2.5
  particleSize: number;         // 0.4 to 2.4
  fogDensity: number;           // 0.0 to 1.5
  fogSpeed: number;             // 0.0 to 2.5
  stageScale: number;           // 0.75 to 1.35
  propsVisible: boolean;
  floorPattern: StageFloorPattern;
  customTintEnabled: boolean;
  customNeonColor: string;
  outlineGrooveEnabled: boolean;
  outlineGrooveSpeed: number;
  outlineGrooveDensity: number;
  outlineGrooveSize: number;
  outlineGrooveBloom: number;
  outlineGrooveFireMix: number;
}

export const DEFAULT_STAGE_PROPERTIES: StageProperties = {
  floorAmbient: 0.14,
  spotlightIntensity: 1.15,
  neonGlow: 1.0,
  skyBrightness: 1.0,
  skyRotationSpeed: 0.45,
  particleDensity: 1.0,
  particleSpeed: 1.0,
  particleSize: 1.0,
  fogDensity: 0.65,
  fogSpeed: 1.0,
  stageScale: 1.0,
  propsVisible: true,
  floorPattern: 'clean',
  customTintEnabled: false,
  customNeonColor: '#ff2e74',
  outlineGrooveEnabled: true,
  outlineGrooveSpeed: 1.0,
  outlineGrooveDensity: 1.0,
  outlineGrooveSize: 1.0,
  outlineGrooveBloom: 1.25,
  outlineGrooveFireMix: 0.72,
};

export type StageParticleType = 'love' | 'sakura' | 'ice' | 'fire' | 'star' | 'ember' | 'bubble';

export type StageFloorShape = 'square' | 'triangle' | 'circle' | 'hexagon' | 'octagon';

export type StageFloorType = 'office' | 'mosaic' | 'white' | 'grid' | 'mirror';

export type ModularStageVariant =
  | 'classic_room'
  | 'neon_catwalk'
  | 'halo_arena'
  | 'prism_shrine'
  | 'skydeck_monolith';

export interface StageThemeConfig {
  themeId: number;
  name: string;
  primaryColor: string;
  secondaryColor: string;
  floorColor: string;
  fogColor: string;
  particleType: StageParticleType;
  particleSize: number;
  particleSpeed: number;
  particleGlow: number;
}

export interface StageAdvancedConfig {
  stageMode?: 'kawaii360' | 'modular';
  modularVariant?: ModularStageVariant;
  kawaiiBackdrop?: StageBackdrop;
  kawaiiFloorFog?: boolean;
  kawaiiProperties?: StageProperties;
  floorEnabled: boolean;
  ceilingEnabled: boolean;
  wallEnabled: boolean;
  floorShape: StageFloorShape;
  floorType: StageFloorType;
  floorSize: number;
  wallHeight: number;
  ceilingHeight: number;
  wallOpacity: number;
  ceilingOpacity: number;
  reflectiveReflection: number;
  neonOutlines: boolean;
  outlineIntensity: number;
  grooveFog: boolean;
  fogDensity: number;
  themeIndex: number;
  customColorsEnabled: boolean;
  primaryColor: string;
  secondaryColor: string;
  floorColor: string;
  fogColor: string;
  particleTypeOverride: 'auto' | StageParticleType;
  particleSize: number;
  particleSpeed: number;
  particleGlow: number;
  particleCount: number;
}

export interface CrowdSilhouetteConfig {
  enabled: boolean;
  outlineNeonOnly: boolean;
  backgroundOpacity: number;
  count: number;
  cheerSpeed: number;
}

export type EffectTargetScope = 'scene' | 'model' | 'body_part' | 'stage_floor';

export type ExperimentalBodyPart = 'all' | 'chest' | 'ass' | 'thighs' | 'head';

export interface ExperimentalSettings {
  bloomEnabled: boolean;
  bloomIntensity: number;
  bloomRadius: number;
  bloomThreshold: number;
  bloomSoftKnee: number;
  bloomClamp: number;
  bloomSaturation: number;
  bloomScatterMix: number;
  bloomFloorReaction: number;
  bloomModelPreserve: number;
  bloomTintMix: number;
  bloomTint: string;
  bloomTarget: EffectTargetScope;
  bloomBodyPart?: ExperimentalBodyPart;
  motionBlurEnabled: boolean;
  motionBlurStrength: number;
  motionBlurTarget: EffectTargetScope;
  motionBlurBodyPart?: ExperimentalBodyPart;
  motionBlurModelReact: number;
  motionBlurCameraReact: number;
  motionBlurShutterAngle: number;
  motionBlurTrailBleed: number;
  motionBlurMaxRadius: number;
  motionBlurThreshold: number;
  motionBlurLimbFalloff: number;
  motionBlurTrailFade: number;
  motionBlurEdgeProtect: number;
  motionBlurSamples: number;
}

export interface ImportedStageAsset {
  name: string;
  kind: 'glb' | 'obj' | 'pmx';
  buffer: ArrayBuffer;
  textures: Map<string, THREE.Texture>;
}

export type UiThemePresetId =
  | 'obsidian_metallic'
  | 'titanium_chrome'
  | 'stealth_graphite'
  | 'platinum_ice'
  | 'carbon_matte'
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

export const STAGE_PACK_IMPORTER_TS = `import * as THREE from 'three';
import JSZip from 'jszip';
import type { ImportedStageAsset } from '../types';

const IMAGE_EXTS = new Set(['png', 'jpg', 'jpeg', 'webp', 'bmp']);

function extOf(name: string): string {
  const idx = name.lastIndexOf('.');
  return idx >= 0 ? name.slice(idx + 1).toLowerCase() : '';
}

function guessImageMime(ext: string): string {
  if (ext === 'png') return 'image/png';
  if (ext === 'webp') return 'image/webp';
  if (ext === 'bmp') return 'image/bmp';
  return 'image/jpeg';
}

async function decodeTexture(path: string, buffer: ArrayBuffer): Promise<THREE.Texture | null> {
  const ext = extOf(path);
  return new Promise((resolve) => {
    const blob = new Blob([buffer], { type: guessImageMime(ext) });
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      const tex = new THREE.Texture(img);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.generateMipmaps = true;
      tex.minFilter = THREE.LinearMipmapLinearFilter;
      tex.magFilter = THREE.LinearFilter;
      tex.needsUpdate = true;
      URL.revokeObjectURL(url);
      resolve(tex);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      resolve(null);
    };
    img.src = url;
  });
}

/**
 * Standalone custom 3D stage importer supporting .glb, .gltf, .obj, .pmx/.pmd, and .zip bundles.
 */
export async function processStageImportFiles(
  fileList: FileList | File[]
): Promise<ImportedStageAsset | null> {
  const files = Array.from(fileList);
  const rawImages: { path: string; buffer: ArrayBuffer }[] = [];
  let stageMesh: { name: string; kind: 'glb' | 'obj' | 'pmx'; buffer: ArrayBuffer } | null = null;

  for (const file of files) {
    const ext = extOf(file.name);
    if (ext === 'zip') {
      const zip = await JSZip.loadAsync(await file.arrayBuffer());
      const entries = Object.values(zip.files).filter((e) => !e.dir);
      for (const entry of entries) {
        const eExt = extOf(entry.name);
        if (!stageMesh && (eExt === 'glb' || eExt === 'gltf' || eExt === 'obj' || eExt === 'pmx' || eExt === 'pmd')) {
          const kind = eExt === 'glb' || eExt === 'gltf' ? 'glb' : eExt === 'obj' ? 'obj' : 'pmx';
          stageMesh = {
            name: entry.name.split('/').pop() || entry.name,
            kind,
            buffer: await entry.async('arraybuffer'),
          };
        } else if (IMAGE_EXTS.has(eExt)) {
          rawImages.push({
            path: entry.name.replace(/\\\\/g, '/').toLowerCase(),
            buffer: await entry.async('arraybuffer'),
          });
        }
      }
    } else if (!stageMesh && (ext === 'glb' || ext === 'gltf' || ext === 'obj' || ext === 'pmx' || ext === 'pmd')) {
      const kind = ext === 'glb' || ext === 'gltf' ? 'glb' : ext === 'obj' ? 'obj' : 'pmx';
      stageMesh = { name: file.name, kind, buffer: await file.arrayBuffer() };
    } else if (IMAGE_EXTS.has(ext)) {
      rawImages.push({
        path: file.name.replace(/\\\\/g, '/').toLowerCase(),
        buffer: await file.arrayBuffer(),
      });
    }
  }

  if (!stageMesh) return null;

  const textures = new Map<string, THREE.Texture>();
  await Promise.all(
    rawImages.map(async (img) => {
      const tex = await decodeTexture(img.path, img.buffer);
      if (tex) {
        textures.set(img.path, tex);
        const base = img.path.split('/').pop();
        if (base && !textures.has(base)) textures.set(base, tex);
      }
    })
  );

  return {
    name: stageMesh.name,
    kind: stageMesh.kind,
    buffer: stageMesh.buffer,
    textures,
  };
}
`;

export const STAGE_PACK_ENGINE_HOOK_TS = `import * as THREE from 'three';
import {
  CrowdSilhouetteConfig,
  DEFAULT_STAGE_PROPERTIES,
  ImportedStageAsset,
  StageAdvancedConfig,
  StageBackdrop,
} from '../types';
import { KawaiiStageEngine } from './KawaiiStageEngine';
import { StageBuilder } from './StageBuilder';
import { DEFAULT_CROWD_CONFIG, DEFAULT_STAGE_ADVANCED_CONFIG } from './StageThemes';

export interface DualStageControllerOptions {
  keyLight?: THREE.DirectionalLight;
  rimLight?: THREE.DirectionalLight;
  hemiLight?: THREE.HemisphereLight;
  gridHelper?: THREE.Object3D;
  isMobileDevice?: boolean;
  isSoftwareGl?: boolean;
  helioPerfMode?: boolean;
}

export interface DualStageFrameOptions {
  focusX?: number;
  focusZ?: number;
  impulseX?: number;
  impulseZ?: number;
  audioEnergy?: { bass: number; mid: number };
  isPlaying?: boolean;
}

/**
 * Standalone Dual Stage Controller unifying BOTH stage systems from MMD Studio:
 *  1) 360° Kawaii Stages (KawaiiStageEngine: 360° sky domes, gooseneck lamps, benches, outline fire groove)
 *  2) Modular Studio Stages (StageBuilder: 100 themes, polygon mirror floors, walls, ceilings, groove fog, crowd, custom 3D stages)
 */
export class DualStageEngineController {
  readonly kawaiiStage: KawaiiStageEngine;
  readonly stageBuilder: StageBuilder;

  private scene: THREE.Scene;
  private gridHelper?: THREE.Object3D;
  private isMobileDevice: boolean;
  private helioPerfMode: boolean;
  private modelLoadTier = 1;
  private fogEnabled = true;
  private showGrid = false;
  private currentBackdrop: StageBackdrop = 'vanilla_normal';
  private stageConfig: StageAdvancedConfig = { ...DEFAULT_STAGE_ADVANCED_CONFIG };
  private crowdConfig: CrowdSilhouetteConfig = { ...DEFAULT_CROWD_CONFIG };

  constructor(
    scene: THREE.Scene,
    renderer: THREE.WebGLRenderer,
    options: DualStageControllerOptions = {}
  ) {
    this.scene = scene;
    this.gridHelper = options.gridHelper;
    this.isMobileDevice = Boolean(options.isMobileDevice);
    this.helioPerfMode = Boolean(options.helioPerfMode);

    this.stageBuilder = new StageBuilder(Boolean(options.isSoftwareGl), this.isMobileDevice);
    this.scene.add(this.stageBuilder.stageGroup);

    this.kawaiiStage = new KawaiiStageEngine(scene, renderer, {
      keyLight: options.keyLight,
      rimLight: options.rimLight,
      hemiLight: options.hemiLight,
      isMobileDevice: this.isMobileDevice,
      isSoftwareGl: Boolean(options.isSoftwareGl),
      active: true,
      helioPerfMode: this.helioPerfMode,
    });

    this.syncEngines(true);
  }

  private applyModularBackdrop(backdrop: StageBackdrop): void {
    if (backdrop === 'transparent_dark' || backdrop === 'nothing_at_all') {
      this.scene.background = new THREE.Color(0x0b0d12);
      this.scene.fog = null;
      this.stageBuilder.stageGroup.visible = false;
      if (this.gridHelper) this.gridHelper.visible = false;
    } else if (backdrop === 'midnight_cyclorama' || backdrop === 'midnight_galaxy') {
      this.scene.background = new THREE.Color(0x060913);
      this.scene.fog = this.fogEnabled ? new THREE.FogExp2(0x060913, 0.05) : null;
      this.stageBuilder.stageGroup.visible = true;
      if (this.gridHelper) this.gridHelper.visible = false;
    } else if (backdrop === 'idol_concert' || backdrop === 'sunset_idol') {
      this.scene.background = new THREE.Color(0x160824);
      this.scene.fog = this.fogEnabled ? new THREE.FogExp2(0x1a092e, 0.042) : null;
      this.stageBuilder.stageGroup.visible = true;
      if (this.gridHelper) this.gridHelper.visible = this.showGrid;
    } else if (backdrop === 'cyberpunk_arena' || backdrop === 'neon_light' || backdrop === 'aurora_borealis') {
      this.scene.background = new THREE.Color(0x03111c);
      this.scene.fog = this.fogEnabled ? new THREE.FogExp2(0x041624, 0.045) : null;
      this.stageBuilder.stageGroup.visible = true;
      if (this.gridHelper) this.gridHelper.visible = this.showGrid;
    } else if (backdrop === 'sakura_shrine' || backdrop === 'sakura_dream' || backdrop === 'butterfly_fairy') {
      this.scene.background = new THREE.Color(0x21101d);
      this.scene.fog = this.fogEnabled ? new THREE.FogExp2(0x281322, 0.038) : null;
      this.stageBuilder.stageGroup.visible = true;
      if (this.gridHelper) this.gridHelper.visible = this.showGrid;
    } else {
      this.scene.background = new THREE.Color(0x0d1018);
      this.scene.fog = this.fogEnabled ? new THREE.FogExp2(0x0d1018, 0.045) : null;
      this.stageBuilder.stageGroup.visible = true;
      if (this.gridHelper) this.gridHelper.visible = this.showGrid;
    }
  }

  private syncEngines(forceBackdropRefresh = false): void {
    const isKawaii = (this.stageConfig.stageMode ?? 'kawaii360') === 'kawaii360';
    this.kawaiiStage.setHelioPerfMode(this.helioPerfMode);
    this.kawaiiStage.setModelLoadTier(this.modelLoadTier);
    this.kawaiiStage.setSceneFogEnabled(this.fogEnabled);
    this.kawaiiStage.setStageFloorFog(this.stageConfig.kawaiiFloorFog ?? true);

    if (isKawaii) {
      this.stageBuilder.stageGroup.visible = false;
      if (this.gridHelper) this.gridHelper.visible = false;
      const targetBackdrop = this.stageConfig.kawaiiBackdrop ?? 'vanilla_normal';
      const normalized = this.kawaiiStage.normalizeBackdrop(targetBackdrop);
      if (
        forceBackdropRefresh ||
        this.kawaiiStage.currentBackdrop !== normalized ||
        (!this.kawaiiStage.getStageGroup().visible && normalized !== 'nothing_at_all')
      ) {
        this.kawaiiStage.setActive(true);
        this.kawaiiStage.setBackdrop(normalized);
      } else {
        this.kawaiiStage.setActive(true);
      }
      this.kawaiiStage.setStageProperties(this.stageConfig.kawaiiProperties ?? DEFAULT_STAGE_PROPERTIES);
    } else {
      this.kawaiiStage.setActive(false);
      this.stageBuilder.applyConfig(
        this.stageConfig,
        this.crowdConfig,
        this.helioPerfMode,
        this.modelLoadTier
      );
      this.applyModularBackdrop(this.currentBackdrop);
    }
  }

  setStageConfig(cfg: StageAdvancedConfig): void {
    const prevMode = this.stageConfig.stageMode ?? 'kawaii360';
    const prevKawaiiBg = this.stageConfig.kawaiiBackdrop ?? 'vanilla_normal';
    this.stageConfig = { ...cfg };
    const nextMode = this.stageConfig.stageMode ?? 'kawaii360';
    const nextKawaiiBg = this.stageConfig.kawaiiBackdrop ?? 'vanilla_normal';
    this.syncEngines(prevMode !== nextMode || prevKawaiiBg !== nextKawaiiBg);
  }

  setCrowdConfig(crowd: CrowdSilhouetteConfig): void {
    this.crowdConfig = { ...crowd };
    this.stageBuilder.applyConfig(
      this.stageConfig,
      this.crowdConfig,
      this.helioPerfMode,
      this.modelLoadTier
    );
  }

  setBackdrop(backdrop: StageBackdrop): void {
    this.currentBackdrop = backdrop;
    if ((this.stageConfig.stageMode ?? 'kawaii360') === 'kawaii360') {
      this.stageConfig = {
        ...this.stageConfig,
        kawaiiBackdrop: backdrop,
      };
      this.syncEngines(true);
      return;
    }
    this.applyModularBackdrop(backdrop);
  }

  setFogEnabled(enabled: boolean): void {
    this.fogEnabled = enabled;
    if ((this.stageConfig.stageMode ?? 'kawaii360') === 'kawaii360') {
      this.kawaiiStage.setSceneFogEnabled(enabled);
    } else {
      this.applyModularBackdrop(this.currentBackdrop);
    }
  }

  setShowGrid(show: boolean): void {
    this.showGrid = show;
    if ((this.stageConfig.stageMode ?? 'kawaii360') === 'kawaii360') {
      if (this.gridHelper) this.gridHelper.visible = false;
      return;
    }
    this.applyModularBackdrop(this.currentBackdrop);
  }

  setModelLoadTier(visibleModelCount: number): void {
    this.modelLoadTier = Math.max(1, visibleModelCount);
    this.syncEngines(false);
  }

  async loadImportedStageAsset(
    asset: ImportedStageAsset,
    pmxStageParser?: (asset: ImportedStageAsset) => THREE.Object3D
  ): Promise<string> {
    return this.stageBuilder.loadImportedStage(asset, pmxStageParser);
  }

  clearImportedStageProp(): void {
    this.stageBuilder.clearImportedStage();
  }

  /**
   * Call once per animation frame before renderer.render(scene, camera).
   */
  update(dt: number, nowSec: number, options: DualStageFrameOptions = {}): void {
    if ((this.stageConfig.stageMode ?? 'kawaii360') === 'kawaii360') {
      this.kawaiiStage.update(dt, {
        focusX: options.focusX ?? 0,
        focusZ: options.focusZ ?? 0,
        impulseX: options.impulseX,
        impulseZ: options.impulseZ,
      });
    } else {
      this.stageBuilder.updateFrame(
        dt,
        nowSec,
        this.stageConfig,
        this.crowdConfig,
        options.audioEnergy ?? { bass: 0, mid: 0 },
        options.isPlaying ?? true,
        this.helioPerfMode,
        this.modelLoadTier
      );
    }
  }

  dispose(): void {
    this.scene.remove(this.stageBuilder.stageGroup);
    this.stageBuilder.dispose();
    this.kawaiiStage.dispose();
  }
}
`;

export const STAGE_PACK_CSS = `:root {
  --ui-text-color: #f4f6f9;
  --ui-accent-color: #ffffff;
  --ui-accent-rgb: 255, 255, 255;
  --ui-secondary-color: #d4d4d8;
  --ui-secondary-rgb: 212, 212, 216;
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
  color: #e4e4e7;
  text-shadow: 0 1px 0 rgba(0, 0, 0, calc(0.95 * min(1, var(--ui-text-shadow))));
}

.neon-green {
  color: #f4f4f5;
  text-shadow: 0 1px 0 rgba(0, 0, 0, calc(0.95 * min(1, var(--ui-text-shadow))));
}

.metallic-title-plate {
  display: inline-flex;
  align-items: center;
  gap: 0.375rem;
  padding: 3px 8px;
  border-radius: 6px;
  background: linear-gradient(180deg, rgba(46, 51, 61, 0.96) 0%, rgba(15, 17, 22, 0.98) 52%, rgba(8, 9, 12, 0.99) 100%);
  border: 1px solid rgba(255, 255, 255, 0.28);
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.22), 0 2px 6px rgba(0, 0, 0, 0.55);
  color: #ffffff;
}

.studio-hscroll {
  -ms-overflow-style: none;
  scrollbar-width: none;
}
.studio-hscroll::-webkit-scrollbar {
  display: none;
}

@keyframes packSliderGlow {
  0%, 100% {
    box-shadow: 0 0 6px rgba(255, 255, 255, 0.85), 0 0 12px rgba(255, 255, 255, 0.45);
  }
  50% {
    box-shadow: 0 0 10px rgba(255, 255, 255, 1), 0 0 18px rgba(220, 232, 255, 0.8);
  }
}

input[type='range'].studio-slider {
  -webkit-appearance: none;
  appearance: none;
  height: 4px;
  border-radius: 999px;
  background: rgba(12, 14, 18, 0.95);
  border: 1px solid rgba(255, 255, 255, 0.35);
  outline: none;
  touch-action: pan-y;
}

input[type='range'].studio-slider:disabled {
  pointer-events: none;
  opacity: 0.55;
}

input[type='range'].studio-slider::-webkit-slider-thumb {
  -webkit-appearance: none;
  appearance: none;
  width: 14px;
  height: 14px;
  border-radius: 50%;
  background: radial-gradient(circle at 32% 30%, #ffffff 0%, #d4d4d8 68%, #71717a 100%);
  border: 1.5px solid #ffffff;
  cursor: pointer;
  animation: packSliderGlow 2s ease-in-out infinite;
}

input[type='range'].studio-slider.rose {
  border-color: rgba(228, 228, 231, 0.4);
}

input[type='range'].studio-slider.rose::-webkit-slider-thumb {
  background: radial-gradient(circle at 32% 30%, #ffffff 0%, #e4e4e7 68%, #71717a 100%);
}
`;

export const STAGE_PACK_ASSETS_README = `Assets Note — [STAGES] Dual Feature Pack (360° Kawaii & Modular)
==================================================================
Included in src/assets/images/:
- love_neon_outline_1796182713274.jpg
- sakura_neon_outline_1796183022130.jpg
- butterfly_neon_outline_1796183023208.jpg
- crystal_bow_outline_1796183024434.jpg
- girly_sparkle_glint_1796182713800.jpg
- neon_flame_ribbon_1796354250958.jpg
- neon_fire_orb_1796354251223.jpg

How they are used:
- KawaiiStageEngine.ts imports these 7 textures via standard Vite asset imports,
  chroma-keys their black backgrounds onto mipmapped CanvasTextures on load,
  and renders procedural fallback seeds on Frame 0 before image decode completes.
- StageBuilder.ts generates all 100 Modular Studio themes, floor patterns
  (office, mosaic, white, grid, mirror), rising twinkle sprites, groove fog,
  and 2.5D crowd silhouettes procedurally via CanvasTexture + GLSL shaders.
`;

export const STAGE_PACK_FEATURE_MANIFEST_MD = `# Feature Manifest — [STAGES] Dual Standalone Feature Pack (360° Kawaii + Modular + PMX/.x/StageVMD)

This package contains **both** stage engines, PMX / DirectX (.x) stage loaders, Stage VMD morph/light support, and the Stages UI from MMD Studio, extracted directly from the live workspace:
1. **360° Kawaii Stages (\`KawaiiStageEngine\`)** — 10 panoramic 360° sky-dome themes, gooseneck neon road lamps, idol lounge benches, animated outline groove fire & comet orbs, spotlight floor shader, and drifting ground mist.
2. **Modular Studio Stages (\`StageBuilder\` + \`StageThemes\`)** — 100 golden-angle generated stage themes, 5 polygon floor shapes, 5 floor materials (including planar \`Reflector\` mirror floor), customizable walls & ceilings, rising twinkle particles, 2.5D cheering crowd silhouettes, Stage AutoLuminous HDR bloom, and custom 3D stage prop import (\`.glb\`, \`.gltf\`, \`.obj\`, \`.pmx\`, \`.pmd\`, \`.x\`, \`.zip\`).

---

## 1. Exact Dependencies & NPM Packages

| Package | Version | Purpose |
| --- | --- | --- |
| \`three\` | \`^0.187.0\` | WebGL meshes, \`Reflector\`, \`GLTFLoader\`, \`OBJLoader\`, \`ShaderMaterial\`, \`InstancedMesh\` |
| \`@types/three\` | \`^0.187.0\` | TypeScript definitions for Three.js |
| \`jszip\` | \`^3.10.2\` | Extracts \`.zip\` archives in \`StageImporter.ts\` for custom 3D stage props & textures |
| \`@types/jszip\` | \`^3.4.0\` | TypeScript definitions for JSZip (optional, typed in \`jszip\`) |
| \`react\` | \`^19.0.1\` | UI state & memoized \`<StagesTab />\` editor panel |
| \`react-dom\` | \`^19.0.1\` | React DOM bindings |
| \`lucide-react\` | \`^0.546.0\` | Icons used in \`StagesTab\` and \`SliderRow\` |
| \`tailwindcss\` | \`^4.3.3\` | Utility classes used in \`StagesTab\` and \`SliderRow\` |

---

## 2. Exported Files & Roles

- \`src/mmd/KawaiiStageEngine.ts\` — 360° Kawaii panoramic stage engine (10 themes + sky dome + outline groove).
- \`src/mmd/StageDecorGeometry.ts\` — Procedural gooseneck lamps, neon benches, and comet spline geometry.
- \`src/mmd/StageBuilder.ts\` — Modular Studio stage engine (100 themes, mirror floors, crowd, PMX/.x/GLB/OBJ stage props, Stage VMD + morphs).
- \`src/mmd/StageThemes.ts\` — 100 \`ALL_STAGE_THEMES\` presets + \`DEFAULT_STAGE_ADVANCED_CONFIG\` & \`DEFAULT_STAGE_AUTO_LUMINOUS_CONFIG\`.
- \`src/mmd/PMXParser.ts\`, \`src/mmd/DirectXLoader.ts\`, \`src/mmd/VMDParser.ts\`, \`src/mmd/AutoTranslator.ts\` — Live parsers for custom \`.pmx\`/\`.x\` stages & Stage VMD animation.
- \`src/mmd/ShaderLibrary.ts\` & \`src/mmd/AdvancedRenderConfig.ts\` — Stage AutoLuminous shaders and material slot config.
- \`src/mmd/StageEngineHook.ts\` — Standalone \`DualStageEngineController\`.
- \`src/mmd/StageImporter.ts\` — Standalone \`processStageImportFiles\` for \`.glb\`, \`.gltf\`, \`.obj\`, \`.pmx\`, \`.zip\`.
- \`src/components/dock/StagesTab.tsx\`, \`SliderRow.tsx\`, \`UiTheme.ts\` — Live UI components.
- \`src/types.ts\` — Live workspace TypeScript interfaces.
- \`src/assets/images/*.jpg\` — All 7 neon outline/particle textures bundled with \`KawaiiStageEngine\`.

---

## 3. State & Props Expected

### App / Engine State
\`\`\`ts
const [stageConfig, setStageConfig] = useState<StageAdvancedConfig>(
  () => ({ ...DEFAULT_STAGE_ADVANCED_CONFIG })
);
const [importedStageName, setImportedStageName] = useState<string | null>(null);
const [locked, setLocked] = useState(false);
\`\`\`

### \`<StagesTab />\` Props (\`StagesTabProps\`)
- \`config: StageAdvancedConfig\` — Unified state holding \`stageMode: 'kawaii360' | 'modular'\` plus settings for both engines.
- \`onChange: (next: StageAdvancedConfig) => void\`
- \`locked: boolean\` & \`onToggleLock: () => void\`
- \`importedStageName: string | null\`
- \`onUploadStageFiles: (files: FileList | File[]) => void\`
- \`onClearStageProp: () => void\`

---

## 4. Hooking Into Your 3D Engine & UI

1. **Create the Unified Stage Controller**:
   \`\`\`ts
   const stageController = new DualStageEngineController(scene, renderer, {
     keyLight,
     rimLight,
     hemiLight,
     isMobileDevice: /Android|iPhone|iPad/i.test(navigator.userAgent),
   });
   \`\`\`

2. **Sync UI State & Custom 3D Stage Imports**:
   \`\`\`ts
   useEffect(() => {
     stageController.setStageConfig(stageConfig);
   }, [stageConfig]);

   async function handleUploadStageFiles(files: FileList | File[]) {
     const asset = await processStageImportFiles(files);
     if (!asset) return;
     const label = await stageController.loadImportedStageAsset(asset);
     setImportedStageName(label);
   }
   \`\`\`

3. **Animate Every Frame**:
   Inside your \`requestAnimationFrame\` loop before \`renderer.render(scene, camera)\`, call:
   \`\`\`ts
   stageController.update(dtSeconds, elapsedSeconds, {
     focusX: activeCharacterX,
     focusZ: activeCharacterZ,
     audioEnergy: { bass, mid },
     isPlaying,
   });
   \`\`\`

4. **Mount the UI Panel**:
   Import \`./styles/stage-ui.css\` alongside Tailwind CSS and render \`<StagesTab ... />\`.
`;

/**
 * Adapts live src/mmd/StageBuilder.ts so its AssetImporter type reference resolves to ./StageImporter
 * inside the standalone Stages Feature Pack while keeping PMX, DirectX (.x), VMD, and StageAutoLuminous intact.
 */
export function adaptStageBuilderForPack(rawSource: string): string {
  return rawSource.replace(
    /import\s+type\s*\{\s*ImportedStageAsset\s*\}\s*from\s*'\.\/AssetImporter';/g,
    `import type { ImportedStageAsset } from './StageImporter';`
  );
}
