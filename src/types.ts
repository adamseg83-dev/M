import * as THREE from 'three';
import type {
  AdvancedRenderConfig,
  MaterialRole,
  MaterialSlotOverride,
} from './mmd/AdvancedRenderConfig';

export type ShaderId = 'unified_mmd' | 'wet_clearcoat';

export type MatCapStyle =
  | 'soft_studio'
  | 'anime_pearl'
  | 'satin_silk'
  | 'metallic_chrome'
  | 'model_sphere';

export interface ShaderPresetInfo {
  id: ShaderId;
  name: string;
  badge: string;
  summary: string;
  swatch: string;
  realistic?: boolean;
}

export interface ShaderParams {
  // Shared Studio Lighting & Color Controls
  saturation: number;
  contrast: number;
  lightAzimuth: number;
  lightElevation: number;     // 10 to 85 degrees light height
  keyLightTint: string;       // Hex tint for key studio light
  rimIntensity: number;
  glossiness: number;
  specularIntensity: number;
  aoStrength: number;         // 0.0 to 1.5 micro-cavity ambient occlusion
  exposure: number;           // 0.50 to 1.65 linear HDR exposure

  // Unified Skin (8 controls)
  skinSss: number;            // 0.0 to 1.8 dermal subsurface scattering
  skinWet: number;            // 0.0 to 1.5 wet skin / sweat droplets & damp sheen
  skinClearcoat: number;      // 0.0 to 1.5 dielectric clearcoat reflection
  skinSpecular: number;       // 0.0 to 1.8 skin specular intensity
  skinRoughness: number;      // 0.12 to 0.92 skin roughness
  skinMicroNormal: number;    // 0.0 to 1.5 micro-pore normal detail
  skinTranslucency: number;   // 0.0 to 1.5 backlight skin translucency
  skinToneTint: string;       // Hex tint for skin tone / albedo control
  skinToneStrength: number;   // 0.0 to 1.0 skin tone tint mix

  // Unified Hair (5 controls)
  hairAnisotropy: number;     // 0.0 to 1.6 dual-lobe anisotropic strand highlight
  hairSpecular: number;       // 0.0 to 1.8 hair specular intensity
  hairRoughness: number;      // 0.08 to 0.75 hair roughness
  hairRim: number;            // 0.0 to 1.5 hair rim lighting (default 0.0)
  hairStrandDetail: number;   // 0.0 to 1.5 hair strand normal detail

  // Unified Fabric / Cloth (5 controls)
  fabricPbr: number;          // 0.0 to 1.5 cloth PBR reflection & energy conservation
  fabricSheen: number;        // 0.0 to 1.2 albedo-tinted velvety fabric sheen
  fabricNormalDetail: number; // 0.0 to 1.5 woven cloth micro-normal detail
  fabricTranslucency: number; // 0.0 to 1.2 thin-cloth backlight translucency
  fabricRoughness: number;    // 0.14 to 0.95 fabric roughness

  // Unified Cel Shading, Toon Shadow, MatCap & Smooth Inverted-Hull Outline
  celShading: number;         // 0.0 to 1.0 cel shading blend (0 = smooth PBR, 1 = crisp cel)
  celBands: number;           // 2 to 6 cel quantization bands
  toonShadowStrength: number; // 0.0 to 1.0 toon shadow depth
  toonShadowSoftness: number; // 0.02 to 0.45 toon shadow terminator feather
  toonShadowColor: string;    // Hex tint for toon shadow color
  matcapStrength: number;     // 0.0 to 1.0 MatCap blend strength (default 0.0)
  matcapStyle: MatCapStyle;   // Procedural MatCap style or model sphere texture
  outlineEnabled: boolean;    // Smooth inverted-hull BackSide outline toggle
  outlineWidth: number;       // 0.1 to 2.5 outline extrusion width
  outlineOpacity: number;     // 0.1 to 1.0 outline opacity
  outlineSoftness: number;    // 0.0 to 1.0 outline grazing edge feather
  outlineColor: string;       // Hex tint for outline ink

  // Legacy compatibility fields (retained for older saved presets / non-shader modules)
  matteVelvet: number;
  matteMicroGrain: number;
  matteScatter: number;
  sssStrength: number;
  metallic: number;
  dlssSharpness: number;
  dlssClarity: number;
  metalAnisotropy: number;
  metalChromeDepth: number;
  animeSkinGlow: number;
  animeSkinWarmth: number;
  animeSkinHighlight: number;
  animeColorPop: number;
  animeShadowSaturation: number;
  animeShadowBrightness: number;
  animeCelSharpness: number;
  animeOutlineWidth: number;
  animeOutlineSoftness: number;
  animeOutlineTint: string;
  animeHairSpecular: number;
  animeRimGlow: number;
  sweatDropletDensity?: number;
  sweatDropletScale?: number;
  sweatDropletRelief?: number;
  sweatSeeThroughRefract?: number;
  sweatFlowAmount?: number;
  sweatFlowSpeed?: number;
  sweatFlowScale?: number;
  sweatCoatGloss?: number;
  sweatSkinDampness?: number;
  sweatSkinSss?: number;
  sweatClothBleed?: number;
  sweatTintColor?: string;
  clearcoat?: number;
}

export type ZZZPresetId =
  | 'zzz_signature'
  | 'soft_bouncy'
  | 'athletic_tight'
  | 'heavy_gelatin'
  | 'turnaround_max';

export type SecondJigglePresetId =
  | 'silk_smooth'
  | 'ultra_jelly'
  | 'anime_bounce'
  | 'heavy_realism'
  | 'dancer_tight';

export type UnifiedPresetId = ZZZPresetId | SecondJigglePresetId;

export type ZZZPartKey =
  | 'boobs'
  | 'ass'
  | 'thighs'
  | 'belly'
  | 'tail'
  | 'hair'
  | 'skirt'
  | 'arms'
  | 'head';

export interface ZZZPartOverride {
  enabled: boolean;
  intensity: number; // 0.20 to 2.00 per-zone multiplier
  locked?: boolean;
}

export type JigglePartToggles = Record<ZZZPartKey, ZZZPartOverride>;

export type TapJiggleZone =
  | 'chest_l'
  | 'chest_r'
  | 'chest'
  | 'ass_l'
  | 'ass_r'
  | 'hips'
  | 'thigh_l'
  | 'thigh_r'
  | 'belly'
  | 'arm_l'
  | 'arm_r'
  | 'head'
  | 'hair'
  | 'skirt'
  | 'tail'
  | 'all';

export type PhysicsEngineMode = 'unified' | 'zzz_120fps' | 'softbody_50';

export type Wiggle2PresetId =
  | 'blender_jelly_silk'
  | 'wiggle2_studio_cloth'
  | 'anime_hair_tail_pro'
  | 'heavy_soft_real'
  | 'snappy_idol_pro';

export interface Wiggle2PhysicsConfig {
  enabled: boolean;
  presetId: Wiggle2PresetId;
  // 1. Wiggle 2 Global Solver & Dynamics
  masterStrength: number;
  substepCount: number;
  velocityCoupling: number;
  angularWhip: number;
  boneStretch: number;
  gravityScale: number;
  windForce: number;
  windTurbulence: number;
  maxDeflection: number;
  // 2. Blender Jelly Boob & Jelly Ass Soft-Body
  boobStiffness: number;
  boobDamping: number;
  boobMass: number;
  boobGravitySag: number;
  boobBounceGain: number;
  boobJellyRipple: number;
  boobSquashStretch: number;
  boobLateralSway: number;
  boobCleavagePull: number;
  boobPhaseLag: number;
  boobColliderCushion: number;
  assStiffness: number;
  assDamping: number;
  assMass: number;
  assBounceGain: number;
  assStepImpact: number;
  assJellyRipple: number;
  assSpreadX: number;
  assColliderCushion: number;
  // 3. Thighs, Belly & Independent Breathing
  thighJellySoftness: number;
  thighStepRipple: number;
  thighVolumeBulge: number;
  bellyJiggle: number;
  breathingEnabled: boolean;
  breathDepth: number;
  breathRate: number;
  // 4. Blender Cloth & Skirt XPBD Simulation
  skirtStiffness: number;
  skirtDamping: number;
  skirtWeftTension: number;
  skirtBendResistance: number;
  skirtAirDrag: number;
  skirtCentrifugalFlare: number;
  skirtGravity: number;
  skirtLegCollision: number;
  // 5. Blender Production Hair Physics
  hairRootStiffness: number;
  hairTipSoftness: number;
  hairDamping: number;
  hairMass: number;
  hairAirDrag: number;
  hairWaveCoupling: number;
  hairFlutterCurl: number;
  hairColliderCushion: number;
  // 6. Blender Wiggle 2 Tail & Accessories
  tailStiffness: number;
  tailDamping: number;
  tailMass: number;
  tailGravity: number;
  tailWhipCoupling: number;
  tailStretch: number;
  armFollowThrough: number;
  headFollowThrough: number;
  // 7. Touch & Camera Swipe
  touchPokePower: number;
  cameraSwipeInertia: number;
  parts: JigglePartToggles;
}

