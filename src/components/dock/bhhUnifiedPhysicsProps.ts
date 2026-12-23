import { TapJiggleZone, BhhUnifiedJiggleConfig, ZZZPartKey } from '../../types';
import {
  DEFAULT_BHH_JIGGLE_CONFIG,
  BhhUnifiedNumericKey,
  BHH_UNIFIED_NUMERIC_BOUNDS,
} from '../../mmd/bhh/BhhUnifiedJiggleEngine';

function clampVal(key: BhhUnifiedNumericKey, v: number): number {
  const [lo, hi] = BHH_UNIFIED_NUMERIC_BOUNDS[key];
  return Math.max(lo, Math.min(hi, Number(v.toFixed(4))));
}

export interface BhhUnifiedPropertyDef {
  key: BhhUnifiedNumericKey;
  label: string;
  description: string;
  min: number;
  max: number;
  step: number;
  unit: string;
  testZone?: TapJiggleZone;
  syncPatch?: (val: number, cur: BhhUnifiedJiggleConfig) => Partial<BhhUnifiedJiggleConfig>;
}

export interface BhhUnifiedPropertyGroup {
  id: string;
  title: string;
  subtitle: string;
  defaultOpen?: boolean;
  items: BhhUnifiedPropertyDef[];
}

export interface BhhBodyZoneControlDef {
  partKey: ZZZPartKey;
  valueKey: BhhUnifiedNumericKey;
  label: string;
  description: string;
  testZone: TapJiggleZone;
  min: number;
  max: number;
  step: number;
  unit: string;
  syncPatch?: (val: number) => Partial<BhhUnifiedJiggleConfig>;
}

export const BHH_BODY_ZONE_CONTROLS: BhhBodyZoneControlDef[] = [
  {
    partKey: 'boobs',
    valueKey: 'chestBounce',
    label: 'Chest / Bust',
    description: 'Primary breast drop weight, elastic bounce & soft wave response.',
    testZone: 'chest',
    min: 0.0,
    max: 2.2,
    step: 0.05,
    unit: 'x',
  },
  {
    partKey: 'ass',
    valueKey: 'gluteBounce',
    label: 'Glutes / Ass',
    description: 'Hip & glute recoil, step shock rebound & soft cheek wave.',
    testZone: 'hips',
    min: 0.0,
    max: 2.2,
    step: 0.05,
    unit: 'x',
  },
  {
    partKey: 'thighs',
    valueKey: 'thighSoftness',
    label: 'Thighs',
    description: 'Upper thigh flesh ripple on footsteps and sharp landings.',
    testZone: 'thigh_l',
    min: 0.0,
    max: 2.0,
    step: 0.05,
    unit: 'x',
  },
  {
    partKey: 'belly',
    valueKey: 'bellyJiggle',
    label: 'Belly / Core',
    description: 'Subtle core inertia paired with natural idle breathing swell.',
    testZone: 'belly',
    min: 0.0,
    max: 1.8,
    step: 0.05,
    unit: 'x',
  },
  {
    partKey: 'hair',
    valueKey: 'hairFlow',
    label: 'Hair Strands',
    description: 'Hair chain swing, air drag & natural follow-through lag.',
    testZone: 'hair',
    min: 0.0,
    max: 2.2,
    step: 0.05,
    unit: 'x',
    syncPatch: (val) => ({
      hairChainLag: clampVal('hairChainLag', 0.55 + val * 0.40),
    }),
  },
  {
    partKey: 'skirt',
    valueKey: 'skirtFlare',
    label: 'Skirt & Cape',
    description: 'Cloth motion, turn centrifugal flare & leg collision response.',
    testZone: 'skirt',
    min: 0.0,
    max: 2.2,
    step: 0.05,
    unit: 'x',
    syncPatch: (val) => ({
      skirtCentrifugal: clampVal('skirtCentrifugal', val * 0.98),
      centrifugalWhip: clampVal('centrifugalWhip', 0.25 + val * 0.72),
    }),
  },
  {
    partKey: 'arms',
    valueKey: 'armFollowThrough',
    label: 'Sleeves / Arms',
    description: 'Gentle inertial sleeve & forearm accent follow-through.',
    testZone: 'arm_l',
    min: 0.0,
    max: 0.8,
    step: 0.02,
    unit: 'x',
  },
  {
    partKey: 'head',
    valueKey: 'headFollowThrough',
    label: 'Head & Cheeks',
    description: 'Subtle head ribbon & cute cheek soft-spring accent.',
    testZone: 'head',
    min: 0.0,
    max: 0.8,
    step: 0.02,
    unit: 'x',
  },
];

