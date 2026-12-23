import * as THREE from 'three';
import {
  JigglePartToggles,
  LoadedMMDModel,
  PhysicsFrameTelemetry,
  TapJiggleZone,
  BhhUnifiedCustomPreset,
  BhhUnifiedJiggleConfig,
  BhhUnifiedPresetId,
  ZZZPartKey,
} from '../../types';
import { MMDShaderUniforms } from '../ShaderLibrary';
import { isBreastBone, isGluteBone } from '../PMXParser';
import {
  BlenderTailNodeState,
  applyCapeSheetCoherence,
  applyTailChainCoherence,
  calibrateHairFringeFlags,
  calibrateSkirtOutwardDirs,
  combatRailClamp,
  computeAnatomicalLocalTail,
  sampleNodePoseVelocity,
  shapeVelocityZZZ,
  stepAnisotropicSecondOrder3D,
  stepBlenderTailBone,
  stepSecondOrder3D,
} from './BhhJiggleMath';
import {
  BodyColliderWorld,
  BodyCollisionParams,
  DEFAULT_BODY_COLLISION_PARAMS,
  WholeBodyBoneRefs,
  buildNodeBodyCalib,
  createBodyColliderWorld,
  createWholeBodyBoneRefs,
  updateBodyColliderWorld,
} from './BhhBodyColliderWorld';
import {
  buildPmxBonePhysicsMap,
  calibrateBodyWorldFromPmx,
  inferPmxDynamicBoneKind,
} from './BhhPmxPhysicsGuide';

export const STORAGE_KEY_SOFT_BODY_PHYSICS = 'mmd_studio_soft_body_physics_v1';
export const STORAGE_KEY_SOFT_BODY_CUSTOM_PRESETS = 'mmd_studio_soft_body_custom_presets_v1';
const LEGACY_STORAGE_KEY_BHH_PHYSICS = 'mmd_studio_bhh_unified_jiggle_v1';
const LEGACY_STORAGE_KEY_BHH_CUSTOM_PRESETS = 'mmd_studio_bhh_unified_custom_presets_v1';

/**
 * Exact ray vs. capsule intersection test (zero GC).
 * Returns distance along ray (>= 0) or Infinity if missed.
 */
export function testRayCapsuleHit(
  ray: THREE.Ray,
  ax: number,
  ay: number,
  az: number,
  bx: number,
  by: number,
  bz: number,
  radius: number,
  outHit: THREE.Vector3
): number {
  const ox = ray.origin.x;
  const oy = ray.origin.y;
  const oz = ray.origin.z;
  const dx = ray.direction.x;
  const dy = ray.direction.y;
  const dz = ray.direction.z;

  const ux = bx - ax;
  const uy = by - ay;
  const uz = bz - az;
  const vx = ox - ax;
  const vy = oy - ay;
  const vz = oz - az;

  const a = ux * ux + uy * uy + uz * uz;
  const b = ux * dx + uy * dy + uz * dz;
  const c = dx * dx + dy * dy + dz * dz;
  const d = ux * vx + uy * vy + uz * vz;
  const e = dx * vx + dy * vy + dz * vz;

  let sN: number;
  let sD = a * c - b * b;
  let tN: number;
  let tD = sD;

  if (a < 1e-8) {
    sN = 0;
    sD = 1;
    tN = -e;
    tD = c;
  } else {
    sN = b * e - c * d;
    tN = a * e - b * d;
    if (sD < 1e-8) {
      sN = 0;
      sD = 1;
      tN = -e;
      tD = c;
    } else if (sN < 0) {
      sN = 0;
      tN = -e;
      tD = c;
    } else if (sN > sD) {
      sN = sD;
      tN = -e + b;
      tD = c;
    }
  }

  let tC = tD > 1e-8 ? tN / tD : 0;
  if (tC < 0) {
    tC = 0;
    if (a < 1e-8) sN = 0;
    else if (-d < 0) sN = 0;
    else if (-d > a) sN = sD;
    else {
      sN = -d;
      sD = a;
    }
  }

  const sC = sD > 1e-8 ? Math.max(0, Math.min(1, sN / sD)) : 0;
  const cx = ax + ux * sC;
  const cy = ay + uy * sC;
  const cz = az + uz * sC;
  const px = ox + dx * tC;
  const py = oy + dy * tC;
  const pz = oz + dz * tC;

  const distSq = (px - cx) * (px - cx) + (py - cy) * (py - cy) + (pz - cz) * (pz - cz);
  const rSq = radius * radius;
  if (distSq > rSq) return Infinity;
  const hitT = Math.max(0, tC - Math.sqrt(Math.max(0, rSq - distSq)));
  outHit.set(ox + dx * hitT, oy + dy * hitT, oz + dz * hitT);
  return hitT;
}

// Zero-GC pre-allocated math scratch objects
const _chestPos = new THREE.Vector3();
const _hipPos = new THREE.Vector3();
const _chestQuat = new THREE.Quaternion();
const _hipQuat = new THREE.Quaternion();
const _invChestQuat = new THREE.Quaternion();
const _invHipQuat = new THREE.Quaternion();
const _deltaQuat = new THREE.Quaternion();
const _thighPosL = new THREE.Vector3();
const _thighPosR = new THREE.Vector3();
const _thighVelL = new THREE.Vector3();
const _thighVelR = new THREE.Vector3();
const _anchorChestL = new THREE.Vector3();
const _anchorChestR = new THREE.Vector3();
const _anchorHipL = new THREE.Vector3();
const _anchorHipR = new THREE.Vector3();
const _anchorBelly = new THREE.Vector3();
const _velChestL = new THREE.Vector3();
const _velChestR = new THREE.Vector3();
const _velHipL = new THREE.Vector3();
const _velHipR = new THREE.Vector3();
const _velBelly = new THREE.Vector3();
const _tmpOffset = new THREE.Vector3();
const _tmpImpulse = new THREE.Vector3();
const _localGravChest = new THREE.Vector3();
const _localGravHip = new THREE.Vector3();
const _midChestPreInvL = new THREE.Quaternion();
const _midChestPreInvR = new THREE.Quaternion();
const _midChestRelL = new THREE.Quaternion();
const _midChestRelR = new THREE.Quaternion();
const _midChestAvg = new THREE.Quaternion();
const _midParentQL = new THREE.Quaternion();
const _midParentQR = new THREE.Quaternion();
const _midParentInvL = new THREE.Quaternion();
const _midParentInvR = new THREE.Quaternion();
const _windWorld = new THREE.Vector3();
const _centrifugalVec = new THREE.Vector3();
const _spineAxis = new THREE.Vector3();
const _upVec = new THREE.Vector3(0, 1, 0);
const _hipUp = new THREE.Vector3(0, 1, 0);
const _hipRight = new THREE.Vector3(1, 0, 0);
const _sbQuat = new THREE.Quaternion();
const _pelvisEuler = new THREE.Euler(0, 0, 0, 'YXZ');
const _waistEuler = new THREE.Euler(0, 0, 0, 'YXZ');
const _telDirA = new THREE.Vector3();
const _telDirB = new THREE.Vector3();
const _telBoneHead = new THREE.Vector3();
const _telThighL = new THREE.Vector3();
const _telThighR = new THREE.Vector3();
const _telThighAxisL = new THREE.Vector3();
const _telThighAxisR = new THREE.Vector3();
const _inertialTmp = new THREE.Vector3();
const _wallDispLocal = new THREE.Vector3();
const _tailAxis = new THREE.Vector3();
const _tailLat = new THREE.Vector3();
const _tailVert = new THREE.Vector3();
const _tailWaveVec = new THREE.Vector3();
const _tailPoseQuat = new THREE.Quaternion();
const _wallVelLocal = new THREE.Vector3();
const _stepLocalDir = new THREE.Vector3();
const _facePos = new THREE.Vector3();
const _faceQuat = new THREE.Quaternion();
const _invFaceQuat = new THREE.Quaternion();
const _anchorFace = new THREE.Vector3();
const _velFace = new THREE.Vector3();

export type BhhUnifiedNumericKey = Exclude<
  keyof BhhUnifiedJiggleConfig,
  'enabled' | 'presetId' | 'parts'
>;

export type BhhBlenderPureNumericKey =
  | 'bpChestGravity'
  | 'bpChestSwingArc'
  | 'bpChestInertia'
  | 'bpClothGravity'
  | 'bpClothBendLimit'
  | 'bpClothDrag'
  | 'bpChainFollow'
  | 'bpHairGravity'
  | 'bpGluteGravity'
  | 'bpMotionDeadzone'
  | 'bpAccelBandwidth'
  | 'bpBoneLengthLock';

export type BhhWholeBodyNumericKey =
  | 'wcGlobalStrength'
  | 'wcBodyPadding'
  | 'wcSkirtEnable'
  | 'wcHairEnable'
  | 'wcTailEnable'
  | 'wcArmHandPush'
  | 'wcTorsoGuard'
  | 'wcLegGuard'
  | 'wcBreastShield'
  | 'wcSlideSmoothness'
  | 'wcAntiTunnelPasses'
  | 'wcRestClearance';

export type BhhUnifiedPresetNumericKey = Exclude<
  BhhUnifiedNumericKey,
  BhhBlenderPureNumericKey | BhhWholeBodyNumericKey
>;

export const DEFAULT_BHH_BLENDER_PURE_PROPS: Record<BhhBlenderPureNumericKey, number> = {
  bpChestGravity: 0.18,
  bpChestSwingArc: 1.02,
  bpChestInertia: 1.04,
  bpClothGravity: 0.50,
  bpClothBendLimit: 1.0,
  bpClothDrag: 0.98,
  bpChainFollow: 0.06,
  bpHairGravity: 0.34,
  bpGluteGravity: 0.22,
  bpMotionDeadzone: 1.0,
  bpAccelBandwidth: 1.0,
  bpBoneLengthLock: 0.95,
};

export const DEFAULT_BHH_WHOLE_BODY_PROPS: Record<BhhWholeBodyNumericKey, number> = {
  wcGlobalStrength: 1.05,
  wcBodyPadding: 1.0,
  wcSkirtEnable: 1.0,
  wcHairEnable: 1.0,
  wcTailEnable: 1.0,
  wcArmHandPush: 1.0,
  wcTorsoGuard: 1.10,
  wcLegGuard: 1.08,
  wcBreastShield: 1.15,
  wcSlideSmoothness: 0.78,
  wcAntiTunnelPasses: 2,
  wcRestClearance: 0.94,
};

export const DEFAULT_BHH_PART_OVERRIDES: JigglePartToggles = {
  boobs: { enabled: true, intensity: 1.0, locked: false },
  ass: { enabled: true, intensity: 1.0, locked: false },
  thighs: { enabled: true, intensity: 1.0, locked: false },
  belly: { enabled: true, intensity: 1.0, locked: false },
  hair: { enabled: true, intensity: 1.0, locked: false },
  skirt: { enabled: true, intensity: 1.0, locked: false },
  arms: { enabled: true, intensity: 1.0, locked: false },
  head: { enabled: true, intensity: 1.0, locked: false },
  tail: { enabled: true, intensity: 1.0, locked: false },
};

export const DEFAULT_BHH_ZZZ_PART_OVERRIDES = DEFAULT_BHH_PART_OVERRIDES;

export function cloneBhhPartOverrides(src?: Partial<JigglePartToggles>): JigglePartToggles {
  const out: JigglePartToggles = {
    boobs: { ...DEFAULT_BHH_PART_OVERRIDES.boobs },
    ass: { ...DEFAULT_BHH_PART_OVERRIDES.ass },
    thighs: { ...DEFAULT_BHH_PART_OVERRIDES.thighs },
    belly: { ...DEFAULT_BHH_PART_OVERRIDES.belly },
    hair: { ...DEFAULT_BHH_PART_OVERRIDES.hair },
    skirt: { ...DEFAULT_BHH_PART_OVERRIDES.skirt },
    arms: { ...DEFAULT_BHH_PART_OVERRIDES.arms },
    head: { ...DEFAULT_BHH_PART_OVERRIDES.head },
    tail: { ...DEFAULT_BHH_PART_OVERRIDES.tail },
  };
  if (src) {
    (Object.keys(out) as ZZZPartKey[]).forEach((k) => {
      if (src[k]) {
        out[k] = {
          enabled: typeof src[k]!.enabled === 'boolean' ? src[k]!.enabled : out[k].enabled,
          intensity:
            typeof src[k]!.intensity === 'number'
              ? THREE.MathUtils.clamp(src[k]!.intensity, 0.2, 2.0)
              : out[k].intensity,
          locked: Boolean(src[k]!.locked),
        };
      }
    });
  }
  return out;
}

const LEGACY_PRESET_ID_MAP: Record<string, BhhUnifiedPresetId> = {
  natural_balance: 'natural_balance',
  soft_heavy: 'soft_heavy',
  lively_bounce: 'lively_bounce',
  firm_dance: 'firm_dance',
  zzz_signature: 'natural_balance',
  silk_smooth: 'natural_balance',
  soft_bouncy: 'soft_heavy',
  heavy_gelatin: 'soft_heavy',
  ultra_jelly: 'soft_heavy',
  heavy_realism: 'soft_heavy',
  turnaround_max: 'lively_bounce',
  anime_bounce: 'lively_bounce',
  athletic_tight: 'firm_dance',
  dancer_tight: 'firm_dance',
};

export function resolveBhhUnifiedPresetId(
  rawId: unknown,
  fallback: BhhUnifiedPresetId = 'natural_balance'
): BhhUnifiedPresetId {
  if (typeof rawId === 'string' && rawId in LEGACY_PRESET_ID_MAP) {
    return LEGACY_PRESET_ID_MAP[rawId];
  }
  return fallback in LEGACY_PRESET_ID_MAP ? LEGACY_PRESET_ID_MAP[fallback] : 'natural_balance';
}

export const BHH_UNIFIED_PRESETS: Record<
  BhhUnifiedPresetId,
  {
    label: string;
    tag: string;
    summary: string;
    values: Record<BhhUnifiedPresetNumericKey, number>;
    extra?: Partial<Record<BhhBlenderPureNumericKey | BhhWholeBodyNumericKey, number>>;
  }
> = {
  natural_balance: {
    label: 'Natural Studio',
    tag: 'Default',
    summary: 'Realistic weight drop, smooth upward rebound, balanced hips/bust & zero idle tremor.',
    values: {
      masterStrength: 1.0,
      baseFrequency: 3.15,
      dampingRatio: 0.26,
      linearSensitivity: 1.02,
      angularSensitivity: 0.98,
      transientPunch: 0.92,
      substepPrecision: 2,
      maxDisplacement: 0.85,
      chestRecoil: 1.04,
      gluteRecoil: 1.06,
      centrifugalWhip: 0.98,
      verticalStiffnessRatio: 0.90,
      horizontalStiffnessRatio: 1.04,
      depthStiffnessRatio: 1.08,
      squashStretchGain: 0.96,
      poissonVolumeBulge: 0.92,
      gravityWeight: 0.68,
      reboundAsymmetry: 1.12,
      chestBounce: 1.08,
      chestDamping: 1.0,
      chestSwayLateral: 1.0,
      chestCleavagePinch: 0.90,
      chestUpwardLiftBias: 0.04,
      chestPhaseOffset: 0.14,
      chestRippleAmp: 0.84,
      chestRippleFreq: 1.14,
      gluteBounce: 1.12,
      gluteDamping: 1.0,
      gluteSpreadX: 1.04,
      gluteStepImpact: 1.04,
      gluteRippleAmp: 0.82,
      pelvisCounterSway: 0.30,
      waistTwistInertia: 0.26,
      gluteGravityPull: 0.68,
      thighSoftness: 0.80,
      thighStepShock: 0.92,
      thighVolumeBulge: 0.86,
      bellyJiggle: 0.56,
      bellyBreathDepth: 0.65,
      bellyBreathRate: 0.95,
      hairFlow: 1.06,
      hairChainLag: 0.96,
      hairAirDrag: 0.98,
      skirtFlare: 1.04,
      skirtCentrifugal: 1.02,
      armFollowThrough: 0.22,
      headFollowThrough: 0.18,
      chestColliderCushion: 1.05,
      hipColliderCushion: 1.05,
      skirtLegCollision: 1.08,
      windTurbulence: 0.10,
      touchPokePower: 1.0,
      cameraSwipeInertia: 0.95,
    },
  },
  soft_heavy: {
    label: 'Soft & Heavy',
    tag: 'Weighty',
    summary: 'Fuller anatomical weight, deeper downward stretch on landings, slower rich rebound.',
    values: {
      masterStrength: 1.08,
      baseFrequency: 2.35,
      dampingRatio: 0.21,
      linearSensitivity: 1.16,
      angularSensitivity: 1.10,
      transientPunch: 0.90,
      substepPrecision: 2,
      maxDisplacement: 1.02,
      chestRecoil: 0.94,
      gluteRecoil: 0.96,
      centrifugalWhip: 1.08,
      verticalStiffnessRatio: 0.84,
      horizontalStiffnessRatio: 0.96,
      depthStiffnessRatio: 1.04,
      squashStretchGain: 1.18,
      poissonVolumeBulge: 1.08,
      gravityWeight: 0.88,
      reboundAsymmetry: 1.05,
      chestBounce: 1.32,
      chestDamping: 0.94,
      chestSwayLateral: 1.14,
      chestCleavagePinch: 1.02,
      chestUpwardLiftBias: -0.06,
      chestPhaseOffset: 0.20,
      chestRippleAmp: 1.10,
      chestRippleFreq: 1.08,
      gluteBounce: 1.34,
      gluteDamping: 0.94,
      gluteSpreadX: 1.12,
      gluteStepImpact: 1.18,
      gluteRippleAmp: 1.06,
      pelvisCounterSway: 0.36,
      waistTwistInertia: 0.32,
      gluteGravityPull: 0.88,
      thighSoftness: 1.06,
      thighStepShock: 1.16,
      thighVolumeBulge: 1.02,
      bellyJiggle: 0.82,
      bellyBreathDepth: 0.85,
      bellyBreathRate: 0.90,
      hairFlow: 1.08,
      hairChainLag: 0.98,
      hairAirDrag: 0.94,
      skirtFlare: 1.05,
      skirtCentrifugal: 1.08,
      armFollowThrough: 0.24,
      headFollowThrough: 0.20,
      chestColliderCushion: 1.02,
      hipColliderCushion: 1.02,
      skirtLegCollision: 1.08,
      windTurbulence: 0.10,
      touchPokePower: 1.08,
      cameraSwipeInertia: 0.96,
    },
    extra: {
      bpChestGravity: 0.23,
      bpGluteGravity: 0.28,
      bpChestSwingArc: 1.16,
      bpClothBendLimit: 1.12,
      bpChestInertia: 1.12,
    },
  },
  lively_bounce: {
    label: 'Lively Dance',
    tag: 'Expressive',
    summary: 'Snappy upward pop, fluid choreography momentum, expressive hair & skirt spin flare.',
    values: {
      masterStrength: 1.04,
      baseFrequency: 3.55,
      dampingRatio: 0.23,
      linearSensitivity: 1.10,
      angularSensitivity: 1.12,
      transientPunch: 1.10,
      substepPrecision: 2,
      maxDisplacement: 0.98,
      chestRecoil: 1.14,
      gluteRecoil: 1.16,
      centrifugalWhip: 1.24,
      verticalStiffnessRatio: 0.96,
      horizontalStiffnessRatio: 0.98,
      depthStiffnessRatio: 1.10,
      squashStretchGain: 1.06,
      poissonVolumeBulge: 0.98,
      gravityWeight: 0.58,
      reboundAsymmetry: 1.24,
      chestBounce: 1.24,
      chestDamping: 0.96,
      chestSwayLateral: 1.10,
      chestCleavagePinch: 1.00,
      chestUpwardLiftBias: 0.12,
      chestPhaseOffset: 0.18,
      chestRippleAmp: 0.96,
      chestRippleFreq: 1.22,
      gluteBounce: 1.22,
      gluteDamping: 0.96,
      gluteSpreadX: 1.08,
      gluteStepImpact: 1.12,
      gluteRippleAmp: 0.92,
      pelvisCounterSway: 0.36,
      waistTwistInertia: 0.34,
      gluteGravityPull: 0.58,
      thighSoftness: 0.96,
      thighStepShock: 1.04,
      thighVolumeBulge: 0.94,
      bellyJiggle: 0.72,
      bellyBreathDepth: 0.75,
      bellyBreathRate: 1.05,
      hairFlow: 1.24,
      hairChainLag: 1.06,
      hairAirDrag: 1.02,
      skirtFlare: 1.24,
      skirtCentrifugal: 1.26,
      armFollowThrough: 0.25,
      headFollowThrough: 0.20,
      chestColliderCushion: 1.05,
      hipColliderCushion: 1.05,
      skirtLegCollision: 1.12,
      windTurbulence: 0.14,
      touchPokePower: 1.10,
      cameraSwipeInertia: 1.02,
    },
    extra: {
      bpChestSwingArc: 1.12,
      bpClothBendLimit: 1.14,
      bpChestInertia: 1.10,
    },
  },
  firm_dance: {
    label: 'Firm & Tight',
    tag: 'Athletic',
    summary: 'Crisp athletic control with fast settle and minimal overshoot for high-speed routines.',
    values: {
      masterStrength: 0.88,
      baseFrequency: 4.65,
      dampingRatio: 0.35,
      linearSensitivity: 0.85,
      angularSensitivity: 0.86,
      transientPunch: 1.0,
      substepPrecision: 2,
      maxDisplacement: 0.66,
      chestRecoil: 1.24,
      gluteRecoil: 1.26,
      centrifugalWhip: 0.92,
      verticalStiffnessRatio: 1.10,
      horizontalStiffnessRatio: 1.12,
      depthStiffnessRatio: 1.18,
      squashStretchGain: 0.68,
      poissonVolumeBulge: 0.72,
      gravityWeight: 0.48,
      reboundAsymmetry: 1.22,
      chestBounce: 0.84,
      chestDamping: 1.14,
      chestSwayLateral: 0.80,
      chestCleavagePinch: 0.74,
      chestUpwardLiftBias: 0.12,
      chestPhaseOffset: 0.10,
      chestRippleAmp: 0.54,
      chestRippleFreq: 1.22,
      gluteBounce: 0.88,
      gluteDamping: 1.16,
      gluteSpreadX: 0.82,
      gluteStepImpact: 0.86,
      gluteRippleAmp: 0.52,
      pelvisCounterSway: 0.24,
      waistTwistInertia: 0.22,
      gluteGravityPull: 0.48,
      thighSoftness: 0.64,
      thighStepShock: 0.72,
      thighVolumeBulge: 0.66,
      bellyJiggle: 0.46,
      bellyBreathDepth: 0.54,
      bellyBreathRate: 1.10,
      hairFlow: 1.04,
      hairChainLag: 0.92,
      hairAirDrag: 0.94,
      skirtFlare: 0.98,
      skirtCentrifugal: 0.98,
      armFollowThrough: 0.16,
      headFollowThrough: 0.14,
      chestColliderCushion: 1.12,
      hipColliderCushion: 1.12,
      skirtLegCollision: 1.16,
      windTurbulence: 0.10,
      touchPokePower: 0.92,
      cameraSwipeInertia: 0.80,
    },
    extra: {
      bpChestGravity: 0.12,
      bpGluteGravity: 0.15,
      bpChestSwingArc: 0.84,
      bpClothBendLimit: 0.88,
      bpChestInertia: 0.88,
    },
  },
};