export interface Wiggle2CustomPreset {
  id: string;
  name: string;
  basedOn: Wiggle2PresetId;
  config: Wiggle2PhysicsConfig;
  createdAt: number;
}

export interface UnifiedJiggleConfig {
  enabled: boolean;
  presetId: UnifiedPresetId;
  // Group 1: Core Solver, Motion Rails & Recoil (11 properties)
  masterStrength: number;
  baseFrequency: number;
  dampingRatio: number;
  linearSensitivity: number;
  angularSensitivity: number;
  transientPunch: number;
  substepPrecision: number;
  maxDisplacement: number;
  chestRecoil: number;
  gluteRecoil: number;
  centrifugalWhip: number;
  // Group 2: Anisotropy & Volume-Preserving Tissue Mechanics (7 properties)
  verticalStiffnessRatio: number;
  horizontalStiffnessRatio: number;
  depthStiffnessRatio: number;
  squashStretchGain: number;
  poissonVolumeBulge: number;
  gravityWeight: number;
  reboundAsymmetry: number;
  // Group 3: Chest / Bust Multi-Axis, Phase & Ripple (8 properties)
  chestBounce: number;
  chestDamping: number;
  chestSwayLateral: number;
  chestCleavagePinch: number;
  chestUpwardLiftBias: number;
  chestPhaseOffset: number;
  chestRippleAmp: number;
  chestRippleFreq: number;
  // Group 4: Glutes / Hips / Pelvis Coupling (8 properties)
  gluteBounce: number;
  gluteDamping: number;
  gluteSpreadX: number;
  gluteStepImpact: number;
  gluteRippleAmp: number;
  pelvisCounterSway: number;
  waistTwistInertia: number;
  gluteGravityPull: number;
  // Group 5: Thighs & Belly Breathing / Core (7 properties)
  thighSoftness: number;
  thighStepShock: number;
  thighVolumeBulge: number;
  bellyJiggle: number;
  breathingEnabled: boolean;
  bellyBreathDepth: number;
  bellyBreathRate: number;
  // Group 6: Hair, Skirt, Tail, Sleeves & Head Follow-Through (8 properties)
  hairFlow: number;
  hairChainLag: number;
  hairAirDrag: number;
  tailBounce: number;
  skirtFlare: number;
  skirtCentrifugal: number;
  armFollowThrough: number;
  headFollowThrough: number;
  // Group 7: Jelly Overhaul, Colliders, Environment & Touch Forces (8 properties)
  jellyElasticity: number;
  jellyFluidity: number;
  chestColliderCushion: number;
  hipColliderCushion: number;
  skirtLegCollision: number;
  windTurbulence: number;
  touchPokePower: number;
  cameraSwipeInertia: number;
  // Per-Part Enable + Intensity Overrides
  parts: JigglePartToggles;
}

export interface UnifiedCustomPreset {
  id: string;
  name: string;
  basedOn: UnifiedPresetId;
  config: UnifiedJiggleConfig;
  createdAt: number;
}

export interface ZZZPhysicsConfig {
  enabled: boolean;
  presetId: ZZZPresetId;
  stiffness?: number;
  damping?: number;
  inertia?: number;
  impactSnap?: number;
  railClamp?: number;
  chestRecoil?: number;
  gluteRecoil?: number;
  centrifugalWhip?: number;
  squashStretch?: number;
  volumePreserve?: number;
  gravitySag?: number;
  softnessWave?: number;
  chestBounce?: number;
  gluteBounce?: number;
  thighWave?: number;
  bellySquish?: number;
  hairFlow?: number;
  skirtFlare?: number;
  colliderMargin?: number;
  windGust?: number;
  parts?: Partial<JigglePartToggles>;
}

export interface SecondJiggleConfig extends Partial<Omit<UnifiedJiggleConfig, 'presetId' | 'parts'>> {
  enabled?: boolean;
  presetId?: SecondJigglePresetId;
  parts?: Partial<JigglePartToggles>;
}

export interface PhysicsFrameTelemetry {
  hScale: number;
  chestDispNorm: number;
  chestVelZ: number;
  chestVelY: number;
  chestClipDepth: number;
  gluteDispNorm: number;
  gluteVelZ: number;
  gluteVelY: number;
  gluteClipDepth: number;
  thighDispNorm: number;
  bellyDispNorm: number;
  hairDeflectRad: number;
  skirtDeflectRad: number;
  skirtLegClipRatio: number;
  armHeadDeflectRad: number;
  anchorSpeedNorm: number;
  hipKineticNorm: number;
  stepShockNorm: number;
  torsoYawRate: number;
  torsoPitchAngle: number;
  pelvisHeightNorm: number;
}

export type PhysicsAnalysisStatus = 'idle' | 'analyzing' | 'completed';
export type ZoneMotionVerdict = 'weak' | 'balanced' | 'strong' | 'clipping' | 'jitter';

export interface PhysicsAnalysisLiveSnapshot {
  status: PhysicsAnalysisStatus;
  elapsedSec: number;
  targetDurationSec: number;
  progressPct: number;
  sampleCount: number;
  activeDanceSec: number;
  poseDiversityPct: number;
  clippingEvents: number;
  chestVerdict: ZoneMotionVerdict;
  gluteVerdict: ZoneMotionVerdict;
  skirtVerdict: ZoneMotionVerdict;
  stabilityScore: number;
}

export interface PhysicsAnalysisResult {
  completedAt: number;
  elapsedSec: number;
  sampleCount: number;
  activeDanceSec: number;
  poseDiversityPct: number;
  clippingEvents: number;
  chestClipRate: number;
  gluteClipRate: number;
  skirtClipRate: number;
  chestVerdict: ZoneMotionVerdict;
  gluteVerdict: ZoneMotionVerdict;
  skirtVerdict: ZoneMotionVerdict;
  calibratedPhysics: UnifiedJiggleConfig;
  headline: string;
  summary: string;
  adjustments: string[];
}

export type BhhUnifiedPresetId =
  | 'natural_balance'
  | 'soft_heavy'
  | 'lively_bounce'
  | 'firm_dance';

export type BhhPartKey =
  | 'boobs'
  | 'ass'
  | 'thighs'
  | 'belly'
  | 'hair'
  | 'skirt'
  | 'arms'
  | 'head';