export const BHH_UNIFIED_PROPERTY_GROUPS: BhhUnifiedPropertyGroup[] = [
  {
    id: 'core_solver',
    title: 'Core Motion & Speed',
    subtitle: 'Overall strength, natural bounce tempo, settling smoothness & travel clamp',
    defaultOpen: true,
    items: [
      {
        key: 'masterStrength',
        label: 'Master Strength',
        description: 'Global bounce scale across every enabled body zone, hair & skirt.',
        min: 0.0,
        max: 2.2,
        step: 0.05,
        unit: 'x',
        testZone: 'all',
      },
      {
        key: 'baseFrequency',
        label: 'Bounce Speed',
        description: 'Natural oscillation tempo: lower feels heavy & plush, higher feels firm & snappy.',
        min: 1.4,
        max: 7.0,
        step: 0.05,
        unit: ' Hz',
      },
      {
        key: 'dampingRatio',
        label: 'Settle Damping',
        description: 'Controls after-bounce tail: lower lingers longer, higher settles crisply.',
        min: 0.10,
        max: 0.70,
        step: 0.01,
        unit: '',
        syncPatch: () => ({
          chestDamping: 1.0,
          gluteDamping: 1.0,
        }),
      },
      {
        key: 'linearSensitivity',
        label: 'Motion & Turn Sensitivity',
        description: 'Unified responsiveness to jumps, footsteps, torso twists & sudden stops.',
        min: 0.0,
        max: 2.2,
        step: 0.05,
        unit: 'x',
        syncPatch: (val) => ({
          angularSensitivity: clampVal('angularSensitivity', val * 0.96),
          transientPunch: clampVal('transientPunch', val * 0.90),
          bpChestInertia: clampVal('bpChestInertia', 0.35 + val * 0.65),
        }),
      },
      {
        key: 'maxDisplacement',
        label: 'Max Travel Limit',
        description: 'Caps maximum swing & stretch arc during extreme spins or leaps.',
        min: 0.30,
        max: 1.50,
        step: 0.05,
        unit: 'x',
        syncPatch: (val) => ({
          bpChestSwingArc: clampVal('bpChestSwingArc', 0.25 + val * 0.90),
          bpClothBendLimit: clampVal('bpClothBendLimit', 0.25 + val * 0.90),
        }),
      },
    ],
  },
  {
    id: 'tissue_feel',
    title: 'Weight, Squash & Rebound',
    subtitle: 'Gravity pull, downward stretch/bulge, upward snap & secondary surface ripple',
    defaultOpen: false,
    items: [
      {
        key: 'gravityWeight',
        label: 'Body Gravity Pull',
        description: 'Unified downward weight & natural rest hang across bust and glutes.',
        min: 0.0,
        max: 1.5,
        step: 0.05,
        unit: 'x',
        syncPatch: (val) => ({
          gluteGravityPull: clampVal('gluteGravityPull', val),
          bpChestGravity: clampVal('bpChestGravity', val * 0.26),
          bpGluteGravity: clampVal('bpGluteGravity', val * 0.32),
        }),
      },
      {
        key: 'squashStretchGain',
        label: 'Squash & Volume Bulge',
        description: 'Vertical drop elongation paired with realistic Poisson side expansion.',
        min: 0.0,
        max: 2.0,
        step: 0.05,
        unit: 'x',
        syncPatch: (val) => ({
          poissonVolumeBulge: clampVal('poissonVolumeBulge', val * 0.95),
          thighVolumeBulge: clampVal('thighVolumeBulge', val * 0.90),
        }),
      },
      {
        key: 'reboundAsymmetry',
        label: 'Upward Rebound Snap',
        description: 'Tightens upward spring recovery relative to heavy downward drop.',
        min: 0.6,
        max: 1.8,
        step: 0.05,
        unit: 'x',
        syncPatch: (val) => ({
          chestRecoil: clampVal('chestRecoil', 0.48 + val * 0.50),
          gluteRecoil: clampVal('gluteRecoil', 0.48 + val * 0.52),
        }),
      },
      {
        key: 'chestRippleAmp',
        label: 'Soft Tissue Ripple',
        description: 'Secondary fluid aftershock ripple across chest & glutes after impacts.',
        min: 0.0,
        max: 1.8,
        step: 0.05,
        unit: 'x',
        syncPatch: (val) => ({
          gluteRippleAmp: clampVal('gluteRippleAmp', val * 0.96),
          chestRippleFreq: clampVal('chestRippleFreq', 0.96 + val * 0.20),
        }),
      },
    ],
  },
  {
    id: 'anatomy_detail',
    title: 'Chest, Hips & Breathing',
    subtitle: 'Lateral sway, posture lift, footstep shock & idle breathing depth',
    defaultOpen: false,
    items: [
      {
        key: 'chestSwayLateral',
        label: 'Bust Side Sway & Pinch',
        description: 'Controls left/right breast swing width and inward cleavage pull.',
        min: 0.0,
        max: 1.8,
        step: 0.05,
        unit: 'x',
        testZone: 'chest',
        syncPatch: (val) => ({
          chestCleavagePinch: clampVal('chestCleavagePinch', val * 0.90),
        }),
      },
      {
        key: 'chestUpwardLiftBias',
        label: 'Bust Lift vs Hang Bias',
        description: 'Negative = fuller natural rest hang; positive = higher perky rest lift.',
        min: -0.40,
        max: 0.50,
        step: 0.02,
        unit: '',
      },
      {
        key: 'gluteStepImpact',
        label: 'Step Impact & Hip Spread',
        description: 'Transfers dance footfalls & landings into glute bounce and thigh shock.',
        min: 0.0,
        max: 2.0,
        step: 0.05,
        unit: 'x',
        testZone: 'hips',
        syncPatch: (val) => ({
          thighStepShock: clampVal('thighStepShock', val * 0.88),
          gluteSpreadX: clampVal('gluteSpreadX', 0.56 + val * 0.44),
        }),
      },
      {
        key: 'bellyBreathDepth',
        label: 'Idle Breathing Depth',
        description: 'Subtle diaphragm expand/contract cycle during standing poses.',
        min: 0.0,
        max: 1.6,
        step: 0.05,
        unit: 'x',
        testZone: 'belly',
        syncPatch: (val) => ({
          bellyBreathRate: clampVal('bellyBreathRate', 0.82 + val * 0.18),
        }),
      },
    ],
  },
  {
    id: 'collision_env',
    title: 'Anti-Clip, Hair Drag & Wind',
    subtitle: 'Body/limb collision guards, cloth air resistance, stage breeze & poke force',
    defaultOpen: false,
    items: [
      {
        key: 'wcGlobalStrength',
        label: 'Body Anti-Clip Guard',
        description: 'Protects torso, cleavage & pelvis walls so soft tissue & clothes stay outside skin.',
        min: 0.0,
        max: 1.5,
        step: 0.05,
        unit: 'x',
        syncPatch: (val) => ({
          chestColliderCushion: clampVal('chestColliderCushion', val),
          hipColliderCushion: clampVal('hipColliderCushion', val),
          wcTorsoGuard: clampVal('wcTorsoGuard', val * 1.05),
          wcBreastShield: clampVal('wcBreastShield', val * 1.10),
        }),
      },
      {
        key: 'skirtLegCollision',
        label: 'Skirt & Hair Limb Guard',
        description: 'Pushes skirts, capes & hair strands cleanly around thighs, shoulders & arms.',
        min: 0.0,
        max: 1.5,
        step: 0.05,
        unit: 'x',
        syncPatch: (val) => ({
          wcLegGuard: clampVal('wcLegGuard', val),
          wcSkirtEnable: clampVal('wcSkirtEnable', val),
          wcHairEnable: clampVal('wcHairEnable', val),
          wcArmHandPush: clampVal('wcArmHandPush', val * 0.95),
        }),
      },
      {
        key: 'bpClothDrag',
        label: 'Hair & Cloth Air Drag',
        description: 'Aerodynamic resistance & gravity drape so strands & skirts glide without floating.',
        min: 0.30,
        max: 1.80,
        step: 0.05,
        unit: 'x',
        syncPatch: (val) => ({
          hairAirDrag: clampVal('hairAirDrag', val),
          bpClothGravity: clampVal('bpClothGravity', 0.20 + val * 0.32),
          bpHairGravity: clampVal('bpHairGravity', 0.12 + val * 0.24),
        }),
      },
      {
        key: 'windTurbulence',
        label: 'Stage Wind Breeze',
        description: 'Motion-coupled studio breeze for gentle hair, ribbon & skirt flutter.',
        min: 0.0,
        max: 1.8,
        step: 0.05,
        unit: 'x',
        testZone: 'hair',
      },
      {
        key: 'touchPokePower',
        label: 'Poke & Swipe Force',
        description: 'Impulse power when poking the model or swiping the camera.',
        min: 0.2,
        max: 2.2,
        step: 0.05,
        unit: 'x',
        syncPatch: (val) => ({
          cameraSwipeInertia: clampVal('cameraSwipeInertia', val * 0.95),
        }),
      },
    ],
  },
];