export const BHH_UNIFIED_PRESET_ORDER: BhhUnifiedPresetId[] = [
  'natural_balance',
  'soft_heavy',
  'lively_bounce',
  'firm_dance',
];

export const BHH_UNIFIED_NUMERIC_BOUNDS: Record<BhhUnifiedNumericKey, [number, number]> = {
  masterStrength: [0.0, 2.5],
  baseFrequency: [1.0, 9.0],
  dampingRatio: [0.04, 0.9],
  linearSensitivity: [0.0, 2.5],
  angularSensitivity: [0.0, 2.5],
  transientPunch: [0.0, 2.5],
  substepPrecision: [1, 4],
  maxDisplacement: [0.25, 1.8],
  chestRecoil: [0.5, 2.0],
  gluteRecoil: [0.5, 2.0],
  centrifugalWhip: [0.0, 2.5],
  verticalStiffnessRatio: [0.4, 2.0],
  horizontalStiffnessRatio: [0.4, 2.0],
  depthStiffnessRatio: [0.4, 2.0],
  squashStretchGain: [0.0, 2.2],
  poissonVolumeBulge: [0.0, 1.6],
  gravityWeight: [0.0, 1.8],
  reboundAsymmetry: [0.5, 2.2],
  chestBounce: [0.0, 2.5],
  chestDamping: [0.4, 2.0],
  chestSwayLateral: [0.0, 2.2],
  chestCleavagePinch: [0.0, 2.0],
  chestUpwardLiftBias: [-0.6, 1.0],
  chestPhaseOffset: [0.0, 1.5],
  chestRippleAmp: [0.0, 2.5],
  chestRippleFreq: [0.6, 2.2],
  gluteBounce: [0.0, 2.5],
  gluteDamping: [0.4, 2.0],
  gluteSpreadX: [0.0, 2.2],
  gluteStepImpact: [0.0, 2.5],
  gluteRippleAmp: [0.0, 2.5],
  pelvisCounterSway: [0.0, 2.0],
  waistTwistInertia: [0.0, 2.0],
  gluteGravityPull: [0.0, 1.8],
  thighSoftness: [0.0, 2.5],
  thighStepShock: [0.0, 2.5],
  thighVolumeBulge: [0.0, 2.0],
  bellyJiggle: [0.0, 2.2],
  bellyBreathDepth: [0.0, 2.0],
  bellyBreathRate: [0.4, 2.5],
  hairFlow: [0.0, 2.5],
  hairChainLag: [0.0, 1.8],
  hairAirDrag: [0.2, 2.0],
  skirtFlare: [0.0, 2.5],
  skirtCentrifugal: [0.0, 2.5],
  armFollowThrough: [0.0, 2.0],
  headFollowThrough: [0.0, 2.0],
  chestColliderCushion: [0.0, 1.6],
  hipColliderCushion: [0.0, 1.6],
  skirtLegCollision: [0.0, 1.6],
  windTurbulence: [0.0, 2.5],
  touchPokePower: [0.2, 2.5],
  cameraSwipeInertia: [0.0, 2.5],
  bpChestGravity: [0.0, 1.5],
  bpChestSwingArc: [0.3, 1.8],
  bpChestInertia: [0.2, 2.0],
  bpClothGravity: [0.0, 1.8],
  bpClothBendLimit: [0.3, 1.8],
  bpClothDrag: [0.2, 2.0],
  bpChainFollow: [0.0, 0.4],
  bpHairGravity: [0.0, 1.5],
  bpGluteGravity: [0.0, 1.5],
  bpMotionDeadzone: [0.0, 2.5],
  bpAccelBandwidth: [0.3, 2.0],
  bpBoneLengthLock: [0.5, 1.0],
  wcGlobalStrength: [0.0, 1.6],
  wcBodyPadding: [0.5, 1.5],
  wcSkirtEnable: [0.0, 1.5],
  wcHairEnable: [0.0, 1.5],
  wcTailEnable: [0.0, 1.5],
  wcArmHandPush: [0.0, 1.8],
  wcTorsoGuard: [0.0, 1.8],
  wcLegGuard: [0.0, 1.8],
  wcBreastShield: [0.0, 1.8],
  wcSlideSmoothness: [0.1, 1.0],
  wcAntiTunnelPasses: [1, 3],
  wcRestClearance: [0.6, 1.2],
};

export function createBhhUnifiedPresetConfig(
  presetId: BhhUnifiedPresetId | string = 'natural_balance',
  parts?: Partial<JigglePartToggles>,
  enabled = true
): BhhUnifiedJiggleConfig {
  const safeId = resolveBhhUnifiedPresetId(presetId, 'natural_balance');
  const preset = BHH_UNIFIED_PRESETS[safeId];
  return {
    enabled,
    presetId: safeId,
    ...DEFAULT_BHH_BLENDER_PURE_PROPS,
    ...DEFAULT_BHH_WHOLE_BODY_PROPS,
    ...preset.values,
    ...(preset.extra || {}),
    parts: cloneBhhPartOverrides(parts),
  };
}

export const DEFAULT_BHH_JIGGLE_CONFIG: BhhUnifiedJiggleConfig = createBhhUnifiedPresetConfig('natural_balance');

export function sanitizeBhhUnifiedPhysicsConfig(
  raw: Partial<BhhUnifiedJiggleConfig>,
  fallback: BhhUnifiedJiggleConfig = DEFAULT_BHH_JIGGLE_CONFIG
): BhhUnifiedJiggleConfig {
  const presetId = resolveBhhUnifiedPresetId(raw.presetId, resolveBhhUnifiedPresetId(fallback.presetId));
  const presetBase = createBhhUnifiedPresetConfig(presetId, raw.parts ?? fallback.parts);
  const out: BhhUnifiedJiggleConfig = {
    ...presetBase,
    ...fallback,
    presetId,
    enabled: typeof raw.enabled === 'boolean' ? raw.enabled : fallback.enabled,
    parts: cloneBhhPartOverrides(raw.parts ?? fallback.parts),
  };

  (Object.keys(BHH_UNIFIED_NUMERIC_BOUNDS) as BhhUnifiedNumericKey[]).forEach((key) => {
    const val = raw[key];
    if (typeof val === 'number' && Number.isFinite(val)) {
      const [lo, hi] = BHH_UNIFIED_NUMERIC_BOUNDS[key];
      out[key] =
        key === 'substepPrecision'
          ? Math.round(THREE.MathUtils.clamp(val, lo, hi))
          : Number(THREE.MathUtils.clamp(val, lo, hi).toFixed(4));
    }
  });

  return out;
}

export function loadSavedBhhUnifiedPhysics(): BhhUnifiedJiggleConfig {
  try {
    const raw =
      localStorage.getItem(STORAGE_KEY_SOFT_BODY_PHYSICS) ||
      localStorage.getItem(LEGACY_STORAGE_KEY_BHH_PHYSICS);
    if (raw) {
      return sanitizeBhhUnifiedPhysicsConfig(JSON.parse(raw), DEFAULT_BHH_JIGGLE_CONFIG);
    }
  } catch {
    // Ignore storage read errors
  }
  return { ...DEFAULT_BHH_JIGGLE_CONFIG, parts: cloneBhhPartOverrides(DEFAULT_BHH_JIGGLE_CONFIG.parts) };
}

export function saveBhhUnifiedPhysics(cfg: BhhUnifiedJiggleConfig): void {
  try {
    localStorage.setItem(STORAGE_KEY_SOFT_BODY_PHYSICS, JSON.stringify(cfg));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadSavedBhhCustomUnifiedPresets(): BhhUnifiedCustomPreset[] {
  const out: BhhUnifiedCustomPreset[] = [];
  const seenIds = new Set<string>();
  try {
    const raw =
      localStorage.getItem(STORAGE_KEY_SOFT_BODY_CUSTOM_PRESETS) ||
      localStorage.getItem(LEGACY_STORAGE_KEY_BHH_CUSTOM_PRESETS);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        for (const item of parsed) {
          if (!item || typeof item.id !== 'string' || typeof item.name !== 'string' || !item.config) continue;
          if (seenIds.has(item.id)) continue;
          seenIds.add(item.id);
          out.push({
            id: String(item.id),
            name: String(item.name).slice(0, 48),
            basedOn: resolveBhhUnifiedPresetId(item.basedOn),
            config: sanitizeBhhUnifiedPhysicsConfig(item.config),
            createdAt: typeof item.createdAt === 'number' ? item.createdAt : Date.now(),
          });
        }
      }
      return out;
    }
  } catch {
    // Ignore storage read errors
  }
  return out;
}

export function saveBhhCustomUnifiedPresets(list: BhhUnifiedCustomPreset[]): void {
  try {
    localStorage.setItem(STORAGE_KEY_SOFT_BODY_CUSTOM_PRESETS, JSON.stringify(list));
  } catch {
    // Ignore storage quota errors
  }
}

export function exportBhhUnifiedPresetCode(cfg: BhhUnifiedJiggleConfig, name?: string): string {
  const payload = {
    engine: 'soft_body_physics',
    ...(name ? { name: name.trim() } : {}),
    ...cfg,
    parts: cloneBhhPartOverrides(cfg.parts),
  };
  return JSON.stringify(payload);
}

export function parseBhhUnifiedPresetCode(
  rawCode: string,
  fallback: BhhUnifiedJiggleConfig = DEFAULT_BHH_JIGGLE_CONFIG
): { config: BhhUnifiedJiggleConfig; name?: string } {
  let trimmed = rawCode.trim();
  if (!trimmed) {
    throw new Error('Kotak kod kosong. Tampal kod preset Soft Body Physics terlebih dahulu.');
  }
  trimmed = trimmed.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();

  let parsed: unknown;
  try {
    parsed = JSON.parse(trimmed);
  } catch {
    throw new Error('Kod preset tidak sah. Pastikan anda menyalin JSON penuh dari { hingga }.');
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('Format kod preset tidak sah.');
  }

  const obj = parsed as Record<string, unknown> & {
    name?: unknown;
    values?: Record<string, unknown>;
    config?: Record<string, unknown>;
  };
  const sourceFields =
    obj.config && typeof obj.config === 'object'
      ? obj.config
      : obj.values && typeof obj.values === 'object'
        ? obj.values
        : obj;

  const config = sanitizeBhhUnifiedPhysicsConfig(sourceFields as Partial<BhhUnifiedJiggleConfig>, fallback);
  const name = typeof obj.name === 'string' && obj.name.trim() ? obj.name.trim().slice(0, 48) : undefined;
  return { config, name };
}

export class BhhUnifiedJiggleEngine {
  private nodes: BlenderTailNodeState[] = [];
  private lastWrittenQuats: THREE.Quaternion[] = [];
  private lastWrittenValid: boolean[] = [];
  private chestRefBone: THREE.Bone | null = null;
  private hipRefBone: THREE.Bone | null = null;
  private pelvisRotBone: THREE.Bone | null = null;
  private waistRotBone: THREE.Bone | null = null;
  private leftThighBone: THREE.Bone | null = null;
  private rightThighBone: THREE.Bone | null = null;
  private leftKneeBone: THREE.Bone | null = null;
  private rightKneeBone: THREE.Bone | null = null;
  private headRefBone: THREE.Bone | null = null;
  private rootRef: THREE.Object3D | null = null;
  private bodyWorld: BodyColliderWorld = createBodyColliderWorld();
  private bodyBoneRefs: WholeBodyBoneRefs = createWholeBodyBoneRefs();
  private bodyColParams: BodyCollisionParams = { ...DEFAULT_BODY_COLLISION_PARAMS };
  private smoothBodyActivity = 0;

  private hasChestBones = false;
  private hasHipBones = false;
  private hasHumanoidBody = true;
  private capeNodes: BlenderTailNodeState[] = [];
  private tailNodes: BlenderTailNodeState[] = [];
  private baseChestHalfX = 0.068;
  private baseHipHalfX = 0.068;
  private chestHalfX = 0.068;
  private hipHalfX = 0.068;

  private prevChestAnchorL = new THREE.Vector3();
  private prevChestAnchorR = new THREE.Vector3();
  private prevHipAnchorL = new THREE.Vector3();
  private prevHipAnchorR = new THREE.Vector3();
  private prevBellyAnchor = new THREE.Vector3();
  private prevFaceAnchor = new THREE.Vector3();
  private prevThighPosL = new THREE.Vector3();
  private prevThighPosR = new THREE.Vector3();
  private prevChestQuat = new THREE.Quaternion();
  private prevHipQuat = new THREE.Quaternion();
  private lastChestQuat = new THREE.Quaternion();
  private lastHipQuat = new THREE.Quaternion();
  private lastHeadQuat = new THREE.Quaternion();
  private smoothThighVelY = [0, 0];
  private prevSmoothThighVelY = [0, 0];
  private stepShockL = 0;
  private stepShockR = 0;
  private initialized = false;
  private clockSec = 0;

  private smoothVelChestL = new THREE.Vector3();
  private smoothVelChestR = new THREE.Vector3();
  private smoothVelHipL = new THREE.Vector3();
  private smoothVelHipR = new THREE.Vector3();
  private smoothVelBelly = new THREE.Vector3();
  private smoothVelFace = new THREE.Vector3();
  private smoothVelThighL = new THREE.Vector3();
  private smoothVelThighR = new THREE.Vector3();

  private prevSmoothVelChestL = new THREE.Vector3();
  private prevSmoothVelChestR = new THREE.Vector3();
  private prevSmoothVelHipL = new THREE.Vector3();
  private prevSmoothVelHipR = new THREE.Vector3();
  private prevSmoothVelBelly = new THREE.Vector3();

  private chestInertialAccelL = new THREE.Vector3();
  private chestInertialAccelR = new THREE.Vector3();
  private hipInertialAccelL = new THREE.Vector3();
  private hipInertialAccelR = new THREE.Vector3();
  private bellyInertialAccel = new THREE.Vector3();

  private smoothPelvisEuler = new THREE.Vector3();
  private smoothWaistEuler = new THREE.Vector3();

  // Virtual world-space anatomical soft-tissue particles (layer 1 + GPU deformation)
  private chestSimL = new THREE.Vector3();
  private chestSimVelL = new THREE.Vector3();
  private chestSimR = new THREE.Vector3();
  private chestSimVelR = new THREE.Vector3();
  private hipSimL = new THREE.Vector3();
  private hipSimVelL = new THREE.Vector3();
  private hipSimR = new THREE.Vector3();
  private hipSimVelR = new THREE.Vector3();
  private thighSimL = new THREE.Vector3();
  private thighSimVelL = new THREE.Vector3();
  private thighSimR = new THREE.Vector3();
  private thighSimVelR = new THREE.Vector3();
  private bellySim = new THREE.Vector3();
  private bellySimVel = new THREE.Vector3();

  // Solved local shader offsets & phase ripples
  private chestDispL = new THREE.Vector3();
  private chestDispR = new THREE.Vector3();
  private chestWaveL = new THREE.Vector3();
  private chestWaveVelL = new THREE.Vector3();
  private chestWaveR = new THREE.Vector3();
  private chestWaveVelR = new THREE.Vector3();

  private hipDispL = new THREE.Vector3();
  private hipDispR = new THREE.Vector3();
  private hipWaveL = new THREE.Vector3();
  private hipWaveVelL = new THREE.Vector3();
  private hipWaveR = new THREE.Vector3();
  private hipWaveVelR = new THREE.Vector3();

  private thighDispL = new THREE.Vector3();
  private thighDispR = new THREE.Vector3();
  private bellyDisp = new THREE.Vector3();
  private faceSim = new THREE.Vector3();
  private faceSimVel = new THREE.Vector3();
  private faceDisp = new THREE.Vector3();

  private holdDriveActive = false;
  private holdDriveIsSwipe = false;
  private holdDriveZone: TapJiggleZone = 'all';
  private holdDriveAccel = new THREE.Vector3();
  private holdDriveYaw = 0;
  private lastTorsoYawRate = 0;
  private lastWindWorld = new THREE.Vector3();
  private maxTailDepth = 1;
  private tailWavePhase = 0;
  private tailSwimEnergy = 0;
  private tailWaveDir = 1;

  private _bhhRayHitTmp = new THREE.Vector3();

  get springBoneCount(): number {
    return this.nodes.length;
  }

  getDrivenBones(): THREE.Bone[] {
    const out: THREE.Bone[] = [];
    for (let i = 0; i < this.nodes.length; i++) {
      out.push(this.nodes[i].bone);
    }
    if (this.pelvisRotBone && !out.includes(this.pelvisRotBone)) {
      out.push(this.pelvisRotBone);
    }
    if (this.waistRotBone && !out.includes(this.waistRotBone)) {
      out.push(this.waistRotBone);
    }
    return out;
  }

  getColliderBones(): THREE.Bone[] {
    const out: THREE.Bone[] = [];
    const candidates = [
      this.chestRefBone,
      this.hipRefBone,
      this.pelvisRotBone,
      this.waistRotBone,
      this.leftThighBone,
      this.rightThighBone,
      this.leftKneeBone,
      this.rightKneeBone,
      this.headRefBone,
    ];
    for (let i = 0; i < candidates.length; i++) {
      const b = candidates[i];
      if (b && !out.includes(b)) out.push(b);
    }
    return out;
  }

  raycastDynamicNodes(
    ray: THREE.Ray,
    modelHeightScaled: number,
    outHit: THREE.Vector3,
    outZoneRef: { zone: TapJiggleZone }
  ): number {
    const h = Math.max(0.35, modelHeightScaled);
    let bestDist = Infinity;
    let bestKind: BlenderTailNodeState["kind"] | null = null;
    let bestSide = 0;
    for (let i = 0; i < this.nodes.length; i++) {
      const node = this.nodes[i];
      if (node.kind === "arm" || node.kind === "head") continue;
      node.bone.getWorldPosition(_tmpOffset);
      const ax = _tmpOffset.x;
      const ay = _tmpOffset.y;
      const az = _tmpOffset.z;
      const bx = node.tailInitialized ? node.simTailWorld.x : ax;
      const by = node.tailInitialized ? node.simTailWorld.y : ay;
      const bz = node.tailInitialized ? node.simTailWorld.z : az;
      const rad =
        node.kind === "chest"
          ? 0.072 * h
          : node.kind === "hip"
            ? 0.080 * h
            : node.kind === "skirt"
              ? 0.048 * h
              : node.kind === "tail"
                ? 0.046 * h
                : 0.036 * h;
      const t = testRayCapsuleHit(ray, ax, ay, az, bx, by, bz, rad, this._bhhRayHitTmp);
      if (t < bestDist) {
        bestDist = t;
        bestKind = node.kind;
        bestSide = node.side;
        outHit.copy(this._bhhRayHitTmp);
      }
    }
    if (bestKind) {
      if (bestKind === "chest") outZoneRef.zone = bestSide > 0 ? "chest_r" : "chest_l";
      else if (bestKind === "hip") outZoneRef.zone = bestSide > 0 ? "ass_r" : "ass_l";
      else if (bestKind === "hair") outZoneRef.zone = "hair";
      else if (bestKind === "skirt") outZoneRef.zone = "skirt";
      else if (bestKind === "tail") outZoneRef.zone = "tail";
    }
    return bestDist;
  }

  triggerPauseSuddenStop(config: BhhUnifiedJiggleConfig): number {
    if (!this.initialized || !config.enabled || config.masterStrength <= 0.001) return 0;
    const peakSpeed = Math.max(
      this.smoothVelChestL.length(),
      this.smoothVelChestR.length(),
      this.smoothVelHipL.length(),
      this.smoothVelHipR.length(),
      this.smoothVelThighL.length(),
      this.smoothVelThighR.length(),
      this.smoothVelFace.length()
    );
    const punchBoost = 1.0 + THREE.MathUtils.clamp(config.transientPunch, 0, 2.5) * 0.45;
    this.chestSimVelL.multiplyScalar(0.55).addScaledVector(this.smoothVelChestL, 0.28 * punchBoost);
    this.chestSimVelR.multiplyScalar(0.55).addScaledVector(this.smoothVelChestR, 0.28 * punchBoost);
    this.hipSimVelL.multiplyScalar(0.55).addScaledVector(this.smoothVelHipL, 0.28 * punchBoost);
    this.hipSimVelR.multiplyScalar(0.55).addScaledVector(this.smoothVelHipR, 0.28 * punchBoost);
    this.bellySimVel.multiplyScalar(0.55).addScaledVector(this.smoothVelBelly, 0.24 * punchBoost);
    return peakSpeed;
  }