export interface BhhUnifiedJiggleConfig {
  enabled: boolean;
  presetId: BhhUnifiedPresetId;
  // Blender-Pure Realistic Solver Calibration (9 properties)
  bpChestGravity: number;
  bpChestSwingArc: number;
  bpChestInertia: number;
  bpClothGravity: number;
  bpClothBendLimit: number;
  bpClothDrag: number;
  bpChainFollow: number;
  bpHairGravity: number;
  bpGluteGravity: number;
  // Whole-Body Collider Map & Anti-Clipping Guard (12 properties)
  wcGlobalStrength: number;
  wcBodyPadding: number;
  wcSkirtEnable: number;
  wcHairEnable: number;
  wcTailEnable: number;
  wcArmHandPush: number;
  wcTorsoGuard: number;
  wcLegGuard: number;
  wcBreastShield: number;
  wcSlideSmoothness: number;
  wcAntiTunnelPasses: number;
  wcRestClearance: number;
  // Blender-Pure Motion Input Conditioning (3 properties)
  bpMotionDeadzone: number;
  bpAccelBandwidth: number;
  bpBoneLengthLock: number;
  // Group 1: Core Solver, Motion Rails & Recoil (11 properties)
  masterStrength: number;
  baseFrequency: number;
  dampingRatio: number;
  linearSensitivity: number;
  angularSensitivity: number;
  transientPunch: number;
  substepPrecision: number;
  maxDisplacement: number;
  chestRecoil: number;
  gluteRecoil: number;
  centrifugalWhip: number;
  // Group 2: Anisotropy & Volume-Preserving Tissue Mechanics (7 properties)
  verticalStiffnessRatio: number;
  horizontalStiffnessRatio: number;
  depthStiffnessRatio: number;
  squashStretchGain: number;
  poissonVolumeBulge: number;
  gravityWeight: number;
  reboundAsymmetry: number;
  // Group 3: Chest / Bust Multi-Axis, Phase & Ripple (8 properties)
  chestBounce: number;
  chestDamping: number;
  chestSwayLateral: number;
  chestCleavagePinch: number;
  chestUpwardLiftBias: number;
  chestPhaseOffset: number;
  chestRippleAmp: number;
  chestRippleFreq: number;
  // Group 4: Glutes / Hips / Pelvis Coupling (8 properties)
  gluteBounce: number;
  gluteDamping: number;
  gluteSpreadX: number;
  gluteStepImpact: number;
  gluteRippleAmp: number;
  pelvisCounterSway: number;
  waistTwistInertia: number;
  gluteGravityPull: number;
  // Group 5: Thighs & Belly Core (6 properties)
  thighSoftness: number;
  thighStepShock: number;
  thighVolumeBulge: number;
  bellyJiggle: number;
  bellyBreathDepth: number;
  bellyBreathRate: number;
  // Group 6: Hair, Skirt, Sleeves & Head Follow-Through (7 properties)
  hairFlow: number;
  hairChainLag: number;
  hairAirDrag: number;
  skirtFlare: number;
  skirtCentrifugal: number;
  armFollowThrough: number;
  headFollowThrough: number;
  // Group 7: Body Colliders, Environment & Touch Forces (6 properties)
  chestColliderCushion: number;
  hipColliderCushion: number;
  skirtLegCollision: number;
  windTurbulence: number;
  touchPokePower: number;
  cameraSwipeInertia: number;
  // Per-Part Enable + Intensity Overrides
  parts: JigglePartToggles;
}

export interface BhhUnifiedCustomPreset {
  id: string;
  name: string;
  basedOn: BhhUnifiedPresetId;
  config: BhhUnifiedJiggleConfig;
  createdAt: number;
}

export interface UserPhysicsVault {
  version: number;
  updatedAt: number;
  jigglePhysics?: UnifiedJiggleConfig;
  wiggle2Physics?: Wiggle2PhysicsConfig;
  bhhPhysics?: BhhUnifiedJiggleConfig;
  customPresets?: UnifiedCustomPreset[];
  wiggle2CustomPresets?: Wiggle2CustomPreset[];
  bhhCustomPresets?: BhhUnifiedCustomPreset[];
}

export type VideoExportQuality =
  | 'mobile_720p_60'
  | 'native_60'
  | 'lite_30'
  | 'hd_1080p_60'
  | 'hd_1080p_30'
  | 'hd_720p_30'
  | 'native_30';

export type VmdCameraOrientationMode = 'auto' | 'portrait' | 'landscape';

export interface VmdCameraAdaptConfig {
  // 25 adjustable PC MMD Camera, Portrait/Landscape Adaptation & Stage Containment properties
  orientationMode: VmdCameraOrientationMode; // 01: Auto-detect vs forced Portrait/Landscape
  referenceAspect: number;        // 02: 1.33 - 2.39 PC MMD authoring aspect baseline (1.78 = 16:9)
  horPlusBlend: number;           // 03: 0.0 - 1.0 Hor+ horizontal FOV preservation blend
  portraitDistanceScale: number;  // 04: 0.75 - 2.20 Camera pullback multiplier in Portrait
  landscapeDistanceScale: number; // 05: 0.70 - 1.80 Camera pullback multiplier in Landscape
  maxAdaptedFov: number;          // 06: 45 - 95 Max vertical FOV ceiling during Hor+ adaptation
  keepInFrameStrength: number;    // 07: 0.0 - 1.0 Off-screen dancer guard strength
  safeFrameMarginX: number;       // 08: 0.30 - 0.95 Horizontal safe-zone before guard pans/zooms
  safeFrameMarginY: number;       // 09: 0.30 - 0.95 Vertical safe-zone before guard pans/zooms
  guardSmoothness: number;        // 10: 1.0 - 20.0 Guard damping responsiveness
  modelTrackFollow: number;       // 11: 0.0 - 1.0 Follow active dancer stage travel
  vmdRollWeight: number;          // 12: 0.0 - 1.5 Z-axis roll / Dutch-angle weight
  vmdHeightOffset: number;        // 13: -1.0 - 1.0 Vertical camera target trim (m)
  vmdDistanceBias: number;        // 14: -2.0 - 3.0 Signed camera distance trim (m)
  floorClearance: number;         // 15: 0.00 - 0.50 Minimum height above stage floor (m)
  portraitFovRatioBalance: number; // 16: 0.0 - 1.0 Split portrait ratio compensation: 0=FOV boost, 1=proportional distance pullback
  stageBoundsAdaptEnabled: boolean; // 17: Enable stage-aware zoom scaling & boundary containment
  smallStageZoomCompress: number; // 18: 0.0 - 1.0 Soft-compress oversized VMD zoom inside small custom stages
  stageZoomRefRadius: number;     // 19: 3.0 - 20.0 Reference stage radius (m) below which zoom compression activates
  minStageCamDist: number;        // 20: 0.25 - 2.50 Minimum camera distance from target inside custom stage (m)
  maxStageCamDist: number;        // 21: 2.0 - 40.0 Maximum camera distance inside custom stage (m)
  clampCameraInsideWalls: boolean; // 22: Ray-clip camera inside custom stage horizontal walls
  stageWallPadding: number;       // 23: 0.05 - 1.50 Inner wall/ceiling near-plane cushion (m)
  clampCeilingHeight: boolean;    // 24: Prevent camera rising above custom stage ceiling
  freeCamStageClamp: boolean;     // 25: Clamp Free 360° orbit inside custom stage walls/ceiling
  stairElevationFollow: boolean;  // 26: Keep VMD camera vertically tracking dancer elevation on stairs/platforms
  avoidStageOcclusion: boolean;   // 27: Single-ray camera pull-in when stage walls/stairs block dancer
  occlusionPullInMargin: number;  // 28: 0.05 - 0.80 Pull-in safety cushion in front of occluding wall (m)
  occlusionSmoothness: number;    // 29: 2.0 - 24.0 Occlusion recovery damping speed
}

export interface FloorGroundingConfig {
  // 12 adjustable Floor Anti-Clip Grounding & Sit/Low-Dance Contact properties
  enabled: boolean;               // 01: Master Floor Anti-Clip Grounding solver
  autoFloorY: boolean;            // 02: Auto-sync floor height with active imported stage
  manualFloorY: number;           // 03: -1.00 - 1.50 Custom floor plane height (m)
  footMargin: number;             // 04: -0.05 - 0.15 Ankle / sole / toe floor clearance (m)
  pelvisSitMargin: number;        // 05: 0.00 - 0.25 Pelvis / glute cushion when sitting or crouching (m)
  kneeMargin: number;             // 06: 0.00 - 0.18 Knee / shin clearance when kneeling (m)
  handMargin: number;             // 07: 0.00 - 0.15 Wrist / hand floor clearance (m)
  preventHandsClip: boolean;      // 08: Include wrists in floor anti-clip check
  preventHeadClip: boolean;       // 09: Include head bone in floor anti-clip check
  sinkTolerance: number;          // 10: 0.000 - 0.060 Tiny contact deadzone before lifting (m)
  riseSmoothness: number;         // 11: 4 - 40 Smooth upward release rate when standing back up
  maxAutoLift: number;            // 12: 0.15 - 1.50 Max protective upward root lift (m)
}