export function applyBhhMergedPropertyChange(
  cur: BhhUnifiedJiggleConfig,
  prop: BhhUnifiedPropertyDef,
  rawVal: number
): BhhUnifiedJiggleConfig {
  const val = clampVal(prop.key, rawVal);
  if (cur[prop.key] === val && !prop.syncPatch) {
    return cur;
  }
  const synced = prop.syncPatch ? prop.syncPatch(val, cur) : {};
  let changed = cur[prop.key] !== val;
  if (!changed) {
    for (const k of Object.keys(synced) as (keyof BhhUnifiedJiggleConfig)[]) {
      if (cur[k] !== synced[k]) {
        changed = true;
        break;
      }
    }
    if (!changed) return cur;
  }
  return {
    ...cur,
    [prop.key]: val,
    ...synced,
  };
}

export function applyBhhBodyZoneValueChange(
  cur: BhhUnifiedJiggleConfig,
  zone: BhhBodyZoneControlDef,
  rawVal: number
): BhhUnifiedJiggleConfig {
  const val = clampVal(zone.valueKey, rawVal);
  const curZonePart = cur.parts?.[zone.partKey];
  const curIntensity = curZonePart?.intensity ?? 1.0;
  if (
    cur[zone.valueKey] === val &&
    curZonePart &&
    Math.abs(curIntensity - 1.0) < 1e-4 &&
    !zone.syncPatch
  ) {
    return cur;
  }
  const synced = zone.syncPatch ? zone.syncPatch(val) : {};
  const parts = {
    ...(cur.parts || DEFAULT_BHH_JIGGLE_CONFIG.parts),
    [zone.partKey]: {
      ...(cur.parts?.[zone.partKey] || { enabled: true, intensity: 1.0, locked: false }),
      intensity: 1.0,
    },
  };
  return {
    ...cur,
    [zone.valueKey]: val,
    ...synced,
    parts,
  };
}