  getLastWindVector(out: THREE.Vector3): THREE.Vector3 {
    return out.copy(this.lastWindWorld);
  }

  attachModel(model: LoadedMMDModel, uniforms?: MMDShaderUniforms) {
    this.nodes = [];
    this.lastWrittenQuats = [];
    this.lastWrittenValid = [];
    this.initialized = false;
    this.chestRefBone = null;
    this.hipRefBone = null;
    this.pelvisRotBone = null;
    this.waistRotBone = null;
    this.leftThighBone = null;
    this.rightThighBone = null;
    this.leftKneeBone = null;
    this.rightKneeBone = null;
    this.headRefBone = null;
    this.rootRef = model.root;
    this.hasChestBones = false;
    this.hasHipBones = false;
    this.hasHumanoidBody = true;
    this.capeNodes = [];
    this.tailNodes = [];
    this.bodyBoneRefs = createWholeBodyBoneRefs();

    const hScale = Math.max(0.3, model.modelHeight / 1.66);
    this.baseChestHalfX = model.anatomy?.chestHalfX || 0.068 * hScale;
    this.baseHipHalfX = model.anatomy?.hipHalfX || 0.068 * hScale;
    this.chestHalfX = this.baseChestHalfX;
    this.hipHalfX = this.baseHipHalfX;
    this.resetOscillators();

    model.root.updateMatrixWorld(true);
    const boneMap = new Map<THREE.Bone, BlenderTailNodeState>();
    const boneIndexMap = new Map<THREE.Bone, number>();
    for (let bi = 0; bi < model.bones.length; bi++) {
      boneIndexMap.set(model.bones[bi], bi);
    }
    const pmxGuideMap = buildPmxBonePhysicsMap(model);
    let chestRefScore = 0;
    let hipRefScore = 0;
    let pelvisRotScore = 0;
    let waistRotScore = 0;

    for (let boneIdx = 0; boneIdx < model.bones.length; boneIdx++) {
      const bone = model.bones[boneIdx];
      const n = bone.name;
      const low = n.toLowerCase();

      if (!isBreastBone(n)) {
        const cScore =
          n === '上半身2'
            ? 4
            : n === '上半身'
              ? 3
              : low.includes('spine2') || low.includes('upperchest') || low.includes('chest')
                ? 2
                : low.includes('upper')
                  ? 1
                  : 0;
        if (cScore > chestRefScore) {
          this.chestRefBone = bone;
          chestRefScore = cScore;
        }
        const wScore = n === '上半身' ? 3 : low.includes('spine1') ? 2 : low.includes('spine') ? 1 : 0;
        if (wScore > waistRotScore) {
          this.waistRotBone = bone;
          waistRotScore = wScore;
        }
      }
      if (!isGluteBone(n)) {
        const hScore =
          n === '下半身'
            ? 4
            : n === '腰'
              ? 3
              : low.includes('lower') || low.includes('hips')
                ? 2
                : low.includes('hip') || low.includes('pelvis')
                  ? 1
                  : 0;
        if (hScore > hipRefScore) {
          this.hipRefBone = bone;
          hipRefScore = hScore;
        }
        const pScore =
          n === '腰'
            ? 4
            : n === '下半身'
              ? 3
              : low.includes('pelvis')
                ? 2
                : low.includes('hip')
                  ? 1
                  : 0;
        if (pScore > pelvisRotScore) {
          this.pelvisRotBone = bone;
          pelvisRotScore = pScore;
        }
      }
      if (!this.leftThighBone && (n === '左足' || low === 'left leg' || (low.includes('thigh') && low.includes('l')))) {
        this.leftThighBone = bone;
      }
      if (!this.rightThighBone && (n === '右足' || low === 'right leg' || (low.includes('thigh') && low.includes('r')))) {
        this.rightThighBone = bone;
      }
      if (!this.leftKneeBone && (n === '左ひざ' || low === 'left knee' || (low.includes('knee') && low.includes('l')) || (low.includes('leg2') && low.includes('l')))) {
        this.leftKneeBone = bone;
      }
      if (!this.rightKneeBone && (n === '右ひざ' || low === 'right knee' || (low.includes('knee') && low.includes('r')) || (low.includes('leg2') && low.includes('r')))) {
        this.rightKneeBone = bone;
      }
      const noTwistHelper = !/(捩|twist|補助|ik|先|つま先|toe)/i.test(n);
      if (!this.bodyBoneRefs.neck && (n === '首' || low === 'neck')) {
        this.bodyBoneRefs.neck = bone;
      }
      if (!this.bodyBoneRefs.shoulderL && noTwistHelper && (n === '左肩' || low === 'left shoulder' || (low.includes('shoulder') && low.includes('l')))) {
        this.bodyBoneRefs.shoulderL = bone;
      }
      if (!this.bodyBoneRefs.shoulderR && noTwistHelper && (n === '右肩' || low === 'right shoulder' || (low.includes('shoulder') && low.includes('r')))) {
        this.bodyBoneRefs.shoulderR = bone;
      }
      if (!this.bodyBoneRefs.armL && noTwistHelper && (n === '左腕' || low === 'left arm' || ((low.includes('upperarm') || low.includes('upper arm')) && low.includes('l')))) {
        this.bodyBoneRefs.armL = bone;
      }
      if (!this.bodyBoneRefs.armR && noTwistHelper && (n === '右腕' || low === 'right arm' || ((low.includes('upperarm') || low.includes('upper arm')) && low.includes('r')))) {
        this.bodyBoneRefs.armR = bone;
      }
      if (!this.bodyBoneRefs.elbowL && noTwistHelper && (n === '左ひじ' || low === 'left elbow' || ((low.includes('forearm') || low.includes('lowerarm') || low.includes('elbow')) && low.includes('l')))) {
        this.bodyBoneRefs.elbowL = bone;
      }
      if (!this.bodyBoneRefs.elbowR && noTwistHelper && (n === '右ひじ' || low === 'right elbow' || ((low.includes('forearm') || low.includes('lowerarm') || low.includes('elbow')) && low.includes('r')))) {
        this.bodyBoneRefs.elbowR = bone;
      }
      if (!this.bodyBoneRefs.wristL && noTwistHelper && (n === '左手首' || low === 'left wrist' || ((low.includes('wrist') || low === 'hand_l' || low === 'hand.l' || low === 'left hand') ))) {
        this.bodyBoneRefs.wristL = bone;
      }
      if (!this.bodyBoneRefs.wristR && noTwistHelper && (n === '右手首' || low === 'right wrist' || ((low.includes('wrist') || low === 'hand_r' || low === 'hand.r' || low === 'right hand') ))) {
        this.bodyBoneRefs.wristR = bone;
      }
      if (!this.bodyBoneRefs.ankleL && noTwistHelper && (n === '左足首' || low === 'left ankle' || ((low.includes('ankle') || low.includes('foot')) && low.includes('l')))) {
        this.bodyBoneRefs.ankleL = bone;
      }
      if (!this.bodyBoneRefs.ankleR && noTwistHelper && (n === '右足首' || low === 'right ankle' || ((low.includes('ankle') || low.includes('foot')) && low.includes('r')))) {
        this.bodyBoneRefs.ankleR = bone;
      }
      const isBreast = isBreastBone(n);
      const isGlute = isGluteBone(n);
      const isStructuralOrFace = /(目|まぶた|瞳|眉|口|口内|口腔|顎|あご|アゴ|舌|ベロ|べろ|歯|唇|頬|鼻|eye|brow|lid|jaw|chin|mouth|tongue|bero|teeth|lip|cheek|nose|足|ひざ|膝|足首|つま先|leg|knee|ankle|foot|toe|捩|twist)/i.test(n);
      if (!this.headRefBone && !isStructuralOrFace && (/^(頭|head)($|[\s_.\-0-9])/i.test(n.trim()) || (/\bhead\b|頭/i.test(n) && !/(髪|hair|twintail|ponytail|ツインテ|ポニーテ|リボン|ribbon|ear|耳)/i.test(n)))) {
        this.headRefBone = bone;
      }

      const isTail =
        !isStructuralOrFace &&
        !/(twin_?tail|ponytail|ツインテ|ポニーテ)/i.test(n) &&
        /(尻尾|しっぽ|尾|(?:^|[\s_.\-])tails?(?:$|[\s_.\-0-9lr]))/i.test(n);
      const isHair =
        !isStructuralOrFace &&
        !isTail &&
        /(髪|hair|twintail|ponytail|twin_tail|ahoge|braid|bangs|ツインテ|ポニーテ|もみあげ|前髪|後髪|ribbon|リボン)/i.test(n);
      const isSkirt =
        !isStructuralOrFace &&
        /(スカート|skirt|cloth|cape|cloak|mantle|robe|shawl|veil|scarf|coat|マント|ケープ|羽織|外套|披風|マフラー|クロス|布|dress|belt|フリル|袖|sleeve|hem)/i.test(n);
      const isCapeCloth =
        isSkirt &&
        /(cape|cloak|mantle|robe|shawl|veil|scarf|coat|cloth|マント|ケープ|羽織|外套|披風|マフラー|クロス|布|袖|sleeve|hem)/i.test(n) &&
        !/(スカート|skirt)/i.test(n);
      const isArm = !isStructuralOrFace && /(腕|ひじ|arm|elbow)/i.test(n) && !/(捩|twist|補助)/i.test(n);
      const isHead = !isStructuralOrFace && (/^(頭|head)($|[\s_.\-0-9])/i.test(n.trim()) || low === 'head');

      let kind: BlenderTailNodeState['kind'] | null = null;
      if (isBreast) kind = 'chest';
      else if (isGlute) kind = 'hip';
      else if (isTail) kind = 'tail';
      else if (isHair) kind = 'hair';
      else if (isSkirt) kind = 'skirt';
      else if (isArm) kind = 'arm';
      else if (isHead) kind = 'head';

      if (!kind) continue;
      if (kind === 'chest') {
        this.hasChestBones = true;
        if (/(左|\bl\b|_l\b|\.l\b|left)/i.test(n) && !this.bodyBoneRefs.breastL) this.bodyBoneRefs.breastL = bone;
        else if (/(右|\br\b|_r\b|\.r\b|right)/i.test(n) && !this.bodyBoneRefs.breastR) this.bodyBoneRefs.breastR = bone;
      }
      if (kind === 'hip') this.hasHipBones = true;

      let side = 0;
      if (/(左|\bl\b|_l\b|\.l\b|left)/i.test(n)) side = -1;
      else if (/(右|\br\b|_r\b|\.r\b|right)/i.test(n)) side = 1;

      const { restTailLocal, restDirLocal, boneLen } = computeAnatomicalLocalTail(
        bone,
        kind,
        side,
        hScale,
        isCapeCloth
      );

      const pmxGuide = pmxGuideMap.get(boneIdx);
      const node: BlenderTailNodeState = {
        bone,
        restPos: bone.position.clone(),
        restTailLocal,
        restDirLocal,
        boneLen,
        preJiggleQuat: bone.quaternion.clone(),
        simTailWorld: new THREE.Vector3(),
        simTailVel: new THREE.Vector3(),
        prevPoseTailWorld: new THREE.Vector3(),
        smoothedPoseVel: new THREE.Vector3(),
        prevSmoothedPoseVel: new THREE.Vector3(),
        smoothedPoseAccel: new THREE.Vector3(),
        lastSwingAngle: 0,
        tailInitialized: false,
        kind,
        side,
        chainDepth: 0,
        parentNode: null,
        isCapeCloth,
        pmxFreqMul: pmxGuide && pmxGuide.hasDynamicRb ? pmxGuide.freqMul : undefined,
        pmxDampingMul: pmxGuide && pmxGuide.hasDynamicRb ? pmxGuide.dampingMul : undefined,
        pmxMaxBendRad: pmxGuide && pmxGuide.hasDynamicRb ? pmxGuide.maxBendRad : undefined,
        pmxCollisionMask: pmxGuide && pmxGuide.hasDynamicRb ? pmxGuide.collisionMask : undefined,
      };
      this.nodes.push(node);
      this.lastWrittenQuats.push(new THREE.Quaternion());
      this.lastWrittenValid.push(false);
      boneMap.set(bone, node);
    }

    // Discover unnamed bones that the .pmx author explicitly gave dynamic RigidBodies (mode 1 or 2)
    if (pmxGuideMap.size > 0) {
      const structuralSkipRe = /(全ての親|センター|グルーブ|腰|center|root|groove|master|操作中心|基準|dummy|shadow|view|ik|先|目|まぶた|瞳|眉|口|顎|舌|歯|唇|頬|鼻|eye|brow|lid|jaw|mouth|tongue|teeth|lip|cheek|nose|足|ひざ|膝|足首|つま先|leg|knee|ankle|foot|toe|捩|twist)/i;
      for (const [bIdx, guide] of pmxGuideMap.entries()) {
        if (!guide.hasDynamicRb) continue;
        const bone = model.bones[bIdx];
        if (!bone || boneMap.has(bone)) continue;
        const n = bone.name;
        if (structuralSkipRe.test(n.trim())) continue;
        const inferred = inferPmxDynamicBoneKind(
          bone,
          this.headRefBone,
          this.chestRefBone,
          this.hipRefBone,
          hScale
        );
        if (!inferred) continue;
        let side = 0;
        if (/(左|\bl\b|_l\b|\.l\b|left)/i.test(n)) side = -1;
        else if (/(右|\br\b|_r\b|\.r\b|right)/i.test(n)) side = 1;
        const { restTailLocal, restDirLocal, boneLen } = computeAnatomicalLocalTail(
          bone,
          inferred,
          side,
          hScale,
          false
        );
        const node: BlenderTailNodeState = {
          bone,
          restPos: bone.position.clone(),
          restTailLocal,
          restDirLocal,
          boneLen,
          preJiggleQuat: bone.quaternion.clone(),
          simTailWorld: new THREE.Vector3(),
          simTailVel: new THREE.Vector3(),
          prevPoseTailWorld: new THREE.Vector3(),
          smoothedPoseVel: new THREE.Vector3(),
          prevSmoothedPoseVel: new THREE.Vector3(),
          smoothedPoseAccel: new THREE.Vector3(),
          lastSwingAngle: 0,
          tailInitialized: false,
          kind: inferred,
          side,
          chainDepth: 0,
          parentNode: null,
          isCapeCloth: false,
          pmxFreqMul: guide.freqMul,
          pmxDampingMul: guide.dampingMul,
          pmxMaxBendRad: guide.maxBendRad,
          pmxCollisionMask: guide.collisionMask,
        };
        this.nodes.push(node);
        this.lastWrittenQuats.push(new THREE.Quaternion());
        this.lastWrittenValid.push(false);
        boneMap.set(bone, node);
      }
    }

    this.hasHumanoidBody = Boolean(
      this.chestRefBone ||
        this.hipRefBone ||
        this.leftThighBone ||
        this.rightThighBone ||
        this.bodyBoneRefs.armL ||
        this.bodyBoneRefs.armR ||
        this.headRefBone
    );

    // Standalone non-humanoid cape/cloth accessory (.pmx/.pmd):
    // Capture any remaining multi-link bone chains not named with hair/skirt/cape keywords so the entire cloth animates smoothly
    if (!this.hasHumanoidBody) {
      const rootSkipRe = /^(全ての親|センター|グルーブ|腰|center|root|groove|master|操作中心|基準|dummy|shadow|view|ik|先)/i;
      for (const bone of model.bones) {
        if (boneMap.has(bone)) continue;
        const n = bone.name;
        if (rootSkipRe.test(n.trim())) continue;
        const hasChildBone = bone.children.some((c) => (c as THREE.Bone).isBone);
        const hasBoneParent = Boolean(bone.parent && (bone.parent as THREE.Bone).isBone && !rootSkipRe.test(bone.parent.name.trim()));
        if (!hasChildBone && !hasBoneParent) continue;
        let side = 0;
        if (/(左|\bl\b|_l\b|\.l\b|left)/i.test(n)) side = -1;
        else if (/(右|\br\b|_r\b|\.r\b|right)/i.test(n)) side = 1;
        const { restTailLocal, restDirLocal, boneLen } = computeAnatomicalLocalTail(bone, 'skirt', side, hScale, true);
        const node: BlenderTailNodeState = {
          bone,
          restPos: bone.position.clone(),
          restTailLocal,
          restDirLocal,
          boneLen,
          preJiggleQuat: bone.quaternion.clone(),
          simTailWorld: new THREE.Vector3(),
          simTailVel: new THREE.Vector3(),
          prevPoseTailWorld: new THREE.Vector3(),
          smoothedPoseVel: new THREE.Vector3(),
          prevSmoothedPoseVel: new THREE.Vector3(),
          smoothedPoseAccel: new THREE.Vector3(),
          lastSwingAngle: 0,
          tailInitialized: false,
          kind: 'skirt',
          side,
          chainDepth: 0,
          parentNode: null,
          isCapeCloth: true,
        };
        this.nodes.push(node);
        this.lastWrittenQuats.push(new THREE.Quaternion());
        this.lastWrittenValid.push(false);
        boneMap.set(bone, node);
      }
      for (const node of this.nodes) {
        if (node.kind === 'skirt') {
          node.isCapeCloth = true;
          node.skirtCollideLegs = false;
        }
      }
    }

    for (const node of this.nodes) {
      let cur: THREE.Object3D | null = node.bone.parent;
      while (cur) {
        const pNode = boneMap.get(cur as THREE.Bone);
        if (pNode && pNode.kind === node.kind) {
          node.parentNode = pNode;
          break;
        }
        cur = cur.parent;
      }
    }

    let tailMaxD = 1;
    for (const node of this.nodes) {
      let depth = 0;
      let p = node.parentNode;
      while (p && depth < 12) {
        depth++;
        p = p.parentNode;
      }
      node.chainDepth = depth;
      if (node.kind === 'tail' && depth > tailMaxD) {
        tailMaxD = depth;
      }
    }
    this.maxTailDepth = tailMaxD;

    this.nodes.sort((a, b) => a.chainDepth - b.chainDepth);

    // Precompute lateral sibling neighbors for multi-strip capes & root-to-tip chain array for tails (zero GC at runtime)
    const capeNodes: BlenderTailNodeState[] = [];
    const tailNodes: BlenderTailNodeState[] = [];
    for (let i = 0; i < this.nodes.length; i++) {
      const n = this.nodes[i];
      if (n.isCapeCloth) capeNodes.push(n);
      if (n.kind === 'tail') tailNodes.push(n);
    }
    this.capeNodes = capeNodes;
    this.tailNodes = tailNodes;
    if (capeNodes.length > 1) {
      const capeHeadPos = capeNodes.map((n) => {
        const v = new THREE.Vector3();
        n.bone.getWorldPosition(v);
        return v;
      });
      const maxSibDistSq = (0.55 * hScale) * (0.55 * hScale);
      for (let i = 0; i < capeNodes.length; i++) {
        const a = capeNodes[i];
        const pa = capeHeadPos[i];
        const candidates: Array<{ node: BlenderTailNodeState; weight: number; distSq: number }> = [];
        for (let j = 0; j < capeNodes.length; j++) {
          if (i === j) continue;
          const b = capeNodes[j];
          if (b.chainDepth !== a.chainDepth) continue;
          const dSq = pa.distanceToSquared(capeHeadPos[j]);
          if (dSq > 1e-5 && dSq < maxSibDistSq) {
            candidates.push({ node: b, weight: 1.0 / (0.04 + Math.sqrt(dSq)), distSq: dSq });
          }
        }
        if (candidates.length > 0) {
          candidates.sort((x, y) => x.distSq - y.distSq);
          a.capeSiblings = candidates.slice(0, 2).map((c) => ({ node: c.node, weight: c.weight }));
        }
      }
    }

    if (this.hasHumanoidBody) {
      calibrateSkirtOutwardDirs(this.nodes, this.hipRefBone, this.rootRef, hScale);
      calibrateHairFringeFlags(this.nodes, this.headRefBone, this.chestRefBone, this.rootRef, hScale);

      // Finalize centralized Whole-Body bone refs and rest-pose calibration
      this.bodyBoneRefs.head = this.headRefBone;
      this.bodyBoneRefs.chest = this.chestRefBone;
      this.bodyBoneRefs.waist = this.waistRotBone;
      this.bodyBoneRefs.hip = this.hipRefBone;
      this.bodyBoneRefs.thighL = this.leftThighBone;
      this.bodyBoneRefs.thighR = this.rightThighBone;
      this.bodyBoneRefs.kneeL = this.leftKneeBone;
      this.bodyBoneRefs.kneeR = this.rightKneeBone;

      const cRef = this.chestRefBone || this.rootRef;
      const hRef = this.hipRefBone || this.rootRef;
      const hdRef = this.headRefBone || cRef;
      if (cRef) {
        cRef.getWorldPosition(_chestPos);
        cRef.getWorldQuaternion(_chestQuat);
      } else {
        _chestPos.set(0, 1.15 * hScale, 0);
        _chestQuat.identity();
      }
      if (hRef) {
        hRef.getWorldPosition(_hipPos);
        hRef.getWorldQuaternion(_hipQuat);
      } else {
        _hipPos.set(0, 0.85 * hScale, 0);
        _hipQuat.identity();
      }
      if (hdRef) {
        hdRef.getWorldPosition(_facePos);
        hdRef.getWorldQuaternion(_faceQuat);
      } else {
        _facePos.set(_chestPos.x, _chestPos.y + 0.36 * hScale, _chestPos.z);
        _faceQuat.copy(_chestQuat);
      }
      updateBodyColliderWorld(
        this.bodyWorld,
        this.bodyBoneRefs,
        _facePos,
        _faceQuat,
        _chestPos,
        _chestQuat,
        _hipPos,
        _hipQuat,
        this.chestHalfX,
        this.hipHalfX,
        hScale
      );
      calibrateBodyWorldFromPmx(this.bodyWorld, this.bodyBoneRefs, model, boneIndexMap);
      for (let i = 0; i < this.nodes.length; i++) {
        const node = this.nodes[i];
        if (node.isCapeCloth) node.skirtCollideLegs = false;
        node.bone.getWorldPosition(_telBoneHead);
        _telDirA.copy(node.restTailLocal).applyMatrix4(node.bone.matrixWorld);
        node.bodyCalib = buildNodeBodyCalib(
          node.kind,
          node.side,
          node.bone.name,
          _telBoneHead,
          _telDirA,
          this.bodyWorld,
          Boolean(node.isCapeCloth),
          Boolean(node.hairIsFrontFringe),
          node.pmxCollisionMask
        );
      }
    } else {
      this.bodyWorld.enabled = false;
    }

    if (uniforms) {
      const _uOpt = uniforms as unknown as { uDisableBodySculpt?: { value: number } }; if (_uOpt.uDisableBodySculpt) _uOpt.uDisableBodySculpt.value = this.hasHumanoidBody ? 0.0 : 1.0;
      uniforms.uUseVertexChest.value = this.hasHumanoidBody && !this.hasChestBones ? 1.0 : 0.0;
      uniforms.uUseVertexHip.value = this.hasHumanoidBody && !this.hasHipBones ? 1.0 : 0.0;
      uniforms.uUseVertexThigh.value = this.hasHumanoidBody ? 1.0 : 0.0;
      uniforms.uUseVertexBelly.value = this.hasHumanoidBody ? 1.0 : 0.0;
    }
  }