export interface StudioAppSettings {
  version: number;
  updatedAt: number;
  shaderId: ShaderId;
  shaderSettings: Record<ShaderId, ShaderParams>;
  backdrop: StageBackdrop;
  showGrid: boolean;
  showAxes: boolean;
  shadowsEnabled: boolean;
  fogEnabled: boolean;
  physicsFrozen: boolean;
  cameraMode: CameraViewMode;
  cameraFov: number;
  followActiveChar: boolean;
  autoCenterMode: AutoCenterMode;
  autoOrbit360: boolean;
  cameraPresets: Record<CameraPreset, CameraPresetConfig>;
  camKeyframes: CustomCameraKeyframe[];
  vmdCameraAdapt?: VmdCameraAdaptConfig;
  floorGrounding?: FloorGroundingConfig;
  perfMode: PerformanceMode;
  audioVolume: number;
  audioMuted: boolean;
  audioOffset: number;
  lipSync: boolean;
  studioBeatEnabled: boolean;
  eyeTracking: boolean;
  autoBlink: boolean;
  exportQuality: VideoExportQuality;
  transparentSnapshot: boolean;
  showFreeViewHud: boolean;
  showFloatingPause: boolean;
  activeTab?: DockTab;
  dockCollapsed?: boolean;
  playbackSpeed?: number;
  loopPlayback?: boolean;
  uiSettings: UiHudSettings;
  stageConfig?: StageAdvancedConfig;
  crowdConfig?: CrowdSilhouetteConfig;
  experimentalSettings?: ExperimentalSettings;
  resolutionPreset?: ResolutionPreset;
  customResolutionScale?: number;
  customTargetFps?: number;
  autoLoadSettings?: AutoLoadResourcesSettings;
  advancedRender?: AdvancedRenderConfig;
  zipExportConfig?: ZipExportConfig;
  freeViewPlayer?: FreeViewPlayerConfig;
  engineOptimizer?: MobileEngineOptimizerConfig;
  helioFastPath?: HelioFastPathConfig;
}

export interface HelioFastPathConfig {
  // 15 adjustable Android / Mali-G57 (Helio G96) GPU Fast-Path Shader, PostFX & Mirror properties
  enabled: boolean;                       // 01: Master Helio/Mobile GPU Fast-Path pipeline switch
  characterFastShader: boolean;           // 02: Single-pass Mali FP16 character shading (skips extra AO/micro-pore lobes)
  stageCpuSrgbPreconvert: boolean;        // 03: Pre-convert stage material sRGB->Linear on CPU (saves 4x pow per pixel)
  stageFastLighting: boolean;             // 05: Streamlined diffuse + AutoLuminous neon stage shader on mobile
  autoLuminousDirectBypass: boolean;      // 06: Keep AutoLuminous neon glowing in-shader without forcing multi-pass Bloom when Bloom UI is OFF
  bloomMipScale: number;                  // 07: 0.18 - 0.50 Kawase bloom mip0 resolution multiplier
  bloomFast3MipChain: boolean;            // 08: Use 5-pass 3-mip Kawase bloom chain instead of 7-pass 4-mip chain
  mirrorFastShaderPass: boolean;          // 10: Switch character & stage shaders to lightweight 15-ALU pass inside floor mirror FBO
  mirrorHideParticlesAndFx: boolean;      // 11: Temporarily hide heavy additive particles/fog/rings during mirror FBO pass
  mirrorSingleTapBlur: boolean;           // 12: Use 1 bilinear hardware tap instead of 4-tap blur in floor mirror shader
  suppressDuplicateOutlineMeshes: boolean;// 13: Hide cloned back-face outline SkinnedMeshes to halve skinned vertex load
  kawaiiOverdrawReduction: boolean;       // 14: Trim duplicate additive bloom halos & giant sprite overdraw on Kawaii stages
  allowDynamicResOnCustomScale: boolean;  // 15: Allow dynamic resolution scaler to protect FPS even when Custom scale (e.g. 75%) is chosen
}

export interface MobileEngineOptimizerConfig {
  // 14 adjustable Android Chrome Engine Optimization, Thermal Sleep, Render Pass & Memory properties
  visibilitySleepEnabled: boolean;      // 01: Immediately pause loop & groove when tab is hidden
  idleSleepEnabled: boolean;            // 02: Enter low-power sleep when paused and camera/gestures settle
  idleSleepDelayMs: number;             // 03: 150 - 3000 ms settle window before idle sleep activates
  idleWakeFps: number;                  // 04: 0 - 15 FPS idle trickle rate (0 = full event-driven wake)
  postFxMinClampBypass: boolean;        // 05: Scale ScopeMask/DepthFX/Bloom mip0 proportionally with custom low-res
  scopeMaskHalfRate: boolean;           // 06: Update Body-Part/Model ScopeMask every 2nd frame & skip static redraws
  reflectorStrictThrottle: boolean;     // 07: Enforce strict N-frame interval on floor Reflector even during camera motion
  reflectorFrameSkip: number;           // 08: 1 - 6 render mirror once every N frames when throttled
  stageRaycastSkipFrames: number;       // 09: 1 - 4 run stage BVH stair/occlusion raycasts every N frames
  physicsFrameBudgetHz: number;         // 10: 30 - 120 Hz mobile physics simulation update cadence
  frustumCullingSmart: boolean;         // 11: Enable bounding frustum culling for off-screen props & meshes
  releaseTextureCanvasBacking: boolean; // 12: Free intermediate 2D canvas & scratch buffers after decode
  maxTextureDimMobile: number;          // 13: 256 - 2048 px max texture upload dimension on phone
  shaderPrewarmOnLoad: boolean;         // 14: Pre-compile active shader pipeline after asset load to stop mid-dance hitches
}

export interface AutoLoadResourcesSettings {
  enabled: boolean;               // 1. Master toggle: Auto-load previous resources on startup
  autoLoadModels: boolean;        // 2. Restore previous PMX/PMD models
  modelLoadMode: 'replace' | 'add'; // 3. Replace default character or Auto-Add alongside cast
  maxAutoModels: number;          // 4. Max previous models to restore (1 - 4)
  autoLoadDanceVmd: boolean;      // 5. Restore previous Dance Motion (.vmd)
  autoLoadCameraVmd: boolean;     // 6. Restore previous Camera Motion (.vmd)
  autoLoadAudio: boolean;         // 7. Restore previous Audio track (.mp3/.wav)
  autoLoadStageProp: boolean;     // 8. Restore previous 3D Stage Prop
  autoLoadStageVmd: boolean;      // 9. Restore previous Stage Animation/Light VMD
  autoPlayOnRestore: boolean;     // 10. Auto-play playback after restoring resources
  applySavedPoseOnRestore: boolean; // 11. Auto-apply saved body proportions & pose overrides
  startupDelayMs: number;         // 12. Startup delay before loading heavy assets on phone (0 - 2000ms)
  maxAssetSizeMb: number;         // 13. Mobile RAM safety cap per cached asset (10 - 300 MB)
  fastParallelLoad: boolean;      // 14. Parallel decode vs staggered frame-yielding mobile mode
}

export interface LastUsedResourcesSnapshot {
  version: number;
  updatedAt: number;
  modelCacheIds: string[];
  danceVmdCacheId: string | null;
  cameraVmdCacheId: string | null;
  audioCacheId: string | null;
  stagePropCacheId: string | null;
  stageVmdCacheId: string | null;
}

export interface FullStudioSettingsBackup extends UserPhysicsVault {
  studioSettings: StudioAppSettings;
}

export interface BonePoseOffset {
  rx: number;
  ry: number;
  rz: number;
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

export interface ModelPartInfo {
  id: string;
  materialIndex: number;
  meshIndex: number;
  rawName: string;
  name: string;
  category: 'clothing' | 'hair' | 'accessory' | 'body' | 'face';
  materialRole?: MaterialRole;
  visible: boolean;
}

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
  boobSize: number;         // 0.50 to 2.20, default 1.0
  boobProjection?: number;  // 0.60 to 1.80, default 1.0 (forward breast depth only)
  boobSpacing?: number;     // 0.70 to 1.40, default 1.0 (inner/outer gap)
  boobDrop?: number;        // -0.05 to 0.06, default 0.0 (downward gravity settle)
  chestUpperCutoff?: number; // 0.55 to 1.15, default 0.85 (protects upper chest/neck/chin)
  assSize: number;          // 0.50 to 2.20, default 1.0
  assLift?: number;         // -0.05 to 0.06, default 0.0
  waistSize?: number;       // 0.72 to 1.25, default 1.0
  hipWidth?: number;        // 0.75 to 1.45, default 1.0
  thighSize: number;        // 0.50 to 2.00, default 1.0
  outfitClearance?: number; // 0.50 to 2.50, default 1.0 (Air cushion clearance)
  hideInnerBody?: boolean;  // Method 2: Mask skin under clothes (true = invisible inner body)
}