  resetOscillators() {
    this.chestDispL.set(0, 0, 0);
    this.chestDispR.set(0, 0, 0);
    this.chestWaveL.set(0, 0, 0);
    this.chestWaveVelL.set(0, 0, 0);
    this.chestWaveR.set(0, 0, 0);
    this.chestWaveVelR.set(0, 0, 0);

    this.hipDispL.set(0, 0, 0);
    this.hipDispR.set(0, 0, 0);
    this.hipWaveL.set(0, 0, 0);
    this.hipWaveVelL.set(0, 0, 0);
    this.hipWaveR.set(0, 0, 0);
    this.hipWaveVelR.set(0, 0, 0);

    this.thighDispL.set(0, 0, 0);
    this.thighDispR.set(0, 0, 0);
    this.bellyDisp.set(0, 0, 0);
    this.faceDisp.set(0, 0, 0);

    this.chestSimVelL.set(0, 0, 0);
    this.chestSimVelR.set(0, 0, 0);
    this.hipSimVelL.set(0, 0, 0);
    this.hipSimVelR.set(0, 0, 0);
    this.thighSimVelL.set(0, 0, 0);
    this.thighSimVelR.set(0, 0, 0);
    this.bellySimVel.set(0, 0, 0);
    this.faceSimVel.set(0, 0, 0);

    this.smoothVelChestL.set(0, 0, 0);
    this.smoothVelChestR.set(0, 0, 0);
    this.smoothVelHipL.set(0, 0, 0);
    this.smoothVelHipR.set(0, 0, 0);
    this.smoothVelBelly.set(0, 0, 0);
    this.smoothVelFace.set(0, 0, 0);
    this.smoothVelThighL.set(0, 0, 0);
    this.smoothVelThighR.set(0, 0, 0);
    this.prevSmoothVelChestL.set(0, 0, 0);
    this.prevSmoothVelChestR.set(0, 0, 0);
    this.prevSmoothVelHipL.set(0, 0, 0);
    this.prevSmoothVelHipR.set(0, 0, 0);
    this.prevSmoothVelBelly.set(0, 0, 0);
    this.chestInertialAccelL.set(0, 0, 0);
    this.chestInertialAccelR.set(0, 0, 0);
    this.hipInertialAccelL.set(0, 0, 0);
    this.hipInertialAccelR.set(0, 0, 0);
    this.bellyInertialAccel.set(0, 0, 0);
    this.smoothPelvisEuler.set(0, 0, 0);
    this.smoothWaistEuler.set(0, 0, 0);

    this.smoothThighVelY[0] = 0;
    this.smoothThighVelY[1] = 0;
    this.prevSmoothThighVelY[0] = 0;
    this.prevSmoothThighVelY[1] = 0;
    this.stepShockL = 0;
    this.stepShockR = 0;
    this.smoothBodyActivity = 0;
    this.tailWavePhase = 0;
    this.tailSwimEnergy = 0;
    this.tailWaveDir = 1;
    this.initialized = false;

    let restoredOnReset = false;
    for (let i = 0; i < this.nodes.length; i++) {
      const node = this.nodes[i];
      if (this.lastWrittenValid[i] && Math.abs(node.bone.quaternion.dot(this.lastWrittenQuats[i])) > 0.999998) {
        node.bone.quaternion.copy(node.preJiggleQuat);
        node.bone.updateMatrix();
        restoredOnReset = true;
      }
      this.lastWrittenValid[i] = false;
      node.tailInitialized = false;
      node.simTailVel.set(0, 0, 0);
      node.smoothedPoseVel.set(0, 0, 0);
      node.prevSmoothedPoseVel.set(0, 0, 0);
      node.smoothedPoseAccel.set(0, 0, 0);
      node.lastSwingAngle = 0;
    }
    if (restoredOnReset && this.rootRef) {
      this.rootRef.updateMatrixWorld(false);
    }
  }

  setExternalHoldDrive(
    active: boolean,
    zone: TapJiggleZone,
    accelX: number,
    accelY: number,
    accelZ: number,
    yawDrive = 0,
    isCameraSwipe = false
  ) {
    this.holdDriveActive = active;
    this.holdDriveIsSwipe = active && isCameraSwipe;
    this.holdDriveZone = zone;
    this.holdDriveAccel.set(
      THREE.MathUtils.clamp(accelX, -14, 14),
      THREE.MathUtils.clamp(accelY, -14, 14),
      THREE.MathUtils.clamp(accelZ, -14, 14)
    );
    this.holdDriveYaw = THREE.MathUtils.clamp(yawDrive, -10, 10);
  }

  injectImpulse(target: TapJiggleZone = 'all', strength = 1.35) {
    const s = THREE.MathUtils.clamp(strength, 0.25, 2.5);

    if (target === 'chest_l' || target === 'chest' || target === 'all') {
      _tmpImpulse.set(0.12 * s, 0.36 * s, -0.22 * s).applyQuaternion(this.lastChestQuat);
      this.chestSimVelL.add(_tmpImpulse);
      this.chestWaveVelL.y += 0.16 * s;
      this.chestWaveVelL.z -= 0.1 * s;
    }
    if (target === 'chest_r' || target === 'chest' || target === 'all') {
      _tmpImpulse.set(-0.12 * s, 0.36 * s, -0.22 * s).applyQuaternion(this.lastChestQuat);
      this.chestSimVelR.add(_tmpImpulse);
      this.chestWaveVelR.y += 0.16 * s;
      this.chestWaveVelR.z -= 0.1 * s;
    }
    if (target === 'ass_l' || target === 'hips' || target === 'all') {
      _tmpImpulse.set(0.12 * s, 0.34 * s, 0.24 * s).applyQuaternion(this.lastHipQuat);
      this.hipSimVelL.add(_tmpImpulse);
      this.hipWaveVelL.y += 0.16 * s;
      this.hipWaveVelL.z += 0.1 * s;
    }
    if (target === 'ass_r' || target === 'hips' || target === 'all') {
      _tmpImpulse.set(-0.12 * s, 0.34 * s, 0.24 * s).applyQuaternion(this.lastHipQuat);
      this.hipSimVelR.add(_tmpImpulse);
      this.hipWaveVelR.y += 0.16 * s;
      this.hipWaveVelR.z += 0.1 * s;
    }
    if (target === 'thigh_l' || target === 'all') {
      _tmpImpulse.set(0.22 * s, -0.18 * s, 0.14 * s).applyQuaternion(this.lastHipQuat);
      this.thighSimVelL.add(_tmpImpulse);
    }
    if (target === 'thigh_r' || target === 'all') {
      _tmpImpulse.set(-0.22 * s, -0.18 * s, 0.14 * s).applyQuaternion(this.lastHipQuat);
      this.thighSimVelR.add(_tmpImpulse);
    }
    if (target === 'belly' || target === 'all') {
      _tmpImpulse.set(0, 0.055 * s, -0.05 * s).applyQuaternion(this.lastChestQuat);
      this.bellySimVel.add(_tmpImpulse);
    }
    if (target === 'head' || target === 'all') {
      const fDir = Math.random() >= 0.5 ? 1 : -1;
      _tmpImpulse.set(fDir * 0.19 * s, 0.24 * s, 0.14 * s).applyQuaternion(this.lastHeadQuat);
      this.faceSimVel.add(_tmpImpulse);
    }

    if (target === 'tail' || target === 'all' || target === 'hips' || target === 'ass_l' || target === 'ass_r') {
      const tapGain = target === 'tail' ? 1.25 : 0.72;
      this.tailSwimEnergy = Math.min(1.9, this.tailSwimEnergy + tapGain * s);
      if (target === 'tail') {
        this.tailWaveDir = Math.random() >= 0.5 ? 1 : -1;
      }
    }

    for (const node of this.nodes) {
      if (node.kind === 'chest') {
        const hit =
          target === 'all' ||
          target === 'chest' ||
          (target === 'chest_l' && node.side <= 0) ||
          (target === 'chest_r' && node.side >= 0);
        if (hit) {
          const sx = node.side === -1 ? 0.12 : node.side === 1 ? -0.12 : 0.08;
          _tmpImpulse.set(sx * s, 0.44 * s, -0.18 * s).applyQuaternion(this.lastChestQuat);
          node.simTailVel.add(_tmpImpulse);
        }
      } else if (node.kind === 'hip') {
        const hit =
          target === 'all' ||
          target === 'hips' ||
          (target === 'ass_l' && node.side <= 0) ||
          (target === 'ass_r' && node.side >= 0);
        if (hit) {
          const sx = node.side === -1 ? 0.12 : node.side === 1 ? -0.12 : 0.08;
          _tmpImpulse.set(sx * s, 0.42 * s, 0.2 * s).applyQuaternion(this.lastHipQuat);
          node.simTailVel.add(_tmpImpulse);
        }
      } else if (node.kind === 'tail') {
        if (
          target === 'tail' ||
          target === 'all' ||
          target === 'hips' ||
          target === 'ass_l' ||
          target === 'ass_r'
        ) {
          const waveP = this.tailWavePhase - node.chainDepth * 0.90;
          const tailBoost = target === 'tail' ? 1.35 : 0.95;
          const env = 0.35 + 0.65 * Math.min(1.0, (node.chainDepth + 1) / (this.maxTailDepth + 1));
          _tmpImpulse
            .set(
              Math.sin(waveP) * 0.42 * env * s * tailBoost,
              0.08 * env * s * tailBoost,
              0
            )
            .applyQuaternion(this.lastHipQuat);
          node.simTailVel.add(_tmpImpulse);
        }
      } else if (node.kind === 'hair') {
        if (target === 'all' || target === 'head' || target === 'hair') {
          const hSign = node.side !== 0 ? node.side : (node.chainDepth & 1) === 0 ? 1 : -1;
          const hairBoost = target === 'head' ? 1.15 : 1.0;
          node.simTailVel.x += hSign * (0.20 + node.chainDepth * 0.045) * s * hairBoost;
          node.simTailVel.y += 0.14 * s * hairBoost;
          node.simTailVel.z -= (0.16 + Math.random() * 0.10) * s * hairBoost;
        }
      } else if (node.kind === 'skirt') {
        if (target === 'all' || target === 'skirt' || target === 'hips') {
          const skBoost = target === 'skirt' ? 1.28 : 1.0;
          node.simTailVel.x += (Math.random() - 0.5) * 0.44 * s * skBoost;
          node.simTailVel.y += 0.22 * s * skBoost;
          node.simTailVel.z += (Math.random() - 0.5) * 0.44 * s * skBoost;
        }
      } else if (node.kind === 'arm') {
        if (
          target === 'all' ||
          (target === 'arm_l' && node.side <= 0) ||
          (target === 'arm_r' && node.side >= 0)
        ) {
          node.simTailVel.y -= 0.18 * s;
          node.simTailVel.z += 0.12 * s;
        }
      } else if (node.kind === 'head') {
        if (target === 'all' || target === 'head') {
          node.simTailVel.x += (Math.random() - 0.5) * 0.12 * s;
          node.simTailVel.y -= 0.08 * s;
          node.simTailVel.z -= 0.08 * s;
        }
      }
    }
  }

  private computeAnatomicalWorldAnchors(hScale: number) {
    const chestOffsetZ = 0.085 * hScale;
    const chestOffsetY = 0.025 * hScale;
    const hipOffsetZ = -0.075 * hScale;
    const hipOffsetY = -0.02 * hScale;

    _anchorChestL.set(this.chestHalfX, chestOffsetY, chestOffsetZ).applyQuaternion(_chestQuat).add(_chestPos);
    _anchorChestR.set(-this.chestHalfX, chestOffsetY, chestOffsetZ).applyQuaternion(_chestQuat).add(_chestPos);

    _anchorHipL.set(this.hipHalfX, hipOffsetY, hipOffsetZ).applyQuaternion(_hipQuat).add(_hipPos);
    _anchorHipR.set(-this.hipHalfX, hipOffsetY, hipOffsetZ).applyQuaternion(_hipQuat).add(_hipPos);

    _anchorBelly.set(0, -0.09 * hScale, 0.065 * hScale).applyQuaternion(_chestQuat).add(_chestPos);
    _anchorFace.set(0, -0.012 * hScale, 0.052 * hScale).applyQuaternion(_faceQuat).add(_facePos);

    if (!this.leftThighBone) {
      _thighPosL.set(this.hipHalfX * 1.15, -0.14 * hScale, 0).applyQuaternion(_hipQuat).add(_hipPos);
    }
    if (!this.rightThighBone) {
      _thighPosR.set(-this.hipHalfX * 1.15, -0.14 * hScale, 0).applyQuaternion(_hipQuat).add(_hipPos);
    }
  }

  update(
    dt: number,
    config: BhhUnifiedJiggleConfig,
    uniforms: MMDShaderUniforms,
    modelHeight = 1.65,
    worldScale = 1.0,
    excludedBones: Set<THREE.Bone> | null = null,
    substepMultiplier = 1,
    isPlaybackPlaying = true
  ) {
    const parts = config.parts || DEFAULT_BHH_PART_OVERRIDES;
    const effScale = THREE.MathUtils.clamp(worldScale, 0.25, 3.0);
    const hScale = Math.max(0.3, (modelHeight * effScale) / 1.66);

    if (!config.enabled || config.masterStrength <= 0.001) {
      this.lastWindWorld.set(0, 0, 0);
      uniforms.uChestOffset.value.set(0, 0, 0);
      uniforms.uChestOffsetL.value.set(0, 0, 0);
      uniforms.uChestOffsetR.value.set(0, 0, 0);
      uniforms.uChestWaveL.value.set(0, 0, 0);
      uniforms.uChestWaveR.value.set(0, 0, 0);
      uniforms.uHipOffset.value.set(0, 0, 0);
      uniforms.uHipOffsetL.value.set(0, 0, 0);
      uniforms.uHipOffsetR.value.set(0, 0, 0);
      uniforms.uHipWaveL.value.set(0, 0, 0);
      uniforms.uHipWaveR.value.set(0, 0, 0);
      uniforms.uThighOffsetL.value.set(0, 0, 0);
      uniforms.uThighOffsetR.value.set(0, 0, 0);
      uniforms.uBellyOffset.value.set(0, 0, 0);
      uniforms.uBreathLift.value.set(0, 0, 0);
      uniforms.uFaceOffset.value.set(0, 0, 0);
      uniforms.uZZZSquashVolume.value.set(0, 0, 1, 0);
      return;
    }

    const safeDt = Math.min(Math.max(dt, 0.001), 0.045);
    this.clockSec += safeDt;

    const chestRef = this.chestRefBone || this.rootRef;
    const hipRef = this.hipRefBone || this.rootRef;
    if (chestRef) {
      chestRef.getWorldPosition(_chestPos);
      chestRef.getWorldQuaternion(_chestQuat);
    } else {
      _chestPos.set(0, 1.1 * hScale, 0);
      _chestQuat.identity();
    }
    if (hipRef) {
      hipRef.getWorldPosition(_hipPos);
      hipRef.getWorldQuaternion(_hipQuat);
    } else {
      _hipPos.set(0, 0.85 * hScale, 0);
      _hipQuat.identity();
    }
    if (this.headRefBone) {
      this.headRefBone.getWorldPosition(_facePos);
      this.headRefBone.getWorldQuaternion(_faceQuat);
    } else {
      _facePos.copy(_chestPos).add(_tmpOffset.set(0, 0.36 * hScale, 0));
      _faceQuat.copy(_chestQuat);
    }
    if (this.leftThighBone) this.leftThighBone.getWorldPosition(_thighPosL);
    if (this.rightThighBone) this.rightThighBone.getWorldPosition(_thighPosR);

    this.lastChestQuat.copy(_chestQuat);
    this.lastHipQuat.copy(_hipQuat);
    this.lastHeadQuat.copy(_faceQuat);
    this.computeAnatomicalWorldAnchors(hScale);

    this.hipHalfX = this.baseHipHalfX * effScale;
    this.chestHalfX = this.baseChestHalfX * effScale;

    let restoredAnyBone = false;
    for (let i = 0; i < this.nodes.length; i++) {
      const node = this.nodes[i];
      if (excludedBones?.has(node.bone)) {
        this.lastWrittenValid[i] = false;
        continue;
      }
      if (this.lastWrittenValid[i] && Math.abs(node.bone.quaternion.dot(this.lastWrittenQuats[i])) > 0.999998) {
        node.bone.quaternion.copy(node.preJiggleQuat);
        node.bone.updateMatrix();
        restoredAnyBone = true;
      } else {
        node.preJiggleQuat.copy(node.bone.quaternion);
      }
    }
    if (restoredAnyBone && this.rootRef) {
      this.rootRef.updateMatrixWorld(false);
    }

    if (!this.initialized) {
      this.prevChestAnchorL.copy(_anchorChestL);
      this.prevChestAnchorR.copy(_anchorChestR);
      this.prevHipAnchorL.copy(_anchorHipL);
      this.prevHipAnchorR.copy(_anchorHipR);
      this.prevBellyAnchor.copy(_anchorBelly);
      this.prevFaceAnchor.copy(_anchorFace);
      this.prevThighPosL.copy(_thighPosL);
      this.prevThighPosR.copy(_thighPosR);
      this.prevChestQuat.copy(_chestQuat);
      this.prevHipQuat.copy(_hipQuat);

      this.chestSimL.copy(_anchorChestL);
      this.chestSimR.copy(_anchorChestR);
      this.hipSimL.copy(_anchorHipL);
      this.hipSimR.copy(_anchorHipR);
      this.thighSimL.copy(_thighPosL);
      this.thighSimR.copy(_thighPosR);
      this.bellySim.copy(_anchorBelly);
      this.faceSim.copy(_anchorFace);

      this.smoothVelChestL.set(0, 0, 0);
      this.smoothVelChestR.set(0, 0, 0);
      this.smoothVelHipL.set(0, 0, 0);
      this.smoothVelHipR.set(0, 0, 0);
      this.smoothVelBelly.set(0, 0, 0);
      this.smoothVelFace.set(0, 0, 0);
      this.smoothVelThighL.set(0, 0, 0);
      this.smoothVelThighR.set(0, 0, 0);
      this.prevSmoothVelChestL.set(0, 0, 0);
      this.prevSmoothVelChestR.set(0, 0, 0);
      this.prevSmoothVelHipL.set(0, 0, 0);
      this.prevSmoothVelHipR.set(0, 0, 0);
      this.prevSmoothVelBelly.set(0, 0, 0);
      this.chestInertialAccelL.set(0, 0, 0);
      this.chestInertialAccelR.set(0, 0, 0);
      this.hipInertialAccelL.set(0, 0, 0);
      this.hipInertialAccelR.set(0, 0, 0);
      this.bellyInertialAccel.set(0, 0, 0);

      this.smoothThighVelY[0] = 0;
      this.smoothThighVelY[1] = 0;
      this.prevSmoothThighVelY[0] = 0;
      this.prevSmoothThighVelY[1] = 0;
      this.initialized = true;
      return;
    }

    if (
      _anchorChestL.distanceToSquared(this.prevChestAnchorL) > 0.36 ||
      _anchorHipL.distanceToSquared(this.prevHipAnchorL) > 0.36
    ) {
      this.resetOscillators();
      return;
    }

    const linSens = THREE.MathUtils.clamp(config.linearSensitivity, 0, 2.5);
    const angSens = THREE.MathUtils.clamp(config.angularSensitivity, 0, 2.5);
    const punchGain = THREE.MathUtils.clamp(config.transientPunch, 0, 2.5);
    const whipGain = THREE.MathUtils.clamp(config.centrifugalWhip, 0, 2.5);
    const spinCurve = 0.4 + whipGain * 0.6;

    _invChestQuat.copy(this.prevChestQuat).invert();
    _deltaQuat.copy(_chestQuat).multiply(_invChestQuat);
    const chestSinH = Math.sqrt(
      _deltaQuat.x * _deltaQuat.x + _deltaQuat.y * _deltaQuat.y + _deltaQuat.z * _deltaQuat.z
    );
    let chestYawSpeed = 0;
    let chestSpinSq = 0;
    if (chestSinH > 1e-4) {
      const ang = 2.0 * Math.atan2(chestSinH, Math.abs(_deltaQuat.w));
      const rate = ang / safeDt;
      if (rate > 0.15) {
        chestYawSpeed = THREE.MathUtils.clamp(
          (_deltaQuat.y / chestSinH) * Math.sign(_deltaQuat.w || 1) * rate * angSens,
          -10,
          10
        );
        chestSpinSq = Math.min(60, (chestYawSpeed * chestYawSpeed + rate * rate * 0.25) * angSens);
      }
    }
    this.prevChestQuat.copy(_chestQuat);
    this.lastTorsoYawRate = chestYawSpeed;

    _invHipQuat.copy(this.prevHipQuat).invert();
    _deltaQuat.copy(_hipQuat).multiply(_invHipQuat);
    const hipSinH = Math.sqrt(
      _deltaQuat.x * _deltaQuat.x + _deltaQuat.y * _deltaQuat.y + _deltaQuat.z * _deltaQuat.z
    );
    let hipYawSpeed = 0;
    if (hipSinH > 1e-4) {
      const angH = 2.0 * Math.atan2(hipSinH, Math.abs(_deltaQuat.w));
      const rateH = angH / safeDt;
      if (rateH > 0.15) {
        hipYawSpeed = THREE.MathUtils.clamp(
          (_deltaQuat.y / hipSinH) * Math.sign(_deltaQuat.w || 1) * rateH * angSens,
          -10,
          10
        );
      }
    }
    this.prevHipQuat.copy(_hipQuat);

    const rawVLY = (_thighPosL.y - this.prevThighPosL.y) / safeDt;
    const rawVRY = (_thighPosR.y - this.prevThighPosR.y) / safeDt;
    const shockVelAlpha = 1.0 - Math.exp(-22.0 * safeDt);
    this.smoothThighVelY[0] += (rawVLY - this.smoothThighVelY[0]) * shockVelAlpha;
    this.smoothThighVelY[1] += (rawVRY - this.smoothThighVelY[1]) * shockVelAlpha;
    const shockDecL = (this.smoothThighVelY[0] - this.prevSmoothThighVelY[0]) / safeDt;
    const shockDecR = (this.smoothThighVelY[1] - this.prevSmoothThighVelY[1]) / safeDt;
    this.prevSmoothThighVelY[0] = this.smoothThighVelY[0];
    this.prevSmoothThighVelY[1] = this.smoothThighVelY[1];

    const shockDecay = Math.exp(-9.0 * safeDt);
    const softShock = (dec: number): number => {
      const a = Math.abs(dec);
      if (a <= 1.15) return 0;
      const ex = a - 1.15;
      // Smooth continuous ramp calibrated for walking & dance footsteps (~1.5–12 m/s²) with zero idle tremor
      return Math.sign(dec) * (ex / (ex + 7.5)) * 0.42;
    };
    this.stepShockL = THREE.MathUtils.clamp(this.stepShockL * shockDecay + softShock(shockDecL), -0.58, 0.58);
    this.stepShockR = THREE.MathUtils.clamp(this.stepShockR * shockDecay + softShock(shockDecR), -0.58, 0.58);

    // Tunable Blender Pure parameters (safely clamped for older saved configs)
    const bpChestGrav = THREE.MathUtils.clamp(config.bpChestGravity ?? 0.16, 0, 1.5);
    const bpChestArc = THREE.MathUtils.clamp(config.bpChestSwingArc ?? 1.0, 0.3, 1.8);
    const bpChestInert = THREE.MathUtils.clamp(config.bpChestInertia ?? 1.0, 0.2, 2.0);
    const bpClothGrav = THREE.MathUtils.clamp(config.bpClothGravity ?? 0.52, 0, 1.8);
    const bpClothBend = THREE.MathUtils.clamp(config.bpClothBendLimit ?? 1.0, 0.3, 1.8);
    const bpClothDrag = THREE.MathUtils.clamp(config.bpClothDrag ?? 1.0, 0.2, 2.0);
    const bpChainFollow = THREE.MathUtils.clamp(config.bpChainFollow ?? 0.06, 0, 0.4);
    const bpHairGrav = THREE.MathUtils.clamp(config.bpHairGravity ?? 0.36, 0, 1.5);
    const bpGluteGrav = THREE.MathUtils.clamp(config.bpGluteGravity ?? 0.20, 0, 1.5);
    const bpDeadzoneMult = THREE.MathUtils.clamp(config.bpMotionDeadzone ?? 1.0, 0, 2.5);
    const bpAccelBw = THREE.MathUtils.clamp(config.bpAccelBandwidth ?? 1.0, 0.3, 2.0);
    const bpBoneLock = THREE.MathUtils.clamp(config.bpBoneLengthLock ?? 0.94, 0.5, 1.0);

    // Whole-Body Collision World params (zero-GC reuse)
    this.bodyColParams.globalStrength = THREE.MathUtils.clamp(config.wcGlobalStrength ?? 1.0, 0, 1.6);
    this.bodyColParams.bodyPadding = THREE.MathUtils.clamp(config.wcBodyPadding ?? 1.0, 0.5, 1.5);
    this.bodyColParams.skirtEnable = THREE.MathUtils.clamp(config.wcSkirtEnable ?? 1.0, 0, 1.5);
    this.bodyColParams.hairEnable = THREE.MathUtils.clamp(config.wcHairEnable ?? 1.0, 0, 1.5);
    this.bodyColParams.tailEnable = THREE.MathUtils.clamp(config.wcTailEnable ?? 1.0, 0, 1.5);
    this.bodyColParams.armHandPush = THREE.MathUtils.clamp(config.wcArmHandPush ?? 1.0, 0, 1.8);
    this.bodyColParams.torsoGuard = THREE.MathUtils.clamp(config.wcTorsoGuard ?? 1.1, 0, 1.8);
    this.bodyColParams.legGuard = THREE.MathUtils.clamp(config.wcLegGuard ?? 1.05, 0, 1.8);
    this.bodyColParams.breastShield = THREE.MathUtils.clamp(config.wcBreastShield ?? 1.15, 0, 1.8);
    this.bodyColParams.slideSmoothness = THREE.MathUtils.clamp(config.wcSlideSmoothness ?? 0.75, 0.1, 1.0);
    this.bodyColParams.antiTunnelPasses = Math.max(1, Math.min(3, Math.round(config.wcAntiTunnelPasses ?? 2)));
    this.bodyColParams.restClearance = THREE.MathUtils.clamp(config.wcRestClearance ?? 0.94, 0.6, 1.2);

    // Clean low-threshold motion gate so subtle torso lifts/drops respond naturally without swallowing frames
    const rawChestSpeedEst = _anchorChestL.distanceTo(this.prevChestAnchorL) / safeDt;
    const rawHipSpeedEst = _anchorHipL.distanceTo(this.prevHipAnchorL) / safeDt;
    const rawMotionGate = THREE.MathUtils.clamp(
      (Math.max(rawChestSpeedEst, rawHipSpeedEst) - 0.015 * hScale) / (0.055 * hScale),
      0,
      1
    );
    const activeGate = Math.max(this.smoothBodyActivity, rawMotionGate);
    const deadzone = THREE.MathUtils.lerp(0.010 * hScale, 0.003 * hScale, activeGate) * bpDeadzoneMult;
    const velGain = linSens;
    const velAlpha = 1.0 - Math.exp(-38.0 * safeDt);

    shapeVelocityZZZ(
      (_anchorChestL.x - this.prevChestAnchorL.x) / safeDt,
      (_anchorChestL.y - this.prevChestAnchorL.y) / safeDt,
      (_anchorChestL.z - this.prevChestAnchorL.z) / safeDt,
      deadzone,
      punchGain,
      _velChestL
    );
    this.smoothVelChestL.lerp(_velChestL.multiplyScalar(velGain), velAlpha);

    shapeVelocityZZZ(
      (_anchorChestR.x - this.prevChestAnchorR.x) / safeDt,
      (_anchorChestR.y - this.prevChestAnchorR.y) / safeDt,
      (_anchorChestR.z - this.prevChestAnchorR.z) / safeDt,
      deadzone,
      punchGain,
      _velChestR
    );
    this.smoothVelChestR.lerp(_velChestR.multiplyScalar(velGain), velAlpha);

    shapeVelocityZZZ(
      (_anchorHipL.x - this.prevHipAnchorL.x) / safeDt,
      (_anchorHipL.y - this.prevHipAnchorL.y) / safeDt,
      (_anchorHipL.z - this.prevHipAnchorL.z) / safeDt,
      deadzone,
      punchGain,
      _velHipL
    );
    this.smoothVelHipL.lerp(_velHipL.multiplyScalar(velGain), velAlpha);

    shapeVelocityZZZ(
      (_anchorHipR.x - this.prevHipAnchorR.x) / safeDt,
      (_anchorHipR.y - this.prevHipAnchorR.y) / safeDt,
      (_anchorHipR.z - this.prevHipAnchorR.z) / safeDt,
      deadzone,
      punchGain,
      _velHipR
    );
    this.smoothVelHipR.lerp(_velHipR.multiplyScalar(velGain), velAlpha);

    shapeVelocityZZZ(
      (_anchorBelly.x - this.prevBellyAnchor.x) / safeDt,
      (_anchorBelly.y - this.prevBellyAnchor.y) / safeDt,
      (_anchorBelly.z - this.prevBellyAnchor.z) / safeDt,
      Math.max(0.14 * hScale, deadzone * 3.0),
      punchGain * 0.25,
      _velBelly
    );
    this.smoothVelBelly.lerp(_velBelly.multiplyScalar(velGain * 0.24), velAlpha * 0.65);

    shapeVelocityZZZ(
      (_anchorFace.x - this.prevFaceAnchor.x) / safeDt,
      (_anchorFace.y - this.prevFaceAnchor.y) / safeDt,
      (_anchorFace.z - this.prevFaceAnchor.z) / safeDt,
      Math.max(0.11 * hScale, deadzone * 3.0),
      punchGain * 0.45,
      _velFace
    );
    this.smoothVelFace.lerp(_velFace.multiplyScalar(Math.min(1.0, linSens * 0.45)), velAlpha);

    shapeVelocityZZZ(
      (_thighPosL.x - this.prevThighPosL.x) / safeDt,
      rawVLY,
      (_thighPosL.z - this.prevThighPosL.z) / safeDt,
      deadzone,
      punchGain,
      _thighVelL
    );
    this.smoothVelThighL.lerp(_thighVelL.multiplyScalar(velGain), velAlpha);

    shapeVelocityZZZ(
      (_thighPosR.x - this.prevThighPosR.x) / safeDt,
      rawVRY,
      (_thighPosR.z - this.prevThighPosR.z) / safeDt,
      deadzone,
      punchGain,
      _thighVelR
    );
    this.smoothVelThighR.lerp(_thighVelR.multiplyScalar(velGain), velAlpha);

    this.prevChestAnchorL.copy(_anchorChestL);
    this.prevChestAnchorR.copy(_anchorChestR);
    this.prevHipAnchorL.copy(_anchorHipL);
    this.prevHipAnchorR.copy(_anchorHipR);
    this.prevBellyAnchor.copy(_anchorBelly);
    this.prevFaceAnchor.copy(_anchorFace);
    this.prevThighPosL.copy(_thighPosL);
    this.prevThighPosR.copy(_thighPosR);

    // Clean high-bandwidth non-inertial frame acceleration (-dv/dt) driven by bpAccelBandwidth
    const accelDeadzone = THREE.MathUtils.lerp(0.06 * hScale, 0.02 * hScale, activeGate) * bpDeadzoneMult;
    const accelAlpha = 1.0 - Math.exp(-28.0 * bpAccelBw * safeDt);
    const accelMaxLen = 30.0;
    const invDtAcc = 1.0 / safeDt;

    shapeVelocityZZZ(
      (this.smoothVelChestL.x - this.prevSmoothVelChestL.x) * invDtAcc,
      (this.smoothVelChestL.y - this.prevSmoothVelChestL.y) * invDtAcc,
      (this.smoothVelChestL.z - this.prevSmoothVelChestL.z) * invDtAcc,
      accelDeadzone,
      0,
      _inertialTmp
    );
    this.chestInertialAccelL.lerp(_inertialTmp, accelAlpha).clampLength(0, accelMaxLen);
    this.prevSmoothVelChestL.copy(this.smoothVelChestL);

    shapeVelocityZZZ(
      (this.smoothVelChestR.x - this.prevSmoothVelChestR.x) * invDtAcc,
      (this.smoothVelChestR.y - this.prevSmoothVelChestR.y) * invDtAcc,
      (this.smoothVelChestR.z - this.prevSmoothVelChestR.z) * invDtAcc,
      accelDeadzone,
      0,
      _inertialTmp
    );
    this.chestInertialAccelR.lerp(_inertialTmp, accelAlpha).clampLength(0, accelMaxLen);
    this.prevSmoothVelChestR.copy(this.smoothVelChestR);

    shapeVelocityZZZ(
      (this.smoothVelHipL.x - this.prevSmoothVelHipL.x) * invDtAcc,
      (this.smoothVelHipL.y - this.prevSmoothVelHipL.y) * invDtAcc,
      (this.smoothVelHipL.z - this.prevSmoothVelHipL.z) * invDtAcc,
      accelDeadzone,
      0,
      _inertialTmp
    );
    this.hipInertialAccelL.lerp(_inertialTmp, accelAlpha).clampLength(0, accelMaxLen);
    this.prevSmoothVelHipL.copy(this.smoothVelHipL);

    shapeVelocityZZZ(
      (this.smoothVelHipR.x - this.prevSmoothVelHipR.x) * invDtAcc,
      (this.smoothVelHipR.y - this.prevSmoothVelHipR.y) * invDtAcc,
      (this.smoothVelHipR.z - this.prevSmoothVelHipR.z) * invDtAcc,
      accelDeadzone,
      0,
      _inertialTmp
    );
    this.hipInertialAccelR.lerp(_inertialTmp, accelAlpha).clampLength(0, accelMaxLen);
    this.prevSmoothVelHipR.copy(this.smoothVelHipR);

    shapeVelocityZZZ(
      (this.smoothVelBelly.x - this.prevSmoothVelBelly.x) * invDtAcc,
      (this.smoothVelBelly.y - this.prevSmoothVelBelly.y) * invDtAcc,
      (this.smoothVelBelly.z - this.prevSmoothVelBelly.z) * invDtAcc,
      Math.max(0.45 * hScale, accelDeadzone * 2.5),
      0,
      _inertialTmp
    );
    this.bellyInertialAccel.lerp(_inertialTmp, accelAlpha * 0.32).clampLength(0, 4.5);
    this.prevSmoothVelBelly.copy(this.smoothVelBelly);

    const hasExcluded = Boolean(excludedBones && excludedBones.size > 0);
    const nodeInvDt = 1.0 / Math.max(0.004, safeDt);
    const nodeVelAlpha = 1.0 - Math.exp(-36.0 * safeDt);
    const nodeAccAlpha = 1.0 - Math.exp(-26.0 * bpAccelBw * safeDt);
    for (let i = 0; i < this.nodes.length; i++) {
      const node = this.nodes[i];
      if (hasExcluded && excludedBones!.has(node.bone)) {
        if (node.tailInitialized) {
          node.tailInitialized = false;
          node.simTailVel.set(0, 0, 0);
          node.smoothedPoseVel.set(0, 0, 0);
          node.prevSmoothedPoseVel.set(0, 0, 0);
          node.smoothedPoseAccel.set(0, 0, 0);
        }
        continue;
      }
      const isStructural = node.kind === 'arm' || node.kind === 'head';
      sampleNodePoseVelocity(
        node,
        isStructural ? deadzone * 3.0 : deadzone,
        isStructural ? Math.min(0.65, linSens * 0.45) : linSens * 1.05,
        nodeInvDt,
        nodeVelAlpha,
        nodeAccAlpha
      );
    }

    const bodyLinSpeed =
      this.smoothVelHipL.length() +
      this.smoothVelChestL.length() +
      this.smoothVelThighL.length() +
      this.smoothVelThighR.length();
    const bodyRotSpeed = Math.abs(chestYawSpeed) + Math.abs(hipYawSpeed);
    const kinematicActivity = THREE.MathUtils.clamp(
      (bodyLinSpeed * 0.85 + bodyRotSpeed * 0.28) / (0.58 * hScale),
      0,
      1
    );
    const rawActivity = this.holdDriveActive
      ? this.holdDriveIsSwipe
        ? Math.max(kinematicActivity, THREE.MathUtils.clamp(Math.abs(this.holdDriveYaw) / 3.4, 0, 0.72))
        : 1.0
      : kinematicActivity;
    const actAlpha = 1.0 - Math.exp(-(rawActivity > this.smoothBodyActivity ? 14.0 : 2.8) * safeDt);
    this.smoothBodyActivity += (rawActivity - this.smoothBodyActivity) * actAlpha;

    _hipUp.set(0, 1, 0).applyQuaternion(_hipQuat);
    _hipRight.set(1, 0, 0).applyQuaternion(_hipQuat);
    const hipTilt = THREE.MathUtils.clamp(1.0 - _hipUp.y, 0, 1.5);
    const skirtGravFactor = THREE.MathUtils.clamp(0.05 + hipTilt * 2.2 + this.smoothBodyActivity * 0.45, 0.05, 1.0);

    const gravWorldY = -9.81 * THREE.MathUtils.clamp(config.gravityWeight, 0, 1.8);
    const windBase = THREE.MathUtils.clamp(config.windTurbulence, 0, 2.5);
    // Zero idle breeze or fake high-frequency jitter; wind only gently follows active motion
    const effWindMag = windBase * 0.42 * (0.85 + 0.15 * Math.sin(this.clockSec * 0.9)) * this.smoothBodyActivity;
    _windWorld.set(Math.cos(0.7) * effWindMag, 0, Math.sin(0.7) * effWindMag);
    this.lastWindWorld.copy(_windWorld);
    const tailPart = parts.tail;
    const masterClamped = THREE.MathUtils.clamp(config.masterStrength, 0, 2.5);
    const tailActive = Boolean(
      this.tailNodes.length > 0 &&
        masterClamped > 0.001 &&
        (!tailPart || tailPart.enabled)
    );
    if (tailActive) {
      const targetSwim = THREE.MathUtils.clamp(
        0.34 +
          kinematicActivity * 0.95 +
          Math.abs(hipYawSpeed) * 0.28 +
          (this.holdDriveActive ? 0.55 : 0),
        0.32,
        1.65
      );
      const swimBlend = 1.0 - Math.exp(-(targetSwim > this.tailSwimEnergy ? 4.8 : 1.4) * safeDt);
      this.tailSwimEnergy += (targetSwim - this.tailSwimEnergy) * swimBlend;
      const swimHz =
        0.66 +
        Math.min(0.58, kinematicActivity * 0.42 + Math.max(0, this.tailSwimEnergy - 0.32) * 0.18);
      this.tailWavePhase =
        (this.tailWavePhase + this.tailWaveDir * Math.PI * 2.0 * swimHz * safeDt) % (Math.PI * 200);
      _tailLat.set(1, 0, 0).applyQuaternion(_hipQuat);
      _tailVert.set(0, 1, 0).applyQuaternion(_hipQuat);
    } else {
      this.tailSwimEnergy = 0;
    }

    if (this.hasHumanoidBody && this.nodes.length > 0 && this.bodyWorld.enabled) {
      // Single Source of Truth: update whole-body capsules/spheres ONCE per frame
      // Sync radii with live body morph sizes so larger butt/thighs/bust never poke through clothes
      updateBodyColliderWorld(
        this.bodyWorld,
        this.bodyBoneRefs,
        _facePos,
        _faceQuat,
        _chestPos,
        _chestQuat,
        _hipPos,
        _hipQuat,
        this.chestHalfX,
        this.hipHalfX,
        hScale,
        uniforms.uBoobSize.value,
        uniforms.uAssSize.value,
        uniforms.uThighSize.value
      );
    }

    const subSteps = Math.max(
      1,
      Math.min(6, Math.round(config.substepPrecision) * Math.max(1, Math.round(substepMultiplier)))
    );
    const h = safeDt / subSteps;

    const baseFreqHz = THREE.MathUtils.clamp(1.35 + THREE.MathUtils.clamp(config.baseFrequency, 1.0, 9.0) * 0.22, 1.45, 3.2);
    const chestRecoilClamped = THREE.MathUtils.clamp(config.chestRecoil, 0.5, 2.0);
    const gluteRecoilClamped = THREE.MathUtils.clamp(config.gluteRecoil, 0.5, 2.0);
    const chestFreqHz = baseFreqHz * (0.74 + chestRecoilClamped * 0.14);
    const hipFreqHz = baseFreqHz * (0.72 + gluteRecoilClamped * 0.15);

    const fRatioX = THREE.MathUtils.clamp(config.horizontalStiffnessRatio, 0.4, 2.0);
    const fRatioY = THREE.MathUtils.clamp(config.verticalStiffnessRatio, 0.4, 2.0);
    const fRatioZ = THREE.MathUtils.clamp(config.depthStiffnessRatio, 0.4, 2.0);
    const baseZeta = THREE.MathUtils.clamp(0.18 + config.dampingRatio * 0.52, 0.18, 0.72);
    const asym = THREE.MathUtils.clamp(config.reboundAsymmetry, 0.5, 2.2);
    const chestAsym = asym * (0.52 + chestRecoilClamped * 0.48);
    const hipAsym = asym * (0.52 + gluteRecoilClamped * 0.48);
    const maxDisp = THREE.MathUtils.clamp(config.maxDisplacement, 0.25, 1.8);
    const master = THREE.MathUtils.clamp(config.masterStrength, 0, 2.5);

    const chestPart = parts.boobs;
    const glutePart = parts.ass;
    const thighPart = parts.thighs;
    const bellyPart = parts.belly;
    const hairPart = parts.hair;
    const skirtPart = parts.skirt;
    const armPart = parts.arms;
    const headPart = parts.head;

    const chestGain = this.hasHumanoidBody && chestPart.enabled ? config.chestBounce * chestPart.intensity * master : 0;
    const gluteGain = this.hasHumanoidBody && glutePart.enabled ? config.gluteBounce * glutePart.intensity * master : 0;
    const thighGain = this.hasHumanoidBody && thighPart.enabled ? config.thighSoftness * thighPart.intensity * master : 0;
    const bellyGain = this.hasHumanoidBody && bellyPart.enabled ? config.bellyJiggle * bellyPart.intensity * master : 0;
    const hairGain = hairPart.enabled ? config.hairFlow * hairPart.intensity * master : 0;
    const skirtGain = skirtPart.enabled ? config.skirtFlare * skirtPart.intensity * master : 0;
    const tailGain =
      !tailPart || tailPart.enabled
        ? Math.max(hairGain, skirtGain, 0.92 * master) * (tailPart ? tailPart.intensity : 1.0)
        : 0;
    const armGain = this.hasHumanoidBody && armPart.enabled ? 0.22 * config.armFollowThrough * armPart.intensity * master : 0;
    const headGain = this.hasHumanoidBody && headPart.enabled ? 0.18 * config.headFollowThrough * headPart.intensity * master : 0;

    const chestZeta = THREE.MathUtils.clamp(baseZeta * config.chestDamping * 0.84, 0.14, 0.56);
    const gluteZeta = THREE.MathUtils.clamp(baseZeta * config.gluteDamping * 0.78, 0.14, 0.56);

    _invChestQuat.copy(_chestQuat).invert();
    _invHipQuat.copy(_hipQuat).invert();
    _invFaceQuat.copy(_faceQuat).invert();

    // Hoist loop-invariant constants outside the substep loop
    const decay16 = Math.exp(-16.0 * h);
    const lerp16 = 1.0 - decay16;
    const decay20 = Math.exp(-20.0 * h);
    const lerp20 = 1.0 - decay20;
    const wallBlendC = 1.0 - Math.exp(-26.0 * h);
    const wallBlendH = lerp20;

    const chestVertCap = 0.056 * hScale * maxDisp * bpChestArc;
    const hipVertCap = 0.068 * hScale * maxDisp * bpChestArc;
    const thighVertCap = 0.040 * hScale * maxDisp;
    const bellyVertCap = 0.008 * hScale * Math.min(1.25, maxDisp);
    const faceVertCap = 0.022 * hScale * maxDisp;
    const worldScaleBias = (0.42 + linSens * 0.68) * master;
    const inertialGain = (this.hasChestBones ? 1.95 : 2.75) * bpChestInert * (0.45 + linSens * 0.55);
    const gluteInertialGain = (this.hasHipBones ? 2.25 : 2.65) * bpChestInert * (0.45 + linSens * 0.55);

    _stepLocalDir.copy(this.smoothVelChestL).addScaledVector(this.chestInertialAccelL, 0.22).applyQuaternion(_invChestQuat);
    const chestVertMotion = Math.abs(_stepLocalDir.y) + (Math.abs(this.stepShockL) + Math.abs(this.stepShockR)) * 0.38;
    const chestLatMotion = Math.abs(_stepLocalDir.x) + Math.abs(chestYawSpeed) * 0.14;
    const chestVertDom = THREE.MathUtils.clamp(
      (chestVertMotion - chestLatMotion * 0.80) / (chestVertMotion + chestLatMotion + 0.14),
      0,
      1
    );
    const chestFreqX = chestFreqHz * fRatioX * (1.06 + chestVertDom * 0.36);
    const chestFreqY = chestFreqHz * fRatioY * (0.86 - chestVertDom * 0.10);
    const chestFreqZ = chestFreqHz * fRatioZ * 0.96;

    _stepLocalDir.copy(this.smoothVelHipL).addScaledVector(this.hipInertialAccelL, 0.22).applyQuaternion(_invHipQuat);
    const hipVertMotion = Math.abs(_stepLocalDir.y) + (Math.abs(this.stepShockL) + Math.abs(this.stepShockR)) * 0.38;
    const hipLatMotion = Math.abs(_stepLocalDir.x) + Math.abs(hipYawSpeed) * 0.14;
    const hipVertDom = THREE.MathUtils.clamp(
      (hipVertMotion - hipLatMotion * 0.80) / (hipVertMotion + hipLatMotion + 0.14),
      0,
      1
    );
    const hipFreqX = hipFreqHz * fRatioX * (0.94 + hipVertDom * 0.22);
    const hipFreqY = hipFreqHz * fRatioY * (0.92 - hipVertDom * 0.08);
    const hipFreqZ = hipFreqHz * fRatioZ * 0.94;

    const chestColliderLim = Math.max(0.25, config.chestColliderCushion);
    const hipColliderLim = Math.max(0.25, config.hipColliderCushion);
    const chestWallZ = -0.012 * hScale * chestColliderLim;
    const pelvisWallZ = 0.017 * hScale * hipColliderLim;
    const chestLatAtten = 1.0 - chestVertDom * 0.38;
    const hipLatAtten = 1.0 - hipVertDom * 0.16;
    const cStaticY =
      (-0.0038 * config.gravityWeight + 0.0048 * config.chestUpwardLiftBias) *
      hScale *
      Math.min(1.3, chestGain);
    _localGravChest.copy(_upVec).multiplyScalar(cStaticY).applyQuaternion(_invChestQuat);
    const gStaticY = -0.0048 * hScale * config.gluteGravityPull * Math.min(1.4, gluteGain);
    _localGravHip.copy(_upVec).multiplyScalar(gStaticY).applyQuaternion(_invHipQuat);

    for (let sIdx = 0; sIdx < subSteps; sIdx++) {
      let chestIdxL = -1;
      let chestIdxR = -1;
      for (let i = 0; i < this.nodes.length; i++) {
        const node = this.nodes[i];
        if (hasExcluded && excludedBones!.has(node.bone)) continue;
        let partGain = 0;
        let pFreq = baseFreqHz;
        let pZeta = baseZeta;
        let maxCone = 0.44 * maxDisp;
        let gravScale = 0.12;
        let windScale = 0.08;
        let colliderCushion = 1.0;

        if (node.kind === 'chest') {
          partGain = chestGain;
          pFreq = chestFreqHz;
          pZeta = chestZeta;
          // Generous up/down breast travel arc while staying safely inside cleavage & ribcage collision guards
          maxCone = Math.min(0.42, 0.30 * maxDisp * bpChestArc);
          gravScale = bpChestGrav * 1.35;
          windScale = 0.02;
          colliderCushion = config.chestColliderCushion;
        } else if (node.kind === 'hip') {
          partGain = gluteGain * 1.24;
          pFreq = hipFreqHz;
          pZeta = gluteZeta;
          maxCone = Math.min(0.48, 0.36 * maxDisp * bpChestArc);
          gravScale = 0;
          windScale = 0.02;
          colliderCushion = config.hipColliderCushion;
        } else if (node.kind === 'tail') {
          const dIdx = node.chainDepth;
          const uFrac = Math.min(1.0, (dIdx + 1) / Math.max(1, this.maxTailDepth + 1));
          const smoothU = uFrac * uFrac * (3.0 - 2.0 * uFrac);
          partGain = tailGain * (0.76 + smoothU * 0.36);
          pFreq = Math.max(1.42, baseFreqHz * (0.82 - smoothU * 0.14));
          pZeta = Math.max(0.32, Math.min(0.62, (0.36 + config.dampingRatio * 0.16) * bpClothDrag));
          // Generous root-to-tip cone so smooth U and inverted-U fish waves curve cleanly without pinching
          maxCone = THREE.MathUtils.clamp(0.36 + smoothU * 0.44, 0.34, 0.82) * maxDisp * bpClothBend;
          gravScale = 0.08 + smoothU * 0.06;
          windScale = 0.06 + smoothU * 0.10;
        } else if (node.kind === 'hair') {
          const effDepth = Math.min(5.0, node.chainDepth);
          const uHair = Math.min(1.0, effDepth / 4.0);
          const smoothH = uHair * uHair * (3.0 - 2.0 * uHair);
          const lagScale = 1.0 / (1.0 + effDepth * 0.095 * config.hairChainLag);
          partGain = hairGain * (0.92 + smoothH * 0.34);
          pFreq = Math.max(1.2, baseFreqHz * 0.84 * lagScale);
          pZeta = Math.min(0.68, Math.max(0.24, (0.30 + config.hairAirDrag * 0.09 - smoothH * 0.05) * bpClothDrag));
          const perLinkCone = node.hairIsFrontFringe ? 0.16 + smoothH * 0.18 : 0.30 + smoothH * 0.36;
          maxCone = perLinkCone * maxDisp * bpClothBend;
          gravScale = bpHairGrav;
          windScale = 0.10 + smoothH * 0.16;
        } else if (node.kind === 'skirt') {
          const dSk = Math.min(5.0, node.chainDepth);
          const uSk = Math.min(1.0, dSk / 3.5);
          const smoothS = uSk * uSk * (3.0 - 2.0 * uSk);
          if (node.isCapeCloth) {
            partGain = skirtGain * (0.76 + smoothS * 0.26);
            pFreq = Math.max(1.12, baseFreqHz * (0.86 - smoothS * 0.12));
            pZeta = Math.min(0.80, Math.max(0.36, (0.42 + config.dampingRatio * 0.15 - smoothS * 0.04) * bpClothDrag));
            maxCone = (0.18 + smoothS * 0.24) * maxDisp * bpClothBend;
            gravScale = bpClothGrav * (0.75 + smoothS * 0.25);
            windScale = 0.06 + smoothS * 0.11;
          } else {
            partGain = skirtGain * (0.92 + smoothS * 0.34);
            pFreq = Math.max(1.2, baseFreqHz * (0.84 - smoothS * 0.10));
            pZeta = Math.min(0.72, Math.max(0.22, (0.28 + config.dampingRatio * 0.14 - smoothS * 0.04) * bpClothDrag));
            maxCone = (0.30 + smoothS * 0.36) * maxDisp * bpClothBend;
            gravScale = bpClothGrav * 0.22 * Math.max(0.35, skirtGravFactor);
            windScale = 0.10 + smoothS * 0.18;
          }
          colliderCushion = config.skirtLegCollision;
        } else if (node.kind === 'arm') {
          partGain = armGain;
          pFreq = Math.min(2.6, baseFreqHz * 0.75);
          pZeta = 0.92;
          maxCone = 0.06 * maxDisp;
          gravScale = 0.02;
          windScale = 0.02;
        } else if (node.kind === 'head') {
          partGain = headGain;
          pFreq = Math.min(2.4, baseFreqHz * 0.72);
          pZeta = 0.95;
          maxCone = 0.045 * maxDisp;
          gravScale = 0.01;
          windScale = 0.01;
        }

        // Apply authored .pmx RigidBody/Joint hints softly for non-tail bones (keep tail free for smooth U-waves)
        if (node.kind !== 'tail') {
          if (node.pmxFreqMul !== undefined) {
            pFreq = THREE.MathUtils.clamp(pFreq * node.pmxFreqMul, 0.95, 6.2);
          }
          if (node.pmxDampingMul !== undefined) {
            pZeta = THREE.MathUtils.clamp(pZeta * node.pmxDampingMul, 0.18, 1.05);
          }
          if (node.pmxMaxBendRad !== undefined) {
            const floorCone =
              node.kind === 'chest' || node.kind === 'hip' ? 0.14 : 0.18;
            const headroom = node.kind === 'chest' || node.kind === 'hip' ? 1.15 : 1.22;
            maxCone = Math.min(maxCone, Math.max(floorCone, node.pmxMaxBendRad * headroom));
          }
        }

        const refPos = node.kind === 'hip' || node.kind === 'skirt' || node.kind === 'tail' ? _hipPos : _chestPos;
        _spineAxis.subVectors(node.simTailWorld, refPos);
        _spineAxis.y = 0;
        const dh = _spineAxis.length();
        if (dh > 1e-4) _spineAxis.divideScalar(dh);
        const spinMult =
          node.kind === 'skirt'
            ? spinCurve * config.skirtCentrifugal * (node.isCapeCloth ? 0.48 : 0.62)
            : node.kind === 'tail'
              ? spinCurve * 0.55
              : node.kind === 'hair'
                ? spinCurve * 0.52
                : spinCurve * 0.40;
        const spinPush =
          node.kind === 'arm' || node.kind === 'head'
            ? 0
            : (chestSpinSq * 0.022 + Math.abs(hipYawSpeed) * 0.16) * spinMult;
        _centrifugalVec.copy(_spineAxis).multiplyScalar(spinPush);

        let holdX = 0;
        let holdY = 0;
        let holdZ = 0;
        if (this.holdDriveActive) {
          const skipForSwipe = this.holdDriveIsSwipe && (node.kind === 'arm' || node.kind === 'head');
          const match =
            !skipForSwipe &&
            (this.holdDriveZone === 'all' ||
              (node.kind === 'chest' &&
                (this.holdDriveZone === 'chest' ||
                  this.holdDriveZone === 'chest_l' ||
                  this.holdDriveZone === 'chest_r')) ||
              (node.kind === 'hip' &&
                (this.holdDriveZone === 'hips' ||
                  this.holdDriveZone === 'ass_l' ||
                  this.holdDriveZone === 'ass_r')) ||
              (node.kind === 'tail' &&
                (this.holdDriveZone === 'tail' ||
                  this.holdDriveZone === 'hips' ||
                  this.holdDriveZone === 'ass_l' ||
                  this.holdDriveZone === 'ass_r')) ||
              (node.kind === 'hair' && (this.holdDriveZone === 'head' || this.holdDriveZone === 'hair')) ||
              (node.kind === 'skirt' && (this.holdDriveZone === 'skirt' || this.holdDriveZone === 'hips')));
          if (match) {
            const pMul = this.holdDriveIsSwipe
              ? (node.kind === 'tail'
                  ? 0.28
                  : node.kind === 'hair' || node.kind === 'skirt'
                    ? 0.22
                    : node.kind === 'hip'
                      ? 0.22
                      : 0.105) * (0.45 + linSens * 0.55)
              : 0.24 * config.touchPokePower;
            holdX = this.holdDriveAccel.x * pMul;
            holdY = this.holdDriveAccel.y * pMul;
            holdZ = this.holdDriveAccel.z * pMul;
          }
        }

        const hipBoneDirectGravY = node.kind === 'hip' ? -9.81 * bpGluteGrav * config.gluteGravityPull : 0;
        const hipBoneShockY =
          node.kind === 'hip'
            ? (node.side < 0 ? this.stepShockL : node.side > 0 ? this.stepShockR : (this.stepShockL + this.stepShockR) * 0.5) *
              0.55 *
              config.gluteStepImpact
            : 0;
        const chestBoneShockY =
          node.kind === 'chest'
            ? (-(Math.abs(this.stepShockL) + Math.abs(this.stepShockR)) * 0.24 - (this.stepShockL + this.stepShockR) * 0.16) *
              Math.min(1.6, config.chestBounce)
            : 0;

        const skipCollisionSubstep =
          subSteps > 1 &&
          sIdx < subSteps - 1 &&
          (node.kind === 'hair' || node.kind === 'skirt' || node.kind === 'tail');

        _tailWaveVec.set(0, 0, 0);
        if (node.kind === 'tail' && this.tailSwimEnergy > 0.005 && partGain > 0.001) {
          const uFrac = Math.min(1.0, (node.chainDepth + 1) / Math.max(1, this.maxTailDepth + 1));
          const smoothU = uFrac * uFrac * (3.0 - 2.0 * uFrac);
          const chainPhaseSpan = Math.min(3.35, 2.0 + Math.max(0, this.maxTailDepth) * 0.22);
          const waveP = this.tailWavePhase - uFrac * chainPhaseSpan;
          const omegaTail = 2.0 * Math.PI * pFreq;
          const invK2Tail = omegaTail * omegaTail;
          const waveEnv = 0.22 + 0.78 * smoothU;
          const targetRad = 0.095 * this.tailSwimEnergy * waveEnv;
          const waveMag = targetRad * Math.max(0.04, node.boneLen) * invK2Tail;
          _tailWaveVec
            .copy(_tailLat)
            .multiplyScalar(Math.sin(waveP) * waveMag)
            .addScaledVector(_tailVert, Math.cos(waveP * 2.0) * waveMag * 0.14);
        }

        stepBlenderTailBone(
          node,
          pFreq,
          pZeta,
          node.kind === 'hip' ? hipAsym : node.kind === 'chest' ? chestAsym : 1.0,
          partGain,
          _windWorld.x * windScale + _centrifugalVec.x + _tailWaveVec.x + holdX,
          gravWorldY * gravScale + hipBoneDirectGravY + hipBoneShockY + chestBoneShockY + _windWorld.y * windScale + _tailWaveVec.y + holdY,
          _windWorld.z * windScale + _centrifugalVec.z + _tailWaveVec.z + holdZ,
          maxCone,
          colliderCushion,
          h,
          bpChainFollow,
          bpChestInert,
          bpBoneLock,
          this.bodyWorld,
          this.bodyColParams,
          skipCollisionSubstep,
          decay16
        );
        if (node.kind === 'chest') {
          if (node.side === -1 && chestIdxL < 0) chestIdxL = i;
          else if (node.side === 1 && chestIdxR < 0) chestIdxR = i;
        }
        if (sIdx === subSteps - 1) {
          this.lastWrittenQuats[i].copy(node.bone.quaternion);
          this.lastWrittenValid[i] = true;
        }
      }

      if (this.capeNodes.length > 1 && skirtGain > 0.001) {
        applyCapeSheetCoherence(this.capeNodes, h);
        if (sIdx === subSteps - 1) {
          for (let i = 0; i < this.nodes.length; i++) {
            if (this.nodes[i].isCapeCloth && !(hasExcluded && excludedBones!.has(this.nodes[i].bone))) {
              this.lastWrittenQuats[i].copy(this.nodes[i].bone.quaternion);
            }
          }
        }
      }

      if (this.tailNodes.length > 1 && tailGain > 0.001) {
        applyTailChainCoherence(this.tailNodes, h);
        if (sIdx === subSteps - 1) {
          for (let i = 0; i < this.nodes.length; i++) {
            if (this.nodes[i].kind === 'tail' && !(hasExcluded && excludedBones!.has(this.nodes[i].bone))) {
              this.lastWrittenQuats[i].copy(this.nodes[i].bone.quaternion);
            }
          }
        }
      }

      // Midline / Cleavage Anti-Tear Guard: compare left & right breast swings in SHARED world space
      // (fixes models whose left/right breast bones have different local axis orientations!)
      if (chestIdxL >= 0 && chestIdxR >= 0) {
        const nodeL = this.nodes[chestIdxL];
        const nodeR = this.nodes[chestIdxR];
        _midChestPreInvL.copy(nodeL.preJiggleQuat).invert();
        _midChestPreInvR.copy(nodeR.preJiggleQuat).invert();
        _midChestRelL.multiplyQuaternions(_midChestPreInvL, nodeL.bone.quaternion);
        _midChestRelR.multiplyQuaternions(_midChestPreInvR, nodeR.bone.quaternion);

        if (nodeL.bone.parent) nodeL.bone.parent.getWorldQuaternion(_midParentQL);
        else _midParentQL.identity();
        if (nodeR.bone.parent) nodeR.bone.parent.getWorldQuaternion(_midParentQR);
        else _midParentQR.identity();
        _midParentInvL.copy(_midParentQL).invert();
        _midParentInvR.copy(_midParentQR).invert();

        // Conjugate into shared world space: dWorld = parentWorldQ * dLocal * inv(parentWorldQ)
        _midChestRelL.premultiply(_midParentQL).multiply(_midParentInvL);
        _midChestRelR.premultiply(_midParentQR).multiply(_midParentInvR);

        if (_midChestRelL.dot(_midChestRelR) < 0) {
          _midChestRelR.set(-_midChestRelR.x, -_midChestRelR.y, -_midChestRelR.z, -_midChestRelR.w);
        }
        const dotLR = THREE.MathUtils.clamp(Math.abs(_midChestRelL.dot(_midChestRelR)), 0, 1);
        const diffAngle = 2.0 * Math.acos(dotLR);
        const maxCleavageDiff = 0.075; // ~4.3° max world-space differential (protects big-bust center bridge!)
        if (diffAngle > maxCleavageDiff) {
          const pull = Math.min(0.85, 1.0 - maxCleavageDiff / diffAngle);
          _midChestAvg.copy(_midChestRelL).slerp(_midChestRelR, 0.5);
          _midChestRelL.slerp(_midChestAvg, pull);
          _midChestRelR.slerp(_midChestAvg, pull);

          // Convert back to each bone's own local frame
          _midChestRelL.premultiply(_midParentInvL).multiply(_midParentQL);
          _midChestRelR.premultiply(_midParentInvR).multiply(_midParentQR);

          nodeL.bone.quaternion.multiplyQuaternions(nodeL.preJiggleQuat, _midChestRelL).normalize();
          nodeR.bone.quaternion.multiplyQuaternions(nodeR.preJiggleQuat, _midChestRelR).normalize();
          nodeL.bone.matrix.compose(nodeL.bone.position, nodeL.bone.quaternion, nodeL.bone.scale);
          if (nodeL.bone.parent) nodeL.bone.matrixWorld.multiplyMatrices(nodeL.bone.parent.matrixWorld, nodeL.bone.matrix);
          else nodeL.bone.matrixWorld.copy(nodeL.bone.matrix);
          nodeR.bone.matrix.compose(nodeR.bone.position, nodeR.bone.quaternion, nodeR.bone.scale);
          if (nodeR.bone.parent) nodeR.bone.matrixWorld.multiplyMatrices(nodeR.bone.parent.matrixWorld, nodeR.bone.matrix);
          else nodeR.bone.matrixWorld.copy(nodeR.bone.matrix);
          if (sIdx === subSteps - 1) {
            this.lastWrittenQuats[chestIdxL].copy(nodeL.bone.quaternion);
            this.lastWrittenQuats[chestIdxR].copy(nodeR.bone.quaternion);
          }
        }
      }

      if (chestGain > 0.001) {
        const activeHoldC =
          this.holdDriveActive &&
          (this.holdDriveZone === 'all' ||
            this.holdDriveZone === 'chest' ||
            this.holdDriveZone === 'chest_l' ||
            this.holdDriveZone === 'chest_r');
        const pMul = this.holdDriveIsSwipe
          ? 0.095 * (0.45 + linSens * 0.55)
          : 0.25 * config.touchPokePower;
        const hCL = activeHoldC && this.holdDriveZone !== 'chest_r' ? pMul : 0;
        const hCR = activeHoldC && this.holdDriveZone !== 'chest_l' ? pMul : 0;

        const chestSimZeta = Math.max(0.14, chestZeta * 0.88);
        // Inertial force F = -m * a_anchor (suppress lateral leak during vertical jumps, boost heavy Y drop/rebound)
        _inertialTmp.copy(this.chestInertialAccelL).multiplyScalar(-inertialGain).applyQuaternion(_invChestQuat);
        _inertialTmp.x *= 1.0 - chestVertDom * 0.42;
        _inertialTmp.y *= 1.12 + chestVertDom * 0.24;
        _inertialTmp.applyQuaternion(_chestQuat);

        _centrifugalVec
          .set(
            chestYawSpeed * 0.045 * config.chestSwayLateral * spinCurve,
            -Math.abs(this.stepShockL) * 0.38 - this.stepShockL * 0.18,
            chestSpinSq * 0.015 * spinCurve
          )
          .applyQuaternion(_chestQuat);

        stepAnisotropicSecondOrder3D(
          this.chestSimL,
          this.chestSimVelL,
          _anchorChestL,
          this.smoothVelChestL,
          _invChestQuat,
          chestFreqX,
          chestFreqY,
          chestFreqZ,
          chestSimZeta,
          0,
          chestAsym,
          _windWorld.x * 0.12 + _centrifugalVec.x + _inertialTmp.x + this.holdDriveAccel.x * hCL,
          gravWorldY * bpChestGrav * 0.72 + _windWorld.y * 0.12 + _centrifugalVec.y + _inertialTmp.y + this.holdDriveAccel.y * hCL,
          _windWorld.z * 0.12 + _centrifugalVec.z + _inertialTmp.z + this.holdDriveAccel.z * hCL,
          chestVertCap * 1.90,
          h
        );

        _inertialTmp.copy(this.chestInertialAccelR).multiplyScalar(-inertialGain).applyQuaternion(_invChestQuat);
        _inertialTmp.x *= 1.0 - chestVertDom * 0.42;
        _inertialTmp.y *= 1.12 + chestVertDom * 0.24;
        _inertialTmp.applyQuaternion(_chestQuat);

        _centrifugalVec
          .set(
            -chestYawSpeed * 0.045 * config.chestSwayLateral * spinCurve,
            -Math.abs(this.stepShockR) * 0.38 - this.stepShockR * 0.18,
            chestSpinSq * 0.015 * spinCurve
          )
          .applyQuaternion(_chestQuat);

        stepAnisotropicSecondOrder3D(
          this.chestSimR,
          this.chestSimVelR,
          _anchorChestR,
          this.smoothVelChestR,
          _invChestQuat,
          chestFreqX,
          chestFreqY,
          chestFreqZ,
          chestSimZeta,
          0,
          chestAsym,
          _windWorld.x * 0.12 + _centrifugalVec.x + _inertialTmp.x + this.holdDriveAccel.x * hCR,
          gravWorldY * bpChestGrav * 0.72 + _windWorld.y * 0.12 + _centrifugalVec.y + _inertialTmp.y + this.holdDriveAccel.y * hCR,
          _windWorld.z * 0.12 + _centrifugalVec.z + _inertialTmp.z + this.holdDriveAccel.z * hCR,
          chestVertCap * 1.90,
          h
        );

        // Soft-cushioned one-way ribcage front wall (no hard teleport or negative bounce snap)
        _wallDispLocal.subVectors(this.chestSimL, _anchorChestL).applyQuaternion(_invChestQuat);
        if (_wallDispLocal.z < chestWallZ) {
          const pen = Math.min(0.018 * hScale, chestWallZ - _wallDispLocal.z);
          _wallDispLocal.z = THREE.MathUtils.lerp(_wallDispLocal.z, chestWallZ, wallBlendC);
          _wallDispLocal.y += pen * 0.08 * config.squashStretchGain;
          _wallDispLocal.x += pen * 0.05 * config.poissonVolumeBulge;
          this.chestSimL.copy(_wallDispLocal).applyQuaternion(_chestQuat).add(_anchorChestL);
          _wallVelLocal.subVectors(this.chestSimVelL, this.smoothVelChestL).applyQuaternion(_invChestQuat);
          if (_wallVelLocal.z < 0) {
            _wallVelLocal.z *= 0.15;
            this.chestSimVelL.copy(_wallVelLocal).applyQuaternion(_chestQuat).add(this.smoothVelChestL);
          }
        }
        _wallDispLocal.subVectors(this.chestSimR, _anchorChestR).applyQuaternion(_invChestQuat);
        if (_wallDispLocal.z < chestWallZ) {
          const pen = Math.min(0.018 * hScale, chestWallZ - _wallDispLocal.z);
          _wallDispLocal.z = THREE.MathUtils.lerp(_wallDispLocal.z, chestWallZ, wallBlendC);
          _wallDispLocal.y += pen * 0.08 * config.squashStretchGain;
          _wallDispLocal.x -= pen * 0.05 * config.poissonVolumeBulge;
          this.chestSimR.copy(_wallDispLocal).applyQuaternion(_chestQuat).add(_anchorChestR);
          _wallVelLocal.subVectors(this.chestSimVelR, this.smoothVelChestR).applyQuaternion(_invChestQuat);
          if (_wallVelLocal.z < 0) {
            _wallVelLocal.z *= 0.15;
            this.chestSimVelR.copy(_wallVelLocal).applyQuaternion(_chestQuat).add(this.smoothVelChestR);
          }
        }
      } else {
        this.chestSimL.lerp(_anchorChestL, lerp16);
        this.chestSimR.lerp(_anchorChestR, lerp16);
        this.chestSimVelL.multiplyScalar(decay16);
        this.chestSimVelR.multiplyScalar(decay16);
      }

      if (gluteGain > 0.001) {
        const activeHoldH =
          this.holdDriveActive &&
          (this.holdDriveZone === 'all' ||
            this.holdDriveZone === 'hips' ||
            this.holdDriveZone === 'ass_l' ||
            this.holdDriveZone === 'ass_r');
        const swipeMulH = this.hasHipBones ? 0.24 : 0.42;
        const pMul = this.holdDriveIsSwipe
          ? swipeMulH * (0.50 + linSens * 0.50)
          : 0.36 * config.touchPokePower;
        const hHL = activeHoldH && this.holdDriveZone !== 'ass_r' ? pMul : 0;
        const hHR = activeHoldH && this.holdDriveZone !== 'ass_l' ? pMul : 0;
        const gGrav = -9.81 * config.gluteGravityPull * bpGluteGrav * 0.58;
        const swipeBounceY =
          activeHoldH && this.holdDriveIsSwipe
            ? (Math.hypot(this.holdDriveAccel.x, this.holdDriveAccel.z) * 0.24 + Math.abs(this.holdDriveYaw) * 0.18) * pMul
            : 0;
        const hipSimZeta = Math.max(0.14, gluteZeta * 0.90);

        _inertialTmp.copy(this.hipInertialAccelL).multiplyScalar(-gluteInertialGain).applyQuaternion(_invHipQuat);
        _inertialTmp.x *= 1.0 - hipVertDom * 0.18;
        _inertialTmp.y *= 1.0 + hipVertDom * 0.26;
        _inertialTmp.z *= 1.08;
        _inertialTmp.applyQuaternion(_hipQuat);

        _centrifugalVec
          .set(
            hipYawSpeed * 0.095 * config.gluteSpreadX * spinCurve,
            this.stepShockL * 0.62 * config.gluteStepImpact,
            -(chestSpinSq * 0.022 + Math.abs(hipYawSpeed) * 0.075) * spinCurve
          )
          .applyQuaternion(_hipQuat);

        stepAnisotropicSecondOrder3D(
          this.hipSimL,
          this.hipSimVelL,
          _anchorHipL,
          this.smoothVelHipL,
          _invHipQuat,
          hipFreqX * 0.80,
          hipFreqY * 0.82,
          hipFreqZ * 0.84,
          hipSimZeta,
          0,
          hipAsym,
          _windWorld.x * 0.10 + _centrifugalVec.x + _inertialTmp.x + this.holdDriveAccel.x * hHL,
          gGrav + _windWorld.y * 0.10 + _centrifugalVec.y + _inertialTmp.y + this.holdDriveAccel.y * hHL + swipeBounceY,
          _windWorld.z * 0.10 + _centrifugalVec.z + _inertialTmp.z + this.holdDriveAccel.z * hHL,
          hipVertCap * 1.95,
          h
        );

        _inertialTmp.copy(this.hipInertialAccelR).multiplyScalar(-gluteInertialGain).applyQuaternion(_invHipQuat);
        _inertialTmp.x *= 1.0 - hipVertDom * 0.18;
        _inertialTmp.y *= 1.0 + hipVertDom * 0.26;
        _inertialTmp.z *= 1.08;
        _inertialTmp.applyQuaternion(_hipQuat);

        _centrifugalVec
          .set(
            -hipYawSpeed * 0.095 * config.gluteSpreadX * spinCurve,
            this.stepShockR * 0.62 * config.gluteStepImpact,
            -(chestSpinSq * 0.022 + Math.abs(hipYawSpeed) * 0.075) * spinCurve
          )
          .applyQuaternion(_hipQuat);

        stepAnisotropicSecondOrder3D(
          this.hipSimR,
          this.hipSimVelR,
          _anchorHipR,
          this.smoothVelHipR,
          _invHipQuat,
          hipFreqX * 0.80,
          hipFreqY * 0.82,
          hipFreqZ * 0.84,
          hipSimZeta,
          0,
          hipAsym,
          _windWorld.x * 0.10 + _centrifugalVec.x + _inertialTmp.x + this.holdDriveAccel.x * hHR,
          gGrav + _windWorld.y * 0.10 + _centrifugalVec.y + _inertialTmp.y + this.holdDriveAccel.y * hHR + swipeBounceY,
          _windWorld.z * 0.10 + _centrifugalVec.z + _inertialTmp.z + this.holdDriveAccel.z * hHR,
          hipVertCap * 1.95,
          h
        );

        // Soft-cushioned one-way pelvis back wall with gentle rebound transfer to Y/X
        _wallDispLocal.subVectors(this.hipSimL, _anchorHipL).applyQuaternion(_invHipQuat);
        if (_wallDispLocal.z > pelvisWallZ) {
          const pen = Math.min(0.024 * hScale, _wallDispLocal.z - pelvisWallZ);
          _wallDispLocal.z = THREE.MathUtils.lerp(_wallDispLocal.z, pelvisWallZ, wallBlendH);
          _wallDispLocal.y += pen * 0.14 * config.squashStretchGain;
          _wallDispLocal.x += pen * 0.08 * config.poissonVolumeBulge;
          this.hipSimL.copy(_wallDispLocal).applyQuaternion(_hipQuat).add(_anchorHipL);
          _wallVelLocal.subVectors(this.hipSimVelL, this.smoothVelHipL).applyQuaternion(_invHipQuat);
          if (_wallVelLocal.z > 0) {
            _wallVelLocal.z *= -0.28;
            this.hipSimVelL.copy(_wallVelLocal).applyQuaternion(_hipQuat).add(this.smoothVelHipL);
          }
        }
        _wallDispLocal.subVectors(this.hipSimR, _anchorHipR).applyQuaternion(_invHipQuat);
        if (_wallDispLocal.z > pelvisWallZ) {
          const pen = Math.min(0.024 * hScale, _wallDispLocal.z - pelvisWallZ);
          _wallDispLocal.z = THREE.MathUtils.lerp(_wallDispLocal.z, pelvisWallZ, wallBlendH);
          _wallDispLocal.y += pen * 0.14 * config.squashStretchGain;
          _wallDispLocal.x -= pen * 0.08 * config.poissonVolumeBulge;
          this.hipSimR.copy(_wallDispLocal).applyQuaternion(_hipQuat).add(_anchorHipR);
          _wallVelLocal.subVectors(this.hipSimVelR, this.smoothVelHipR).applyQuaternion(_invHipQuat);
          if (_wallVelLocal.z > 0) {
            _wallVelLocal.z *= -0.28;
            this.hipSimVelR.copy(_wallVelLocal).applyQuaternion(_hipQuat).add(this.smoothVelHipR);
          }
        }
      } else {
        this.hipSimL.lerp(_anchorHipL, lerp16);
        this.hipSimR.lerp(_anchorHipR, lerp16);
        this.hipSimVelL.multiplyScalar(decay16);
        this.hipSimVelR.multiplyScalar(decay16);
      }

      const activeHoldLower =
        this.holdDriveActive && (this.holdDriveZone === 'all' || this.holdDriveZone === 'hips');
      const holdThighScale = activeHoldLower
        ? (this.holdDriveIsSwipe ? 0.20 * (0.45 + linSens * 0.55) : 0.16 * config.touchPokePower)
        : 0;
      const holdBellyScale = this.holdDriveActive && (this.holdDriveZone === 'all' || this.holdDriveZone === 'belly')
        ? (this.holdDriveIsSwipe ? 0.18 * (0.45 + linSens * 0.55) : 0.22 * config.touchPokePower)
        : 0;

      if (thighGain > 0.001) {
        const thShock = config.thighStepShock;
        const thVol = Math.max(0.4, Math.min(1.6, config.thighVolumeBulge));
        stepSecondOrder3D(
          this.thighSimL,
          this.thighSimVelL,
          _thighPosL,
          this.smoothVelThighL,
          baseFreqHz * fRatioY * 1.02,
          Math.max(0.36, baseZeta * 1.12),
          0,
          1.0,
          this.stepShockL * 0.11 * thShock * thVol + this.holdDriveAccel.x * holdThighScale,
          gravWorldY * 0.02 + this.stepShockL * 0.24 * thShock + this.holdDriveAccel.y * holdThighScale,
          this.stepShockL * 0.09 * thShock * thVol + this.holdDriveAccel.z * holdThighScale,
          thighVertCap * 1.25,
          h
        );
        stepSecondOrder3D(
          this.thighSimR,
          this.thighSimVelR,
          _thighPosR,
          this.smoothVelThighR,
          baseFreqHz * fRatioY * 1.02,
          Math.max(0.36, baseZeta * 1.12),
          0,
          1.0,
          -this.stepShockR * 0.11 * thShock * thVol + this.holdDriveAccel.x * holdThighScale,
          gravWorldY * 0.02 + this.stepShockR * 0.24 * thShock + this.holdDriveAccel.y * holdThighScale,
          this.stepShockR * 0.09 * thShock * thVol + this.holdDriveAccel.z * holdThighScale,
          thighVertCap * 1.25,
          h
        );
      } else {
        this.thighSimL.lerp(_thighPosL, lerp16);
        this.thighSimR.lerp(_thighPosR, lerp16);
        this.thighSimVelL.multiplyScalar(decay16);
        this.thighSimVelR.multiplyScalar(decay16);
      }

      if (bellyGain > 0.001) {
        _tmpOffset.copy(_anchorBelly);
        // Subtle overdamped core inertia: gentle landing settle without violent front/back snapping
        const bellyInert = -inertialGain * 0.08 * Math.min(1.0, bellyGain);
        stepSecondOrder3D(
          this.bellySim,
          this.bellySimVel,
          _tmpOffset,
          this.smoothVelBelly,
          Math.max(1.25, baseFreqHz * 1.35),
          Math.max(0.75, baseZeta * 2.4),
          0,
          1.0,
          this.bellyInertialAccel.x * bellyInert * 0.6 + this.holdDriveAccel.x * holdBellyScale * 0.35,
          gravWorldY * 0.012 + (this.stepShockL + this.stepShockR) * 0.04 * Math.min(1.0, bellyGain) + this.bellyInertialAccel.y * bellyInert + this.holdDriveAccel.y * holdBellyScale * 0.45,
          this.bellyInertialAccel.z * bellyInert * 0.35 + this.holdDriveAccel.z * holdBellyScale * 0.25,
          bellyVertCap * 1.1,
          h
        );
      } else {
        this.bellySim.lerp(_anchorBelly, lerp20);
        this.bellySimVel.multiplyScalar(decay20);
      }

      // Soft cute mochi cheek spring (triggered by face/head tap or sharp jumps, never jitters at rest)
      const holdFaceScale = this.holdDriveActive && (this.holdDriveZone === 'head' || this.holdDriveZone === 'all')
        ? (this.holdDriveIsSwipe ? 0.07 * (0.4 + linSens * 0.4) : 0.16 * config.touchPokePower)
        : 0;
      stepSecondOrder3D(
        this.faceSim,
        this.faceSimVel,
        _anchorFace,
        this.smoothVelFace,
        baseFreqHz * 1.18,
        Math.max(0.18, baseZeta * 0.82),
        0,
        1.08,
        this.holdDriveAccel.x * holdFaceScale,
        this.stepShockL * 0.10 + this.holdDriveAccel.y * holdFaceScale,
        this.holdDriveAccel.z * holdFaceScale,
        faceVertCap * 1.35,
        h
      );

      const maxChestEff = this.hasChestBones ? 1.70 : 2.15;
      const cEffL = Math.min(maxChestEff, chestGain * (0.45 + linSens * 0.70));
      const cEffR = Math.min(maxChestEff, chestGain * (0.45 + linSens * 0.70));

      _tmpOffset.subVectors(this.chestSimL, _anchorChestL).applyQuaternion(_invChestQuat);
      _tmpOffset.x *= cEffL * config.chestSwayLateral * chestLatAtten;
      _tmpOffset.y *= cEffL;
      _tmpOffset.z *= cEffL;
      _tmpOffset.add(_localGravChest);
      const pinchPush = combatRailClamp(
        Math.abs(this.chestDispL.y - this.chestDispR.y) * 0.10 * config.chestCleavagePinch * chestLatAtten,
        chestVertCap * 0.24
      );
      this.chestDispL.set(
        combatRailClamp(_tmpOffset.x - pinchPush, chestVertCap * 0.72),
        combatRailClamp(_tmpOffset.y, chestVertCap),
        combatRailClamp(_tmpOffset.z, chestVertCap * 0.85)
      );

      _tmpOffset.subVectors(this.chestSimR, _anchorChestR).applyQuaternion(_invChestQuat);
      _tmpOffset.x *= cEffR * config.chestSwayLateral * chestLatAtten;
      _tmpOffset.y *= cEffR;
      _tmpOffset.z *= cEffR;
      _tmpOffset.add(_localGravChest);
      this.chestDispR.set(
        combatRailClamp(_tmpOffset.x + pinchPush, chestVertCap * 0.72),
        combatRailClamp(_tmpOffset.y, chestVertCap),
        combatRailClamp(_tmpOffset.z, chestVertCap * 0.85)
      );

      const gEff = Math.min(this.hasHipBones ? 2.10 : 2.25, gluteGain * (0.48 + linSens * 0.72));

      _tmpOffset.subVectors(this.hipSimL, _anchorHipL).applyQuaternion(_invHipQuat);
      _tmpOffset.x *= gEff * config.gluteSpreadX * hipLatAtten;
      _tmpOffset.y *= gEff;
      _tmpOffset.z *= gEff;
      _tmpOffset.add(_localGravHip);
      this.hipDispL.set(
        combatRailClamp(_tmpOffset.x, hipVertCap * 0.78),
        combatRailClamp(_tmpOffset.y, hipVertCap),
        combatRailClamp(_tmpOffset.z, hipVertCap * 0.90)
      );

      _tmpOffset.subVectors(this.hipSimR, _anchorHipR).applyQuaternion(_invHipQuat);
      _tmpOffset.x *= gEff * config.gluteSpreadX * hipLatAtten;
      _tmpOffset.y *= gEff;
      _tmpOffset.z *= gEff;
      _tmpOffset.add(_localGravHip);
      this.hipDispR.set(
        combatRailClamp(_tmpOffset.x, hipVertCap * 0.78),
        combatRailClamp(_tmpOffset.y, hipVertCap),
        combatRailClamp(_tmpOffset.z, hipVertCap * 0.90)
      );

      const tEff = Math.min(1.9, thighGain * (0.42 + linSens * 0.68));
      _tmpOffset.subVectors(this.thighSimL, _thighPosL).applyQuaternion(_invHipQuat).multiplyScalar(tEff);
      this.thighDispL.set(
        combatRailClamp(_tmpOffset.x, thighVertCap),
        combatRailClamp(_tmpOffset.y, thighVertCap),
        combatRailClamp(_tmpOffset.z, thighVertCap)
      );
      _tmpOffset.subVectors(this.thighSimR, _thighPosR).applyQuaternion(_invHipQuat).multiplyScalar(tEff);
      this.thighDispR.set(
        combatRailClamp(_tmpOffset.x, thighVertCap),
        combatRailClamp(_tmpOffset.y, thighVertCap),
        combatRailClamp(_tmpOffset.z, thighVertCap)
      );

      // Anatomical diaphragm respiration wave (operates cleanly even when belly jiggle is disabled)
      const rawBreathVal = config.bellyBreathDepth > 0.001
        ? Math.sin(this.clockSec * 2.0 * config.bellyBreathRate) * 0.0032 * hScale * config.bellyBreathDepth
        : 0.0;
      const breathZClamped = combatRailClamp(rawBreathVal, bellyVertCap * 0.65);

      const bEffXY = Math.min(0.55, bellyGain * 0.36) * Math.max(0.25, worldScaleBias * 0.55);
      const bEffZ = Math.min(0.55, bellyGain * 0.30) * Math.max(0.25, worldScaleBias * 0.55);
      _tmpOffset.subVectors(this.bellySim, _anchorBelly).applyQuaternion(_invChestQuat);
      const jiggleZ = combatRailClamp(_tmpOffset.z * bEffZ, bellyVertCap * 0.55);
      this.bellyDisp.set(
        combatRailClamp(_tmpOffset.x * bEffXY, bellyVertCap * 0.75),
        combatRailClamp(_tmpOffset.y * bEffXY, bellyVertCap),
        jiggleZ + breathZClamped
      );

      const fEff = Math.min(1.35, (0.65 + master * 0.35));
      _tmpOffset.subVectors(this.faceSim, _anchorFace).applyQuaternion(_invFaceQuat).multiplyScalar(fEff);
      this.faceDisp.set(
        combatRailClamp(_tmpOffset.x, faceVertCap),
        combatRailClamp(_tmpOffset.y, faceVertCap),
        combatRailClamp(_tmpOffset.z, faceVertCap * 0.85)
      );

      const dW = decay16;
      // Smooth center-safe secondary chest jelly aftershock wave (Y/Z only, X=0 protects sternum midline)
      const rippleGainC = THREE.MathUtils.clamp(config.chestRippleAmp, 0, 1.8) * Math.min(1.4, chestGain);
      if (rippleGainC > 0.02) {
        const waveCapC = 0.013 * hScale;
        const waveFreqC = Math.max(2.4, chestFreqHz * 1.48 * THREE.MathUtils.clamp(config.chestRippleFreq, 0.6, 2.2));
        const waveOmegaC = 2.0 * Math.PI * waveFreqC;
        const waveZetaC = 0.22;
        const invWCK2 = waveOmegaC * waveOmegaC;
        const wck1 = 2.0 * waveZetaC * waveOmegaC;
        const drvScaleC = 0.022 * rippleGainC;

        _wallVelLocal.subVectors(this.chestSimVelL, this.smoothVelChestL).applyQuaternion(_invChestQuat);
        const awCLY = (-this.chestWaveL.y * invWCK2 - wck1 * this.chestWaveVelL.y) + _wallVelLocal.y * drvScaleC * waveOmegaC;
        const awCLZ = (-this.chestWaveL.z * invWCK2 - wck1 * this.chestWaveVelL.z) + _wallVelLocal.z * drvScaleC * waveOmegaC;
        this.chestWaveVelL.y += h * THREE.MathUtils.clamp(awCLY, -45, 45);
        this.chestWaveVelL.z += h * THREE.MathUtils.clamp(awCLZ, -45, 45);
        this.chestWaveL.set(
          0,
          combatRailClamp(this.chestWaveL.y + h * this.chestWaveVelL.y, waveCapC),
          combatRailClamp(this.chestWaveL.z + h * this.chestWaveVelL.z, waveCapC)
        );

        _wallVelLocal.subVectors(this.chestSimVelR, this.smoothVelChestR).applyQuaternion(_invChestQuat);
        const awCRY = (-this.chestWaveR.y * invWCK2 - wck1 * this.chestWaveVelR.y) + _wallVelLocal.y * drvScaleC * waveOmegaC;
        const awCRZ = (-this.chestWaveR.z * invWCK2 - wck1 * this.chestWaveVelR.z) + _wallVelLocal.z * drvScaleC * waveOmegaC;
        this.chestWaveVelR.y += h * THREE.MathUtils.clamp(awCRY, -45, 45);
        this.chestWaveVelR.z += h * THREE.MathUtils.clamp(awCRZ, -45, 45);
        this.chestWaveR.set(
          0,
          combatRailClamp(this.chestWaveR.y + h * this.chestWaveVelR.y, waveCapC),
          combatRailClamp(this.chestWaveR.z + h * this.chestWaveVelR.z, waveCapC)
        );
      } else {
        this.chestWaveL.multiplyScalar(dW);
        this.chestWaveR.multiplyScalar(dW);
        this.chestWaveVelL.multiplyScalar(dW);
        this.chestWaveVelR.multiplyScalar(dW);
      }

      // Smooth center-safe posterior glute aftershock wave (active on both rigged and unrigged models)
      const rippleGainH = THREE.MathUtils.clamp(config.gluteRippleAmp, 0, 1.8) * Math.min(1.5, gluteGain);
      if (rippleGainH > 0.02) {
        const waveCap = 0.014 * hScale;
        const waveOmega = 2.0 * Math.PI * Math.max(2.2, hipFreqHz * 1.45);
        const waveZeta = 0.22;
        const invWK2 = waveOmega * waveOmega;
        const wk1 = 2.0 * waveZeta * waveOmega;
        const drvScale = 0.022 * rippleGainH;

        _wallVelLocal.subVectors(this.hipSimVelL, this.smoothVelHipL).applyQuaternion(_invHipQuat);
        const awLY = (-this.hipWaveL.y * invWK2 - wk1 * this.hipWaveVelL.y) + _wallVelLocal.y * drvScale * waveOmega;
        const awLZ = (-this.hipWaveL.z * invWK2 - wk1 * this.hipWaveVelL.z) + _wallVelLocal.z * drvScale * waveOmega;
        this.hipWaveVelL.y += h * THREE.MathUtils.clamp(awLY, -40, 40);
        this.hipWaveVelL.z += h * THREE.MathUtils.clamp(awLZ, -40, 40);
        this.hipWaveL.set(0, combatRailClamp(this.hipWaveL.y + h * this.hipWaveVelL.y, waveCap), combatRailClamp(this.hipWaveL.z + h * this.hipWaveVelL.z, waveCap));

        _wallVelLocal.subVectors(this.hipSimVelR, this.smoothVelHipR).applyQuaternion(_invHipQuat);
        const awRY = (-this.hipWaveR.y * invWK2 - wk1 * this.hipWaveVelR.y) + _wallVelLocal.y * drvScale * waveOmega;
        const awRZ = (-this.hipWaveR.z * invWK2 - wk1 * this.hipWaveVelR.z) + _wallVelLocal.z * drvScale * waveOmega;
        this.hipWaveVelR.y += h * THREE.MathUtils.clamp(awRY, -40, 40);
        this.hipWaveVelR.z += h * THREE.MathUtils.clamp(awRZ, -40, 40);
        this.hipWaveR.set(0, combatRailClamp(this.hipWaveR.y + h * this.hipWaveVelR.y, waveCap), combatRailClamp(this.hipWaveR.z + h * this.hipWaveVelR.z, waveCap));
      } else {
        this.hipWaveL.multiplyScalar(dW);
        this.hipWaveR.multiplyScalar(dW);
        this.hipWaveVelL.multiplyScalar(dW);
        this.hipWaveVelR.multiplyScalar(dW);
      }
    }

    const rotAlpha = 1.0 - Math.exp(-12.0 * safeDt);
    let pelvisUpdated = false;
    if (this.pelvisRotBone && gluteGain > 0.05 && config.pelvisCounterSway > 0.05) {
      const hipAvgX = (this.hipDispL.x + this.hipDispR.x) * 0.5 * config.pelvisCounterSway;
      const hipAvgZ = (this.hipDispL.z + this.hipDispR.z) * 0.5 * config.pelvisCounterSway;
      const tx = THREE.MathUtils.clamp(hipAvgZ * 0.22, -0.018, 0.018);
      const ty = THREE.MathUtils.clamp(hipAvgX * 0.26, -0.02, 0.02);
      const tz = THREE.MathUtils.clamp(-hipAvgX * 0.16, -0.015, 0.015);
      this.smoothPelvisEuler.lerp(_tmpOffset.set(tx, ty, tz), rotAlpha);
      if (
        Math.abs(this.smoothPelvisEuler.x) +
          Math.abs(this.smoothPelvisEuler.y) +
          Math.abs(this.smoothPelvisEuler.z) >
        1e-4
      ) {
        _pelvisEuler.set(this.smoothPelvisEuler.x, this.smoothPelvisEuler.y, this.smoothPelvisEuler.z, 'YXZ');
        _sbQuat.setFromEuler(_pelvisEuler);
        this.pelvisRotBone.quaternion.multiply(_sbQuat);
        pelvisUpdated = true;
      }
    }

    let waistUpdated = false;
    if (this.waistRotBone && config.waistTwistInertia > 0.05 && chestGain > 0.05) {
      const chestDiffX = (this.chestDispL.x - this.chestDispR.x) * 0.5 * config.waistTwistInertia;
      const chestAvgZ = (this.chestDispL.z + this.chestDispR.z) * 0.5 * config.waistTwistInertia;
      const tx = THREE.MathUtils.clamp(chestAvgZ * 0.18, -0.014, 0.014);
      const ty = THREE.MathUtils.clamp(chestDiffX * 0.28, -0.018, 0.018);
      this.smoothWaistEuler.lerp(_tmpOffset.set(tx, ty, 0), rotAlpha);
      if (Math.abs(this.smoothWaistEuler.x) + Math.abs(this.smoothWaistEuler.y) > 1e-4) {
        _waistEuler.set(this.smoothWaistEuler.x, this.smoothWaistEuler.y, 0, 'YXZ');
        _sbQuat.setFromEuler(_waistEuler);
        this.waistRotBone.quaternion.multiply(_sbQuat);
        waistUpdated = true;
      }
    }

    if (pelvisUpdated && this.pelvisRotBone) {
      this.pelvisRotBone.updateMatrixWorld(true);
    } else if (waistUpdated && this.waistRotBone) {
      this.waistRotBone.updateMatrixWorld(true);
    }

    uniforms.uChestOffsetL.value.copy(this.chestDispL);
    uniforms.uChestOffsetR.value.copy(this.chestDispR);
    uniforms.uChestOffset.value.copy(this.chestDispL).add(this.chestDispR).multiplyScalar(0.5);
    uniforms.uChestWaveL.value.copy(this.chestWaveL);
    uniforms.uChestWaveR.value.copy(this.chestWaveR);

    uniforms.uHipOffsetL.value.copy(this.hipDispL);
    uniforms.uHipOffsetR.value.copy(this.hipDispR);
    uniforms.uHipOffset.value.copy(this.hipDispL).add(this.hipDispR).multiplyScalar(0.5);
    uniforms.uHipWaveL.value.copy(this.hipWaveL);
    uniforms.uHipWaveR.value.copy(this.hipWaveR);

    uniforms.uThighOffsetL.value.copy(this.thighDispL);
    uniforms.uThighOffsetR.value.copy(this.thighDispR);
    uniforms.uBellyOffset.value.copy(this.bellyDisp);
    const chestBreathLift = config.bellyBreathDepth > 0.001
      ? Math.sin(this.clockSec * 2.0 * config.bellyBreathRate) * 0.0022 * hScale * config.bellyBreathDepth
      : 0.0;
    uniforms.uBreathLift.value.set(0, chestBreathLift * 0.35, chestBreathLift * 0.65);
    uniforms.uFaceOffset.value.copy(this.faceDisp);

    const _uOpt = uniforms as unknown as { uDisableBodySculpt?: { value: number } }; if (_uOpt.uDisableBodySculpt) _uOpt.uDisableBodySculpt.value = this.hasHumanoidBody ? 0.0 : 1.0;
    uniforms.uUseVertexChest.value = this.hasHumanoidBody && chestPart.enabled && !this.hasChestBones ? 1.0 : 0.0;
    uniforms.uUseVertexHip.value = this.hasHumanoidBody && glutePart.enabled && !this.hasHipBones ? 1.0 : 0.0;
    uniforms.uUseVertexThigh.value = this.hasHumanoidBody && thighPart.enabled ? 1.0 : 0.0;
    uniforms.uUseVertexBelly.value =
      this.hasHumanoidBody && (bellyPart.enabled || config.bellyBreathDepth > 0.01) ? 1.0 : 0.0;

    uniforms.uZZZSquashVolume.value.set(
      this.hasHumanoidBody && (chestPart.enabled || glutePart.enabled) ? config.squashStretchGain : 0.0,
      this.hasHumanoidBody && (chestPart.enabled || glutePart.enabled) ? config.poissonVolumeBulge : 0.0,
      Math.max(config.chestColliderCushion, config.hipColliderCushion),
      this.hasHumanoidBody ? config.gravityWeight : 0.0
    );
  }