export interface SavedModelState {
  key: string; // cacheId or builtin:<variant> or name:<name>
  modelName: string;
  proportions: BodyProportions;
  partVisibility: Record<string, boolean>;
  poseOverrides: Record<string, BonePoseOffset>;
  morphOverrides: Record<string, number>;
  posX: number;
  posY?: number;
  posZ: number;
  rotationY: number;
  scale?: number;
  visible?: boolean;
  shaderId?: ShaderId;
  shaderParams?: ShaderParams;
  backdrop?: StageBackdrop;
  jigglePhysics?: UnifiedJiggleConfig;
  advancedRender?: AdvancedRenderConfig;
  materialOverrides?: Record<number, MaterialSlotOverride>;
  floorGrounding?: FloorGroundingConfig;
  savedAt: number;
}

export interface SceneCharacterSummary {
  id: string;
  name: string;
  source: 'builtin' | 'pmx' | 'pmd' | 'x';
  saveKey: string;
  cacheId?: string;
  posX: number;
  posY: number;
  posZ: number;
  rotationY: number;
  scale: number;
  visible: boolean;
  vertexCount: number;
  triangleCount: number;
  boneCount: number;
  proportions: BodyProportions;
}

export type StageInteractionMode = 'orbit' | 'move_xz' | 'rotate_y';

export type CastFormation = 'solo' | 'duo' | 'trio_v' | 'lineup' | 'circle';

export type ExtendedPosePreset = 'idle' | 'model_pose' | 'hip_sway' | 'sit' | 'jump' | 't_pose';

export type MorphQuickPreset = 'smile' | 'wink' | 'surprised' | 'shy' | 'neutral';

export type LightPresetTint = 'warm' | 'daylight' | 'cyan' | 'magenta' | 'sunset';

export type BuiltinMotionPreset = 'model_walk';

export interface PMXMaterialMeta {
  index: number;
  name: string;
  diffuse: [number, number, number, number];
  specular: [number, number, number];
  specularPower: number;
  ambient: [number, number, number];
  edgeColor: [number, number, number, number];
  edgeSize: number;
  sphereMode: 0 | 1 | 2 | 3;
  hasTexture: boolean;
  hasSphereMap: boolean;
  isAutoLuminous: boolean;
  hasNeonHint: boolean;
  emissive: [number, number, number];
}

export type PMXMorphType = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8;

export interface PMXGroupMorphOffset {
  morphIndex: number;
  ratio: number;
}

export interface PMXBoneMorphOffset {
  boneIndex: number;
  translation: [number, number, number];
  rotation: [number, number, number, number];
}

export interface PMXMaterialMorphOffset {
  materialIndex: number; // -1 applies to all materials
  op: 0 | 1; // 0 = Mul, 1 = Add
  diffuse: [number, number, number, number];
  specular: [number, number, number];
  specularPower: number;
  ambient: [number, number, number];
  edgeColor: [number, number, number, number];
  edgeSize: number;
  texCoef: [number, number, number, number];
  sphereCoef: [number, number, number, number];
  toonCoef: [number, number, number, number];
}

export interface PMXUVMorphOffset {
  vertexIndex: number;
  uvDelta: [number, number, number, number];
}

export interface PMXMorphDef {
  index: number;
  name: string;
  englishName: string;
  panel: number;
  type: PMXMorphType;
  vertexMorphIndex?: number; // Index into geometry.morphAttributes.position when type === 1
  groupOffsets?: PMXGroupMorphOffset[];
  boneOffsets?: PMXBoneMorphOffset[];
  materialOffsets?: PMXMaterialMorphOffset[];
  uvOffsets?: PMXUVMorphOffset[];
}

export interface PMXRigidBodyData {
  index: number;
  name: string;
  englishName: string;
  boneIndex: number;
  group: number;
  collisionMask: number;
  shapeType: 0 | 1 | 2; // 0 = Sphere, 1 = Box, 2 = Capsule
  size: [number, number, number];
  position: [number, number, number];
  rotation: [number, number, number];
  mass: number;
  linearDamping: number;
  angularDamping: number;
  restitution: number;
  friction: number;
  physicsMode: 0 | 1 | 2; // 0 = FollowBone, 1 = Physics, 2 = Physics + BoneAlignment
}

export interface PMXJointData {
  index: number;
  name: string;
  englishName: string;
  type: number;
  rigidBodyA: number;
  rigidBodyB: number;
  position: [number, number, number];
  rotation: [number, number, number];
  linearLowerLimit: [number, number, number];
  linearUpperLimit: [number, number, number];
  angularLowerLimit: [number, number, number];
  angularUpperLimit: [number, number, number];
  linearSpring: [number, number, number];
  angularSpring: [number, number, number];
}

export interface LoadedMMDModel {
  id: string;
  name: string;
  source: 'builtin' | 'pmx' | 'pmd' | 'x';
  builtinVariant?: 'aria_idol' | 'luna_cyber';
  cacheId?: string;
  root: THREE.Group;
  skinnedMeshes: THREE.SkinnedMesh[];
  bones: THREE.Bone[];
  boneNames: string[];
  morphNames: string[];
  materialMetas?: PMXMaterialMeta[];
  pmxMorphs?: PMXMorphDef[];
  pmxRigidBodies?: PMXRigidBodyData[];
  pmxJoints?: PMXJointData[];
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
  originalMaterials: Map<THREE.Material, {
    color: THREE.Color;
    map: THREE.Texture | null;
    emissive: THREE.Color;
    transparent: boolean;
    opacity: number;
    alphaTest: number;
    side: THREE.Side;
    roughness: number;
    metalness: number;
  }>;
}

export interface VMDBoneKeyframe {
  boneName: string;
  frame: number;
  position: [number, number, number];
  quaternion: [number, number, number, number];
  /** Optional 16-byte VMD Bezier curve table [X_x1..R_x1, X_y1..R_y1, X_x2..R_x2, X_y2..R_y2] */
  interp?: number[];
}

export interface VMDMorphKeyframe {
  morphName: string;
  frame: number;
  weight: number;
}

export interface VMDCameraKeyframe {
  frame: number;
  distance: number;
  position: [number, number, number];
  rotation: [number, number, number];
  fov: number;
  perspective: boolean;
  /** Optional 24-byte VMD camera Bezier curve table [x1,x2,y1,y2] x 6 channels (X,Y,Z,Rot,Dist,FOV) */
  interp?: number[];
}

export interface VMDLightKeyframe {
  frame: number;
  color: [number, number, number];
  direction: [number, number, number];
}

export interface ParsedVMD {
  id: string;
  name: string;
  modelName: string;
  cacheId?: string;
  builtinPreset?: BuiltinMotionPreset;
  duration: number;
  boneFrames: Map<string, VMDBoneKeyframe[]>;
  morphFrames: Map<string, VMDMorphKeyframe[]>;
  cameraFrames: VMDCameraKeyframe[];
  lightFrames?: VMDLightKeyframe[];
  ikEnableFrames?: Map<string, { frame: number; enabled: boolean }[]>;
  hasCamera: boolean;
  hasLight?: boolean;
  hasFootIKMotion: boolean;
}

export interface ImportedAudioTrack {
  id: string;
  name: string;
  url: string;
  duration: number;
  isProcedural?: boolean;
}

export interface CachedAssetEntry {
  id: string;
  name: string;
  kind: 'model' | 'motion' | 'camera_motion' | 'audio' | 'stage' | 'stage_vmd';
  sizeBytes: number;
  createdAt: number;
}

export type DockTab =
  | 'import'
  | 'resource_editor'
  | 'builtin_stages'
  | 'custom_stages'
  | 'physics'
  | 'motion'
  | 'shaders'
  | 'rendering'
  | 'export'
  | 'experimental'
  | 'ui';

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
  | 'stealth_minimal'
  | 'synthwave_magenta'
  | 'acid_matrix'
  | 'solar_flare'
  | 'plasma_ultraviolet'
  | 'crimson_sith'
  | 'ocean_aqua';

/**
 * Animated neon line modes for panel borders and UI frames.
 */
export type NeonAnimStyle =
  | 'laser_orbit'       // Rotating dual-photon beam tracing the panel perimeter
  | 'electric_sweep'     // Sweeping high-speed laser ray across borders & dividers
  | 'breathe_pulse'      // Harmonic breathing luminescence
  | 'cyber_strobe'       // Sci-fi high-energy rhythmic strobe
  | 'chroma_cycle'       // Continuous dynamic spectrum hue flow
  | 'solid_radiant';     // Pure steady hyper-bright neon wire

/**
 * Mobile GPU rendering profile for neon animations.
 */