  /**
   * Silent physics settle warmup (inspired by three-mmd warmupPhysics):
   * Settles hair, skirts & soft-tissue rest gravity without initial pose-jump velocity spikes.
   */
  warmup(
    steps: number,
    config: BhhUnifiedJiggleConfig,
    uniforms: MMDShaderUniforms,
    modelHeight = 1.65,
    worldScale = 1.0,
    excludedBones: Set<THREE.Bone> | null = null
  ) {
    this.resetOscillators();
    this.update(1 / 60, config, uniforms, modelHeight, worldScale, excludedBones, 1);

    const n = Math.max(1, Math.min(24, Math.round(steps)));
    for (let s = 0; s < n; s++) {
      for (let i = 0; i < this.nodes.length; i++) {
        const node = this.nodes[i];
        if (excludedBones?.has(node.bone)) continue;
        node.bone.quaternion.copy(node.preJiggleQuat);
        node.bone.scale.set(1, 1, 1);
        node.bone.updateMatrix();
        if (node.bone.parent) {
          node.bone.matrixWorld.multiplyMatrices(node.bone.parent.matrixWorld, node.bone.matrix);
        } else {
          node.bone.matrixWorld.copy(node.bone.matrix);
        }
        node.smoothedPoseVel.set(0, 0, 0);
        node.prevSmoothedPoseVel.set(0, 0, 0);
        node.smoothedPoseAccel.set(0, 0, 0);
      }
      this.smoothVelChestL.set(0, 0, 0);
      this.smoothVelChestR.set(0, 0, 0);
      this.smoothVelHipL.set(0, 0, 0);
      this.smoothVelHipR.set(0, 0, 0);
      this.smoothVelBelly.set(0, 0, 0);
      this.smoothVelFace.set(0, 0, 0);
      this.smoothVelThighL.set(0, 0, 0);
      this.smoothVelThighR.set(0, 0, 0);
      this.prevSmoothVelChestL.set(0, 0, 0);
      this.prevSmoothVelChestR.set(0, 0, 0);
      this.prevSmoothVelHipL.set(0, 0, 0);
      this.prevSmoothVelHipR.set(0, 0, 0);
      this.prevSmoothVelBelly.set(0, 0, 0);
      this.chestInertialAccelL.set(0, 0, 0);
      this.chestInertialAccelR.set(0, 0, 0);
      this.hipInertialAccelL.set(0, 0, 0);
      this.hipInertialAccelR.set(0, 0, 0);
      this.bellyInertialAccel.set(0, 0, 0);
      this.stepShockL = 0;
      this.stepShockR = 0;
      this.smoothPelvisEuler.set(0, 0, 0);
      this.smoothWaistEuler.set(0, 0, 0);
      this.update(1 / 60, config, uniforms, modelHeight, worldScale, excludedBones, 1);
    }
  }

  getTelemetrySample(out: PhysicsFrameTelemetry, modelHeight = 1.66): void {
    const hScale = Math.max(0.3, modelHeight / 1.66);
    out.hScale = hScale;

    let chestBoneAngSum = 0;
    let chestBoneCount = 0;
    let chestBoneClip = 0;
    let hipBoneAngSum = 0;
    let hipBoneCount = 0;
    let hipBoneClip = 0;
    let hairAngSum = 0;
    let hairCount = 0;
    let skirtAngSum = 0;
    let skirtCount = 0;
    let skirtClipCount = 0;
    let armHeadAngSum = 0;
    let armHeadCount = 0;

    if (this.leftThighBone) {
      this.leftThighBone.getWorldPosition(_telThighL);
      if (this.leftKneeBone) {
        this.leftKneeBone.getWorldPosition(_telDirA);
        _telThighAxisL.subVectors(_telDirA, _telThighL);
        if (_telThighAxisL.lengthSq() > 1e-6) _telThighAxisL.normalize();
        else _telThighAxisL.set(0, -1, 0).applyQuaternion(this.leftThighBone.getWorldQuaternion(_deltaQuat)).normalize();
      } else {
        _telThighAxisL.set(0, -1, 0).applyQuaternion(this.leftThighBone.getWorldQuaternion(_deltaQuat)).normalize();
      }
    }
    if (this.rightThighBone) {
      this.rightThighBone.getWorldPosition(_telThighR);
      if (this.rightKneeBone) {
        this.rightKneeBone.getWorldPosition(_telDirA);
        _telThighAxisR.subVectors(_telDirA, _telThighR);
        if (_telThighAxisR.lengthSq() > 1e-6) _telThighAxisR.normalize();
        else _telThighAxisR.set(0, -1, 0).applyQuaternion(this.rightThighBone.getWorldQuaternion(_deltaQuat)).normalize();
      } else {
        _telThighAxisR.set(0, -1, 0).applyQuaternion(this.rightThighBone.getWorldQuaternion(_deltaQuat)).normalize();
      }
    }

    const thighRadiusSq = Math.pow(0.068 * hScale, 2);
    const thighLen = 0.38 * hScale;

    for (let i = 0; i < this.nodes.length; i++) {
      const node = this.nodes[i];
      node.bone.getWorldPosition(_telBoneHead);
      _telDirA.subVectors(node.prevPoseTailWorld, _telBoneHead);
      _telDirB.subVectors(node.simTailWorld, _telBoneHead);
      const lenA = _telDirA.length();
      const lenB = _telDirB.length();
      if (lenA < 1e-5 || lenB < 1e-5) continue;
      _telDirA.divideScalar(lenA);
      _telDirB.divideScalar(lenB);
      const ang = Math.acos(THREE.MathUtils.clamp(_telDirA.dot(_telDirB), -1, 1));

      if (node.kind === 'chest') {
        chestBoneAngSum += ang;
        chestBoneCount++;
        if (ang > 0.28 && _telDirB.z < _telDirA.z - 0.14) {
          chestBoneClip = Math.max(chestBoneClip, (_telDirA.z - _telDirB.z) * 0.04);
        }
      } else if (node.kind === 'hip') {
        hipBoneAngSum += ang;
        hipBoneCount++;
        if (ang > 0.28 && _telDirB.z > _telDirA.z + 0.14) {
          hipBoneClip = Math.max(hipBoneClip, (_telDirB.z - _telDirA.z) * 0.04);
        }
      } else if (node.kind === 'hair') {
        hairAngSum += ang;
        hairCount++;
      } else if (node.kind === 'skirt') {
        skirtAngSum += ang;
        skirtCount++;
        if (this.leftThighBone) {
          _telDirA.subVectors(node.simTailWorld, _telThighL);
          const projL = THREE.MathUtils.clamp(_telDirA.dot(_telThighAxisL), 0, thighLen);
          _telDirB.copy(_telThighL).addScaledVector(_telThighAxisL, projL);
          if (node.simTailWorld.distanceToSquared(_telDirB) < thighRadiusSq) {
            skirtClipCount++;
            continue;
          }
        }
        if (this.rightThighBone) {
          _telDirA.subVectors(node.simTailWorld, _telThighR);
          const projR = THREE.MathUtils.clamp(_telDirA.dot(_telThighAxisR), 0, thighLen);
          _telDirB.copy(_telThighR).addScaledVector(_telThighAxisR, projR);
          if (node.simTailWorld.distanceToSquared(_telDirB) < thighRadiusSq) {
            skirtClipCount++;
          }
        }
      } else if (node.kind === 'arm' || node.kind === 'head') {
        armHeadAngSum += ang;
        armHeadCount++;
      }
    }

    const cVertDisp = (this.chestDispL.length() + this.chestDispR.length()) * 0.5 / hScale;
    const cBoneDisp = chestBoneCount > 0 ? (chestBoneAngSum / chestBoneCount) * 0.045 : 0;
    out.chestDispNorm = Math.max(cVertDisp, cBoneDisp);
    out.chestVelZ = (this.chestSimVelL.z + this.chestSimVelR.z) * 0.5 / hScale;
    out.chestVelY = (this.chestSimVelL.y + this.chestSimVelR.y) * 0.5 / hScale;
    const cVertClip = Math.max(0, Math.max(-this.chestDispL.z, -this.chestDispR.z) / hScale - 0.011);
    out.chestClipDepth = Math.max(cVertClip, chestBoneClip);

    const gVertDisp = (this.hipDispL.length() + this.hipDispR.length()) * 0.5 / hScale;
    const gBoneDisp = hipBoneCount > 0 ? (hipBoneAngSum / hipBoneCount) * 0.045 : 0;
    out.gluteDispNorm = Math.max(gVertDisp, gBoneDisp);
    out.gluteVelZ = (this.hipSimVelL.z + this.hipSimVelR.z) * 0.5 / hScale;
    out.gluteVelY = (this.hipSimVelL.y + this.hipSimVelR.y) * 0.5 / hScale;
    const gVertClip = Math.max(0, Math.max(this.hipDispL.z, this.hipDispR.z) / hScale - 0.012);
    out.gluteClipDepth = Math.max(gVertClip, hipBoneClip);

    out.thighDispNorm = (this.thighDispL.length() + this.thighDispR.length()) * 0.5 / hScale;
    out.bellyDispNorm = this.bellyDisp.length() / hScale;
    out.hairDeflectRad = hairCount > 0 ? hairAngSum / hairCount : 0;
    out.skirtDeflectRad = skirtCount > 0 ? skirtAngSum / skirtCount : 0;
    out.skirtLegClipRatio = skirtCount > 0 ? skirtClipCount / skirtCount : 0;
    out.armHeadDeflectRad = armHeadCount > 0 ? armHeadAngSum / armHeadCount : 0;

    out.anchorSpeedNorm =
      ((this.smoothVelChestL.length() + this.smoothVelChestR.length()) * 0.5) / hScale;
    out.hipKineticNorm =
      (((this.smoothVelHipL.length() + this.smoothVelHipR.length()) * 0.5) +
        (this.smoothVelThighL.length() + this.smoothVelThighR.length()) * 0.35) /
      hScale;
    out.stepShockNorm = Math.max(Math.abs(this.stepShockL), Math.abs(this.stepShockR));
    out.torsoYawRate = this.lastTorsoYawRate;

    if (this.chestRefBone) {
      this.chestRefBone.getWorldQuaternion(_chestQuat);
      _telDirA.set(0, 1, 0).applyQuaternion(_chestQuat);
      out.torsoPitchAngle = Math.asin(THREE.MathUtils.clamp(_telDirA.z, -1, 1));
    } else {
      out.torsoPitchAngle = 0;
    }
    if (this.hipRefBone) {
      this.hipRefBone.getWorldPosition(_hipPos);
      out.pelvisHeightNorm = _hipPos.y / Math.max(0.3, modelHeight * 0.52);
    } else {
      out.pelvisHeightNorm = 1.0;
    }
  }
}