export type NeonPerformanceMode = 'turbo_gpu' | 'ultra_fx';

export type HudIconAnimStyle = 'breathe' | 'wave_flow' | 'cyber_pulse' | 'solid';

export type WindowSnapMode =
  | 'free'
  | 'top_right'
  | 'top_left'
  | 'bottom_right'
  | 'bottom_left'
  | 'bottom_sheet';

export type ZipArchivePrefix = 'mmd-studio' | 'mmd-mobile' | 'mmd-release' | 'mmd-backup';

export interface ZipExportConfig {
  // 12 adjustable Source Code & APK ZIP Extractor properties
  compressionLevel: number;           // 01: 0 (fast store) - 9 (max deflate)
  includeCompiledApkRoot: boolean;    // 02: Bundle FreeWebToAPK compiled root files
  includeSourceFolder: boolean;       // 03: Bundle editable source/ folder
  includeAssets: boolean;             // 04: Bundle image textures & public assets
  includeDocs: boolean;               // 05: Bundle docs/ & README/FEATURE_MANIFEST
  includeServerFiles: boolean;        // 06: Bundle server.ts & root build configs
  includeStageShaders: boolean;       // 07: Include full Shader/PostFX/Render submodules in packs
  customArchivePrefix: ZipArchivePrefix; // 08: Output ZIP filename prefix
  timestampFilenames: boolean;        // 09: Append unix timestamp to ZIP filename
  platformMode: 'UNIX' | 'DOS';       // 10: ZIP file attribute platform mode
  preferLiveServerSource: boolean;    // 11: Fetch live source from /source-archive.json in dev
  autoExportCurrentSettings: boolean; // 12: Include live studio-settings-snapshot.json in source/
}

/**
 * Full configuration for UI theme, glowing lines, color changer, phone ergonomics, and moveable window.
 * Contains over 30 adjustable properties for deep customization.
 */
export interface UiHudSettings {
  // Preset identifier
  presetId: UiThemePresetId;

  // Typography & Readability
  textColor: string;          // Main text hex color
  textGlow: number;           // Neon text emission intensity (0.0 - 3.0)
  textShadowDepth: number;    // Dark contrast drop-shadow depth (0.0 - 2.0)

  // Primary & Secondary Neon Line Colors
  accentColor: string;        // Primary neon border & accent line hex color
  secondaryColor: string;     // Secondary accent line & gradient flow hex color
  neonGlowColor: string;      // Dedicated outer bloom & atmospheric halo hex color

  // Neon Line Glowing Properties
  neonStrength: number;       // Glow intensity multiplier (0.0 - 4.0)
  neonLineSpread: number;     // Glow diffusion & bloom radius in px (2 - 36)
  neonBorderWidth: number;    // Neon line border thickness in px (0.5 - 5.0)
  borderOpacity: number;      // Neon line core base opacity (0.1 - 1.0)

  // Animation Controls
  neonPulseEnabled: boolean;  // Master toggle for glowing line animations
  neonAnimStyle: NeonAnimStyle; // Active animation style mode
  neonPulseSpeed: number;     // Animation cycle speed multiplier (0.2 - 3.5)
  neonPulseDepth: number;     // Breathing pulse depth amplitude (0.1 - 1.0)
  neonDualColorMix: boolean;  // Two-tone gradient flow along laser lines
  neonChromaSpeed: number;    // Hue rotation speed for chroma_cycle mode (0.2 - 3.0)

  // Cyber Line Detailing
  neonCornerGlow: number;     // Corner bracket notch size in px (0 - 24)
  neonLineCornerAccent: boolean; // Show cyber corner brackets on panels
  neonLaserBarHeight: number; // Divider laser line thickness in px (1 - 8)
  neonOrbitIntensity: number; // Orbiting photon tracer brightness (0.0 - 2.5)

  // Surface & Backing Plates
  panelBgOpacity: number;     // Glass backdrop opacity (0.0 - 0.95)
  panelBgColor: string;       // Glass backdrop tint hex color
  panelBlur: number;          // Backdrop blur (0 for maximum 60fps mobile GPU speed)
  panelRadius: number;        // Panel & card corner curvature radius in px (0 - 24)

  // Phone & Layout Ergonomics
  hudScale: number;           // Scale multiplier for HUD badges on mobile (0.70 - 1.30)
  floatingPauseOpacity: number; // Transparency of floating controls
  neonPerformanceMode: NeonPerformanceMode; // Mobile GPU performance mode
  showTopStats: boolean;      // Show top performance statistics

  // Moveable UI Settings Window (12 adjustable properties)
  windowDraggable?: boolean;       // 01: Allow dragging UI Settings window
  windowPosX?: number;             // 02: Saved X coordinate (-1 = auto from anchor)
  windowPosY?: number;             // 03: Saved Y coordinate (-1 = auto from anchor)
  windowScale?: number;            // 04: Window scale multiplier (0.50 - 1.10)
  windowWidthPx?: number;          // 05: Window width in px (250 - 400)
  windowMaxHeightPct?: number;     // 06: Window max height % of screen (28 - 90)
  windowSnapMode?: WindowSnapMode; // 07: Quick anchor preset or free floating
  windowEdgeSnap?: boolean;        // 08: Magnetic snap near screen edges
  windowEdgeSnapMargin?: number;   // 09: Magnetic snap distance in px (4 - 32)
  windowDragOpacity?: number;      // 10: Translucent opacity while dragging (0.35 - 1.0)
  windowDragHeaderOnly?: boolean;  // 11: Drag strictly from title header vs panel frame
  windowCompactMode?: boolean;     // 12: Compact slim layout to reduce view obstruction

  // Quick Action HUD & Fullscreen Bar
  quickHudVisible?: boolean;         // 01: Master visibility for quick action stack
  quickFullscreenBtn?: boolean;      // 02: Show Fullscreen button
  quickCameraModeBtn?: boolean;      // 03: Show 360/M/C/V camera mode cycle button
  quickResetCamBtn?: boolean;        // 05: Show Reset Camera button
  quickFullscreenHideUi?: boolean;   // 06: Hide HUD/Dock automatically in Fullscreen
  quickFullscreenAutoZen?: boolean;  // 07: Fall back to cinema hide-UI if native fullscreen blocked
  quickHudSide?: 'left' | 'right';   // 08: Thumb-edge anchor side (left or right)
  quickHudIconScale?: number;        // 09: Icon size multiplier (0.75 - 1.45)
  quickHudButtonGap?: number;        // 10: Vertical spacing between quick buttons in px (4 - 20)
  quickHudBottomOffset?: number;     // 11: Extra bottom clearance in px (0 - 120)
  quickHudOpacity?: number;          // 12: Quick stack opacity (0.35 - 1.0)

  // Free View Icons Customization (Uniform Color & Neon Animation)
  hudIconUniformColor?: boolean;     // 13: Unify all Free View HUD icons to one color
  hudIconColor?: string;             // 14: Unified Free View icon neon hex color
  hudIconCoreColor?: string;         // 15: Inner crisp vector stroke core hex color
  hudIconBadgeColor?: string;        // 16: Camera mode badge (360/M/C/V) hex color
  hudIconStrokeWidth?: number;       // 17: Vector stroke thickness (0.8 - 2.4)
  hudIconGlowIntensity?: number;     // 18: Concentric neon tube brightness (0.0 - 2.0)
  hudIconAnimEnabled?: boolean;      // 19: Toggle animated neon lights on Free View icons
  hudIconAnimStyle?: HudIconAnimStyle; // 20: Breathe / Wave Flow / Cyber Pulse / Solid
  hudIconAnimSpeed?: number;         // 21: Neon animation cycle speed (0.4 - 2.5x)
  hudIconBgPlateOpacity?: number;    // 22: Optional dark circular plate opacity (0.0 - 0.85)
}

export interface FreeViewPlayerConfig {
  enabled: boolean;               // 01: Master ON/OFF toggle for Free View Neon Player
  onlyWhenDockCollapsed: boolean; // 02: Hide automatically while UI Settings panel is open
  onlyInFree360Cam: boolean;      // 03: Only display when camera mode is 360° Free View
  draggable: boolean;             // 04: Hold/drag timestamps or edges to reposition player
  interactiveSeek: boolean;       // 05: Tap or drag neon line/dot to scrub playback time
  showPlayPauseBtn: boolean;      // 06: Optional compact play/pause icon next to timestamp
  posX: number;                   // 07: Horizontal center position (% of viewport: 8..92)
  posY: number;                   // 08: Vertical center position (% of viewport: 6..94)
  widthPct: number;               // 09: Player bar width (% of viewport: 34..94)
  scale: number;                  // 10: HUD touch/display scale (0.70..1.50x)
  lineHeightPx: number;           // 11: Neon line thickness (1.5..8.0px)
  dotSizePx: number;              // 12: Scrubber "•" core dot diameter (6..20px)
  dotBloomSizePx: number;         // 13: Scrubber "•" outer neon bloom halo size (16..68px)
  lineGlowStrength: number;       // 14: Neon line glow halo intensity (0..3.0x)
  dotBloomIntensity: number;      // 15: Scrubber "•" neon bloom intensity (0..2.5x)
  lineColor: string;              // 16: Active neon progress line hex color
  trackBgColor: string;           // 17: Unfilled track line hex color
  dotColor: string;               // 18: Scrubber "•" & bloom hex color
  numberColor: string;            // 19: Same neon color for both left & right timestamps
  numberSizePx: number;           // 20: Font size for both timestamps (10..20px)
  opacity: number;                // 21: Overall player opacity (0.25..1.0)
  neonAnimEnabled?: boolean;      // 22: Toggle flowing animated neon lights along line & dot
  neonAnimSpeed?: number;         // 23: Flowing neon animation speed (0.3..2.5x)
}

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

export type StageFloorPattern = 'clean' | 'grid' | 'hearts' | 'stars' | 'petals' | 'rays';
export type KawaiiFloorFinish = 'pearl' | 'marble' | 'satin' | 'velvet_dark' | 'frosted_grid';
export type KawaiiRingStyle = 'double_halo' | 'minimal_hairline' | 'stepped_dais' | 'none';
export type KawaiiTrimStyle = 'silk_minimal' | 'celestial_aura' | 'ember_groove' | 'off';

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
  lampsVisible?: boolean;
  benchesVisible?: boolean;
  daisVisible?: boolean;
  showCelestialMoon?: boolean;
  floorPattern: StageFloorPattern;
  floorFinish?: KawaiiFloorFinish;
  ringStyle?: KawaiiRingStyle;
  trimStyle?: KawaiiTrimStyle;
  customTintEnabled: boolean;
  customNeonColor: string;
  secondaryTintEnabled?: boolean;
  secondaryNeonColor?: string;
  floorTintEnabled?: boolean;
  floorCustomColor?: string;
  skyTintEnabled?: boolean;
  skyCustomTopColor?: string;
  skyCustomHorizonColor?: string;
  keyLightWarmth?: number;      // 0.0 (cool pearl) to 1.0 (warm champagne)
  moodPresetId?: string;
  outlineGrooveEnabled: boolean;
  outlineGrooveSpeed: number;
  outlineGrooveDensity: number;
  outlineGrooveSize: number;
  outlineGrooveBloom: number;
  outlineGrooveFireMix: number;
}

export const DEFAULT_STAGE_PROPERTIES: StageProperties = {
  floorAmbient: 0.22,
  spotlightIntensity: 0.95,
  neonGlow: 0.85,
  skyBrightness: 1.05,
  skyRotationSpeed: 0.3,
  particleDensity: 0.75,
  particleSpeed: 0.75,
  particleSize: 0.88,
  fogDensity: 0.45,
  fogSpeed: 0.7,
  stageScale: 1.0,
  propsVisible: true,
  lampsVisible: true,
  benchesVisible: true,
  daisVisible: true,
  showCelestialMoon: true,
  floorPattern: 'clean',
  floorFinish: 'pearl',
  ringStyle: 'double_halo',
  trimStyle: 'silk_minimal',
  customTintEnabled: false,
  customNeonColor: '#f472b6',
  secondaryTintEnabled: false,
  secondaryNeonColor: '#c4b5fd',
  floorTintEnabled: false,
  floorCustomColor: '#f5dbe8',
  skyTintEnabled: false,
  skyCustomTopColor: '#0e0918',
  skyCustomHorizonColor: '#3a1b33',
  keyLightWarmth: 0.55,
  moodPresetId: 'rose_quartz',
  outlineGrooveEnabled: true,
  outlineGrooveSpeed: 0.72,
  outlineGrooveDensity: 0.7,
  outlineGrooveSize: 0.85,
  outlineGrooveBloom: 0.65,
  outlineGrooveFireMix: 0.08,
};

export type StageParticleMode = 'sakura' | 'neon_embers' | 'confetti' | 'none';

export interface StageEnvironmentSettings {
  backdrop: StageBackdrop;
  particles: StageParticleMode;
  audioReactiveLights: boolean;
  floorMirror: boolean;
  windStrength: number;
  windDirection: number;
  autoDirectorCamera: boolean;
}

export interface GazeAndExpressionSettings {
  eyeTracking: boolean;
  autoBlink: boolean;
  spontaneousSmile: boolean;
  manualSmileWeight: number;
  manualWink: boolean;
  manualBlush: number;
}

export type CameraViewMode = 'free360' | 'vmd' | 'walk';

export type CameraPreset =
  | 'front'
  | 'back'
  | 'top'
  | 'bottom'
  | 'left'
  | 'right'
  | 'ass'
  | 'boob'
  | 'under';

export interface CameraPresetConfig {
  id: CameraPreset;
  label: string;
  yawDeg: number;
  pitchDeg: number;
  distance: number;
  targetYFrac: number;
  targetOffsetX: number;
  fov: number;
}

export type CameraCreatorMode = 'simple' | 'advanced';

export type CameraKeyframeCurve = 'smooth' | 'linear' | 'ease_in_out' | 'snap';

export interface CustomCameraKeyframe {
  id: string;
  frame: number;
  yawDeg: number;
  pitchDeg: number;
  rollDeg: number;
  distance: number;
  targetYFrac: number;
  targetOffsetX: number;
  fov: number;
  curve: CameraKeyframeCurve;
  presetTag?: CameraPreset;
}

export type AutoCenterMode = 'off' | 'active' | 'all';

export type PerformanceMode = 'helio_60fps' | 'native_max';

export interface StageRenderStats {
  fps: number;
  activeModelName: string;
  activeVertices: number;
  activeTriangles: number;
  sceneVertices: number;
  sceneTriangles: number;
  renderedTriangles: number;
  drawCalls: number;
  visibleModelCount: number;
  totalModelCount: number;
  activeBones: number;
  totalCastBones: number;
  springBones: number;
  ikChains: number;
  ikIterations: number;
  grantBones: number;
  movableBones: number;
  materialCount: number;
  morphCount: number;
  pixelRatio: number;
  isSoftwareGl: boolean;
  shadowsEnabled: boolean;
  showSkeleton: boolean;
  physicsFrozen: boolean;
  jiggleNodeCount?: number;
  shaderId: ShaderId;
  perfMode: PerformanceMode;
  gpuFrameMs?: number | null;
  cpuFrameMs?: number;
  frameP95Ms?: number;
  gpuTextures?: number;
  gpuGeometries?: number;
  shaderPrograms?: number;
  jsHeapMb?: number | null;
  isIdleSleeping?: boolean;
  reflectorActive?: boolean;
}

export type StageParticleType = 'love' | 'sakura' | 'ice' | 'fire' | 'star' | 'ember' | 'bubble';

export type StageFloorShape = 'square' | 'triangle' | 'circle' | 'hexagon' | 'octagon';

export type StageFloorType =
  | 'office'
  | 'mosaic'
  | 'white'
  | 'grid'
  | 'mirror'
  | 'marble'
  | 'slate'
  | 'pearl';

export type ModularWallStyle = 'frosted_glass' | 'fluted_panels' | 'open_pillars' | 'solid_matte';
export type ModularCeilingStyle = 'canopy_oculus' | 'ring_truss' | 'solid_soft' | 'ribbed_dome';
export type ModularTrimStyle = 'minimal_hairline' | 'luminous_glow' | 'champagne_metal' | 'off';
export type ModularAccentMetal = 'silver' | 'champagne_gold' | 'rose_gold' | 'obsidian';
export type ModularEnvMood =
  | 'midnight'
  | 'pearl_studio'
  | 'warm_champagne'
  | 'twilight_rose'
  | 'velvet_indigo'
  | 'emerald_glass';
export type ModularParticleMotion = 'rise' | 'float' | 'fall';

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

export interface StageAutoLuminousConfig {
  // 20 adjustable PC MMD Stage AutoLuminous, Lighting, Color Fidelity, Grounding & Morph controls
  enabled: boolean;             // 01: Master AutoLuminous HDR glow switch
  intensity: number;            // 02: 0.0 - 4.0 HDR radiance gain
  powerThreshold: number;       // 03: 10 - 150 Specular power threshold (PC MMD standard = 100)
  powerCurve: number;           // 04: 0.4 - 2.5 Specular ramp steepness curve
  saturation: number;           // 05: 0.5 - 2.0 Neon chroma saturation boost
  ambientBoost: number;         // 06: 0.0 - 2.5 PMX ambient RGB lift
  diffuseTintMix: number;       // 07: 0.0 - 1.5 PMX diffuse color tint blend
  sphereMapStrength: number;    // 08: 0.0 - 2.0 MMD .spa/.sph reflection map strength
  toonShadowLift: number;       // 09: 0.0 - 1.0 Soft ambient lift inside stage shadows
  stageExposure: number;        // 10: 0.3 - 2.5 Imported stage overall exposure
  stageMorphSpeed: number;      // 11: 0.25 - 3.0 Stage Material/Bone/Vertex morph speed
  vmdLightStrength: number;     // 12: 0.0 - 2.0 Stage/Motion VMD Light track influence
  stageShadowReceive: boolean;  // 13: Receive directional shadow on stage surfaces
  fallbackNeonDetect: boolean;  // 14: Auto-detect neon/LED materials when specPower <= 100
  stageScale: number;           // 15: 0.25 - 2.5 Imported stage user scale multiplier
  stageOffsetY: number;         // 16: -3.0 - 3.0 Imported stage vertical height trim (m)
  preserveOriginalColors: boolean; // 17: Protect imported stage from Kawaii/Character light & fog color tinting
  neutralLightBalance: number;  // 18: 0.0 - 1.5 White PC MMD stage lighting vs character light tint balance
  xEmissiveFidelity: number;    // 19: 0.0 - 1.5 Soft self-lit emissive balance on standard .x/.pmx stages
  doubleSidedStage: boolean;    // 20: Render both front and back faces on custom stage meshes
  stageColorSaturation: number; // 21: 0.5 - 2.2 Global stage diffuse saturation (fixes dull stages)
  stageContrast: number;        // 22: 0.7 - 1.6 Stage linear contrast punch
  neonAmplifier: number;        // 23: 0.0 - 3.0 Chroma-preserving neon light & emissive amplifier
  antiWhitePreserve: number;    // 24: 0.0 - 1.0 Soft-shoulder highlight chroma lock (prevents pure white bloom)
  stageBloomBoost: number;      // 25: 0.0 - 2.5 Custom stage dedicated bloom gain multiplier
  stageBloomSpread: number;     // 26: 0.1 - 1.2 Custom stage bloom halo spread radius
  allowSkyOverlay: boolean;     // 27: Allow 360° sky dome behind custom stage
  allowParticleOverlay: boolean;// 28: Allow rising neon particles over custom stage
  allowFloorFogOverlay: boolean;// 29: Allow glowing stage floor mist over custom stage
  autoGroundStairs: boolean;    // 30: Auto-ground & climb stairs, ramps, and platforms on custom stages
  stairMaxClimb: number;        // 31: 0.2 - 3.5 Max upward stair/platform step height above feet (m)
  stairStepSmoothness: number;  // 32: 2.0 - 24.0 Vertical stair climbing damping speed
  objectLuminousEnabled?: boolean;    // 33: PC MMD ObjectLuminous master switch (glows even SpecPower <= 100)
  objectLuminousIntensity?: number;   // 34: 0.0 - 3.0 ObjectLuminous glow strength
  objectLuminousThreshold?: number;   // 35: 0.0 - 0.9 Luma cutoff so dark frames stay dark
  objectLuminousSaturation?: number;  // 36: 0.5 - 2.5 ObjectLuminous chroma saturation
  objectLuminousTarget?: 'stage' | 'selected_prop'; // 37: Whole stage or selected stage prop/part
}

export interface StageFloorReflectionConfig {
  // 15 adjustable PC MMD WorkingFloor planar reflection & proxy suppression properties
  enabled: boolean;              // 01: Master PC MMD planar floor reflection switch
  opacity: number;               // 02: 0.05 - 0.95 Mirror blend strength over stage floor
  fresnelPower: number;          // 03: 0.0 - 4.0 Grazing angle Fresnel curve
  heightFade: number;            // 04: 0.3 - 6.0 Vertical height falloff from floor (meters)
  blurRadius: number;            // 05: 0.0 - 2.5 Soft 4-tap WorkingFloor reflection blur
  tintColor: string;             // 06: Mirror tint color (#ffffff = true reflection)
  brightness: number;            // 07: 0.3 - 2.0 Reflection luminance gain
  saturation: number;            // 08: 0.0 - 2.0 Reflection chroma saturation
  floorOffsetY: number;          // 09: -0.25 - 0.25 Vertical reflector offset above floor (m)
  autoMatchStageFloor: boolean;  // 10: Auto-match reflector height & radius to loaded stage
  reflectionRadius: number;      // 11: 3.0 - 28.0 Coverage radius (meters)
  edgeFeather: number;           // 12: 0.02 - 0.85 Smooth radial outer edge fade
  resolutionScale: number;       // 13: 0.20 - 1.00 Reflection RT scale (mobile GPU friendly)
  halfRateMobile: boolean;       // 14: Render mirror at 1/2 rate on phones for steady FPS
  hideMirrorProxyQuads: boolean; // 15: Auto-hide WorkingFloor / Mirror / Dummy white quads
}

export type StagePropBillboardMode = 'fixed' | 'cylinder_yaw' | 'spherical';

export interface StagePropTransformConfig {
  // 14 adjustable Stage Props, Billboard & Ceiling Screen properties (Optimized for phone & PC MMD fidelity)
  elevationY: number;          // 01: -20.0 to 50.0m Vertical ceiling height / elevation
  scale: number;               // 02: 0.1 to 30.0x Uniform billboard / prop scale multiplier
  scaleX: number;              // 03: 0.1 to 30.0x Width scale multiplier
  scaleY: number;              // 04: 0.1 to 30.0x Height scale multiplier
  scaleZ: number;              // 05: 0.1 to 30.0x Depth scale multiplier
  offsetX: number;             // 06: -50.0 to 50.0m Lateral left/right position offset
  offsetZ: number;             // 07: -50.0 to 50.0m Forward/backward depth offset
  rotationY: number;           // 08: -180° to 180° Horizontal Yaw orientation
  rotationX: number;           // 09: -90° to 90° Pitch / Tilt angle
  rotationZ: number;           // 10: -180° to 180° Bank / Roll angle
  billboardMode: StagePropBillboardMode; // 11: Auto-face camera mode
  emissiveBoost: number;       // 12: 0.0 to 5.0x Screen glow / emissive brightness boost
  doubleSided: boolean;        // 13: Render both front & back sides of billboard
  opacity: number;             // 14: 0.05 to 1.0 Hologram / screen transparency
}

export interface StageAdvancedConfig {
  stageMode?: 'kawaii360' | 'modular';
  modularVariant?: ModularStageVariant;
  kawaiiBackdrop?: StageBackdrop;
  kawaiiFloorFog?: boolean;
  kawaiiProperties?: StageProperties;
  stageAutoLuminous?: StageAutoLuminousConfig;
  floorReflection?: StageFloorReflectionConfig;
  stagePropTransform?: StagePropTransformConfig;
  tvScreenMode?: 'live' | 'original';
  tvScreenFit?: 'cover' | 'stretch';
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
  // Architectural polish & customization
  wallStyle?: ModularWallStyle;
  ceilingStyle?: ModularCeilingStyle;
  trimStyle?: ModularTrimStyle;
  accentMetal?: ModularAccentMetal;
  envMood?: ModularEnvMood;
  plinthEnabled?: boolean;
  plinthRadius?: number;
  plinthHeight?: number;
  particleMotion?: ModularParticleMotion;
  wallColor?: string;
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

export type ResolutionPreset =
  | 'custom'
  | '1080p_60'
  | '1080p_30'
  | '720p_60'
  | '720p_30'
  | 'native_60'
  | 'native_30'
  | 'true_native_25'
  | 'true_native_30'
  | 'true_native_35'
  | 'true_native_40'
  | 'true_native_45'
  | 'true_native_60';
