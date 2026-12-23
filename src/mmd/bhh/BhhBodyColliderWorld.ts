import * as THREE from 'three';

/**
 * Mobile-first, zero-GC centralized whole-body collider map ("Single Source of Truth").
 * Updates ~20 lightweight spheres/capsules once per frame from animated bones so
 * skirts, capes, hair, tails, breasts, glutes, arms, hands, thighs, and calves
 * share one consistent body awareness map at 60 FPS on Android GPUs/CPUs.
 */

export const BODY_COL_LAYER = {
  HEAD_NECK: 1 << 0,
  TORSO: 1 << 1,
  PELVIS: 1 << 2,
  BREAST: 1 << 3,
  ARM: 1 << 4,
  HAND: 1 << 5,
  THIGH: 1 << 6,
  CALF: 1 << 7,
} as const;

export const BODY_PRIM_COUNT = 20;

export const enum BodyPrimId {
  HEAD = 0,
  FACE = 1,
  NECK = 2,
  TORSO_UPPER = 3,
  TORSO_LOWER = 4,
  PELVIS = 5,
  GLUTE_L = 6,
  GLUTE_R = 7,
  BREAST_L = 8,
  BREAST_R = 9,
  ARM_L_UPPER = 10,
  ARM_R_UPPER = 11,
  ARM_L_LOWER = 12,
  ARM_R_LOWER = 13,
  HAND_L = 14,
  HAND_R = 15,
  THIGH_L = 16,
  THIGH_R = 17,
  CALF_L = 18,
  CALF_R = 19,
}

export interface BodyPrimitive {
  id: number;
  layer: number;
  isSphere: boolean;
  a: THREE.Vector3;
  b: THREE.Vector3;
  mid: THREE.Vector3;
  halfSeg: number;
  maxRadius: number;
  radiusA: number;
  radiusB: number;
  active: boolean;
}

export interface WholeBodyBoneRefs {
  head: THREE.Bone | null;
  neck: THREE.Bone | null;
  chest: THREE.Bone | null;
  waist: THREE.Bone | null;
  hip: THREE.Bone | null;
  shoulderL: THREE.Bone | null;
  shoulderR: THREE.Bone | null;
  armL: THREE.Bone | null;
  armR: THREE.Bone | null;
  elbowL: THREE.Bone | null;
  elbowR: THREE.Bone | null;
  wristL: THREE.Bone | null;
  wristR: THREE.Bone | null;
  thighL: THREE.Bone | null;
  thighR: THREE.Bone | null;
  kneeL: THREE.Bone | null;
  kneeR: THREE.Bone | null;
  ankleL: THREE.Bone | null;
  ankleR: THREE.Bone | null;
  breastL: THREE.Bone | null;
  breastR: THREE.Bone | null;
}

export interface BodyCollisionParams {
  globalStrength: number;
  bodyPadding: number;
  skirtEnable: number;
  hairEnable: number;
  tailEnable: number;
  armHandPush: number;
  torsoGuard: number;
  legGuard: number;
  breastShield: number;
  slideSmoothness: number;
  antiTunnelPasses: number;
  restClearance: number;
}

export const DEFAULT_BODY_COLLISION_PARAMS: BodyCollisionParams = {
  globalStrength: 1.0,
  bodyPadding: 1.0,
  skirtEnable: 1.0,
  hairEnable: 1.0,
  tailEnable: 1.0,
  armHandPush: 1.0,
  torsoGuard: 1.1,
  legGuard: 1.05,
  breastShield: 1.15,
  slideSmoothness: 0.75,
  antiTunnelPasses: 2,
  restClearance: 0.94,
};

export interface BodyColliderWorld {
  enabled: boolean;
  prims: BodyPrimitive[];
  hScale: number;
  chestPos: THREE.Vector3;
  chestQuat: THREE.Quaternion;
  hipPos: THREE.Vector3;
  hipQuat: THREE.Quaternion;
  headPos: THREE.Vector3;
  headQuat: THREE.Quaternion;
  pmxPrimRadiusScales: Float32Array;
  pmxPrimGroupMasks: Uint16Array;
}

export function createWholeBodyBoneRefs(): WholeBodyBoneRefs {
  return {
    head: null,
    neck: null,
    chest: null,
    waist: null,
    hip: null,
    shoulderL: null,
    shoulderR: null,
    armL: null,
    armR: null,
    elbowL: null,
    elbowR: null,
    wristL: null,
    wristR: null,
    thighL: null,
    thighR: null,
    kneeL: null,
    kneeR: null,
    ankleL: null,
    ankleR: null,
    breastL: null,
    breastR: null,
  };
}

export function createBodyColliderWorld(): BodyColliderWorld {
  const primDefs: Array<[BodyPrimId, number, boolean]> = [
    [BodyPrimId.HEAD, BODY_COL_LAYER.HEAD_NECK, true],
    [BodyPrimId.FACE, BODY_COL_LAYER.HEAD_NECK, true],
    [BodyPrimId.NECK, BODY_COL_LAYER.HEAD_NECK, false],
    [BodyPrimId.TORSO_UPPER, BODY_COL_LAYER.TORSO, false],
    [BodyPrimId.TORSO_LOWER, BODY_COL_LAYER.TORSO, false],
    [BodyPrimId.PELVIS, BODY_COL_LAYER.PELVIS, false],
    [BodyPrimId.GLUTE_L, BODY_COL_LAYER.PELVIS, true],
    [BodyPrimId.GLUTE_R, BODY_COL_LAYER.PELVIS, true],
    [BodyPrimId.BREAST_L, BODY_COL_LAYER.BREAST, true],
    [BodyPrimId.BREAST_R, BODY_COL_LAYER.BREAST, true],
    [BodyPrimId.ARM_L_UPPER, BODY_COL_LAYER.ARM, false],
    [BodyPrimId.ARM_R_UPPER, BODY_COL_LAYER.ARM, false],
    [BodyPrimId.ARM_L_LOWER, BODY_COL_LAYER.ARM, false],
    [BodyPrimId.ARM_R_LOWER, BODY_COL_LAYER.ARM, false],
    [BodyPrimId.HAND_L, BODY_COL_LAYER.HAND, true],
    [BodyPrimId.HAND_R, BODY_COL_LAYER.HAND, true],
    [BodyPrimId.THIGH_L, BODY_COL_LAYER.THIGH, false],
    [BodyPrimId.THIGH_R, BODY_COL_LAYER.THIGH, false],
    [BodyPrimId.CALF_L, BODY_COL_LAYER.CALF, false],
    [BodyPrimId.CALF_R, BODY_COL_LAYER.CALF, false],
  ];

  const prims: BodyPrimitive[] = primDefs.map(([id, layer, isSphere]) => ({
    id,
    layer,
    isSphere,
    a: new THREE.Vector3(),
    b: new THREE.Vector3(),
    mid: new THREE.Vector3(),
    halfSeg: 0,
    maxRadius: 0.05,
    radiusA: 0.05,
    radiusB: 0.05,
    active: false,
  }));

  const pmxPrimRadiusScales = new Float32Array(BODY_PRIM_COUNT);
  pmxPrimRadiusScales.fill(1.0);
  const pmxPrimGroupMasks = new Uint16Array(BODY_PRIM_COUNT);

  return {
    enabled: false,
    prims,
    hScale: 1.0,
    chestPos: new THREE.Vector3(),
    chestQuat: new THREE.Quaternion(),
    hipPos: new THREE.Vector3(),
    hipQuat: new THREE.Quaternion(),
    headPos: new THREE.Vector3(),
    headQuat: new THREE.Quaternion(),
    pmxPrimRadiusScales,
    pmxPrimGroupMasks,
  };
}

// Zero-GC scratch objects shared across single-threaded animation loop
const _tmpQuat = new THREE.Quaternion();
const _tmpVec = new THREE.Vector3();
const _tmpPos = new THREE.Vector3();
const _tmpPos2 = new THREE.Vector3();
const _seg = new THREE.Vector3();
const _delta = new THREE.Vector3();
const _closest = new THREE.Vector3();
const _sample = new THREE.Vector3();
const _norm = new THREE.Vector3();
const _dir = new THREE.Vector3();

function setPrimSphere(p: BodyPrimitive, x: number, y: number, z: number, r: number) {
  p.a.set(x, y, z);
  p.b.set(x, y, z);
  p.radiusA = r;
  p.radiusB = r;
  p.active = true;
}

function setPrimCapsule(
  p: BodyPrimitive,
  ax: number,
  ay: number,
  az: number,
  bx: number,
  by: number,
  bz: number,
  rA: number,
  rB: number
) {
  p.a.set(ax, ay, az);
  p.b.set(bx, by, bz);
  p.radiusA = rA;
  p.radiusB = rB;
  p.active = true;
}

function setLocalSphere(
  p: BodyPrimitive,
  localX: number,
  localY: number,
  localZ: number,
  refPos: THREE.Vector3,
  refQuat: THREE.Quaternion,
  r: number
) {
  p.a.set(localX, localY, localZ).applyQuaternion(refQuat).add(refPos);
  p.b.copy(p.a);
  p.radiusA = r;
  p.radiusB = r;
  p.active = true;
}

function updateLimbCapsule(
  p: BodyPrimitive,
  startBone: THREE.Bone | null,
  endBone: THREE.Bone | null,
  fallbackStartLocalX: number,
  fallbackStartLocalY: number,
  fallbackStartLocalZ: number,
  fallbackDirY: number,
  fallbackLen: number,
  refPos: THREE.Vector3,
  refQuat: THREE.Quaternion,
  rA: number,
  rB: number
) {
  if (startBone) {
    startBone.getWorldPosition(p.a);
    if (endBone) {
      endBone.getWorldPosition(p.b);
    } else {
      startBone.getWorldQuaternion(_tmpQuat);
      _tmpVec.set(0, fallbackDirY * fallbackLen, 0).applyQuaternion(_tmpQuat);
      p.b.copy(p.a).add(_tmpVec);
    }
    p.radiusA = rA;
    p.radiusB = rB;
    p.active = true;
  } else {
    p.a.set(fallbackStartLocalX, fallbackStartLocalY, fallbackStartLocalZ).applyQuaternion(refQuat).add(refPos);
    p.b.set(fallbackStartLocalX, fallbackStartLocalY + fallbackDirY * fallbackLen, fallbackStartLocalZ)
      .applyQuaternion(refQuat)
      .add(refPos);
    p.radiusA = rA;
    p.radiusB = rB;
    p.active = false;
  }
}

/**
 * Updates all 20 body primitives once per frame from live animated bone matrices.
 */
export function updateBodyColliderWorld(
  world: BodyColliderWorld,
  refs: WholeBodyBoneRefs,
  headPos: THREE.Vector3,
  headQuat: THREE.Quaternion,
  chestPos: THREE.Vector3,
  chestQuat: THREE.Quaternion,
  hipPos: THREE.Vector3,
  hipQuat: THREE.Quaternion,
  chestHalfX: number,
  hipHalfX: number,
  hScale: number,
  boobSize = 1.0,
  assSize = 1.0,
  thighSize = 1.0
): void {
  world.enabled = true;
  world.hScale = hScale;
  world.headPos.copy(headPos);
  world.headQuat.copy(headQuat);
  world.chestPos.copy(chestPos);
  world.chestQuat.copy(chestQuat);
  world.hipPos.copy(hipPos);
  world.hipQuat.copy(hipQuat);

  const P = world.prims;

  // 1. Head, face & neck
  setLocalSphere(P[BodyPrimId.HEAD], 0, 0.082 * hScale, 0.004 * hScale, headPos, headQuat, 0.104 * hScale);
  setLocalSphere(P[BodyPrimId.FACE], 0, 0.022 * hScale, 0.052 * hScale, headPos, headQuat, 0.086 * hScale);
  if (refs.neck) {
    refs.neck.getWorldPosition(P[BodyPrimId.NECK].a);
    P[BodyPrimId.NECK].b.copy(headPos);
    P[BodyPrimId.NECK].radiusA = 0.050 * hScale;
    P[BodyPrimId.NECK].radiusB = 0.046 * hScale;
    P[BodyPrimId.NECK].active = true;
  } else {
    P[BodyPrimId.NECK].a.set(0, -0.055 * hScale, 0).applyQuaternion(headQuat).add(headPos);
    P[BodyPrimId.NECK].b.set(0, 0.03 * hScale, 0).applyQuaternion(headQuat).add(headPos);
    P[BodyPrimId.NECK].radiusA = 0.048 * hScale;
    P[BodyPrimId.NECK].radiusB = 0.046 * hScale;
    P[BodyPrimId.NECK].active = true;
  }

  // 2. Torso upper (ribcage across shoulders) & torso lower (waist/abdomen)
  const ribHalf = Math.max(0.082 * hScale, chestHalfX * 1.38);
  const torsoR = Math.max(0.090 * hScale, chestHalfX * 1.30);
  P[BodyPrimId.TORSO_UPPER].a.set(ribHalf, 0.048 * hScale, 0.006 * hScale).applyQuaternion(chestQuat).add(chestPos);
  P[BodyPrimId.TORSO_UPPER].b.set(-ribHalf, 0.048 * hScale, 0.006 * hScale).applyQuaternion(chestQuat).add(chestPos);
  P[BodyPrimId.TORSO_UPPER].radiusA = torsoR;
  P[BodyPrimId.TORSO_UPPER].radiusB = torsoR;
  P[BodyPrimId.TORSO_UPPER].active = true;

  if (refs.waist) {
    refs.waist.getWorldPosition(_tmpPos);
    P[BodyPrimId.TORSO_LOWER].a.copy(hipPos);
    P[BodyPrimId.TORSO_LOWER].b.copy(_tmpPos);
  } else {
    P[BodyPrimId.TORSO_LOWER].a.copy(hipPos);
    P[BodyPrimId.TORSO_LOWER].b.copy(chestPos);
  }
  const waistR = Math.max(0.086 * hScale, Math.min(chestHalfX, hipHalfX) * 1.36);
  P[BodyPrimId.TORSO_LOWER].radiusA = waistR * 1.06;
  P[BodyPrimId.TORSO_LOWER].radiusB = waistR * 0.94;
  P[BodyPrimId.TORSO_LOWER].active = true;

  // 3. Pelvis & glute spheres (scaled with live uAssSize morph so skin never pokes out of skirts)
  const assMorph = THREE.MathUtils.clamp(assSize, 0.6, 2.2);
  const thighMorph = THREE.MathUtils.clamp(thighSize, 0.6, 2.2);
  const boobMorph = THREE.MathUtils.clamp(boobSize, 0.6, 2.2);

  P[BodyPrimId.PELVIS].a.set(0, -0.095 * hScale, -0.008 * hScale).applyQuaternion(hipQuat).add(hipPos);
  P[BodyPrimId.PELVIS].b.set(0, 0.085 * hScale, 0.005 * hScale).applyQuaternion(hipQuat).add(hipPos);
  const pelvisR = Math.max(0.102 * hScale, hipHalfX * 1.58) * (1.0 + (assMorph - 1.0) * 0.25);
  P[BodyPrimId.PELVIS].radiusA = pelvisR;
  P[BodyPrimId.PELVIS].radiusB = pelvisR * 0.94;
  P[BodyPrimId.PELVIS].active = true;

  // Lowered & pushed slightly back to cover full butt cheek volume inside tight/pleated skirts
  const gluteR = Math.max(0.090 * hScale, hipHalfX * 1.40) * (1.0 + (assMorph - 1.0) * 0.42);
  const gluteZ = (-0.062 - Math.max(0, assMorph - 1.0) * 0.025) * hScale;
  setLocalSphere(P[BodyPrimId.GLUTE_L], hipHalfX * 1.02, -0.058 * hScale, gluteZ, hipPos, hipQuat, gluteR);
  setLocalSphere(P[BodyPrimId.GLUTE_R], -hipHalfX * 1.02, -0.058 * hScale, gluteZ, hipPos, hipQuat, gluteR);

  // 4. Breast L/R spheres (placed around real breast bones if present, scaled with live uBoobSize)
  const breastR = Math.max(0.066 * hScale, chestHalfX * 0.98) * (1.0 + (boobMorph - 1.0) * 0.40);
  if (refs.breastL) {
    refs.breastL.getWorldPosition(_tmpPos);
    _tmpVec.set(0, -0.006 * hScale, 0.052 * hScale).applyQuaternion(chestQuat);
    setPrimSphere(P[BodyPrimId.BREAST_L], _tmpPos.x + _tmpVec.x, _tmpPos.y + _tmpVec.y, _tmpPos.z + _tmpVec.z, breastR);
  } else {
    setLocalSphere(P[BodyPrimId.BREAST_L], chestHalfX, 0.025 * hScale, 0.085 * hScale, chestPos, chestQuat, breastR);
  }
  if (refs.breastR) {
    refs.breastR.getWorldPosition(_tmpPos2);
    _tmpVec.set(0, -0.006 * hScale, 0.052 * hScale).applyQuaternion(chestQuat);
    setPrimSphere(
      P[BodyPrimId.BREAST_R],
      _tmpPos2.x + _tmpVec.x,
      _tmpPos2.y + _tmpVec.y,
      _tmpPos2.z + _tmpVec.z,
      breastR
    );
  } else {
    setLocalSphere(P[BodyPrimId.BREAST_R], -chestHalfX, 0.025 * hScale, 0.085 * hScale, chestPos, chestQuat, breastR);
  }

  // 5. Arms (upper & forearm) + hands
  const armRUpper = 0.044 * hScale;
  const armRElbow = 0.038 * hScale;
  const armRWrist = 0.030 * hScale;
  const handR = 0.048 * hScale;
  const upperArmLen = 0.24 * hScale;
  const foreArmLen = 0.22 * hScale;

  updateLimbCapsule(
    P[BodyPrimId.ARM_L_UPPER],
    refs.armL,
    refs.elbowL,
    ribHalf * 1.15,
    0.04 * hScale,
    0,
    -1,
    upperArmLen,
    chestPos,
    chestQuat,
    armRUpper,
    armRElbow
  );
  updateLimbCapsule(
    P[BodyPrimId.ARM_R_UPPER],
    refs.armR,
    refs.elbowR,
    -ribHalf * 1.15,
    0.04 * hScale,
    0,
    -1,
    upperArmLen,
    chestPos,
    chestQuat,
    armRUpper,
    armRElbow
  );
  updateLimbCapsule(
    P[BodyPrimId.ARM_L_LOWER],
    refs.elbowL,
    refs.wristL,
    ribHalf * 1.35,
    -0.18 * hScale,
    0.02 * hScale,
    -1,
    foreArmLen,
    chestPos,
    chestQuat,
    armRElbow,
    armRWrist
  );
  updateLimbCapsule(
    P[BodyPrimId.ARM_R_LOWER],
    refs.elbowR,
    refs.wristR,
    -ribHalf * 1.35,
    -0.18 * hScale,
    0.02 * hScale,
    -1,
    foreArmLen,
    chestPos,
    chestQuat,
    armRElbow,
    armRWrist
  );

  // Hand palm spheres offset slightly down along forearm direction past wrist
  if (refs.wristL) {
    refs.wristL.getWorldPosition(_tmpPos);
    if (refs.elbowL) {
      refs.elbowL.getWorldPosition(_tmpPos2);
      _dir.subVectors(_tmpPos, _tmpPos2);
      if (_dir.lengthSq() > 1e-6) {
        _dir.normalize();
        _tmpPos.addScaledVector(_dir, 0.055 * hScale);
      }
    }
    setPrimSphere(P[BodyPrimId.HAND_L], _tmpPos.x, _tmpPos.y, _tmpPos.z, handR);
  } else {
    P[BodyPrimId.HAND_L].active = false;
  }

  if (refs.wristR) {
    refs.wristR.getWorldPosition(_tmpPos);
    if (refs.elbowR) {
      refs.elbowR.getWorldPosition(_tmpPos2);
      _dir.subVectors(_tmpPos, _tmpPos2);
      if (_dir.lengthSq() > 1e-6) {
        _dir.normalize();
        _tmpPos.addScaledVector(_dir, 0.055 * hScale);
      }
    }
    setPrimSphere(P[BodyPrimId.HAND_R], _tmpPos.x, _tmpPos.y, _tmpPos.z, handR);
  } else {
    P[BodyPrimId.HAND_R].active = false;
  }

  // 6. Thighs & calves (scaled with live uThighSize morph so thighs never poke through skirts)
  const thighLen = 0.38 * hScale;
  const calfLen = 0.38 * hScale;
  const thighScale = 1.0 + (thighMorph - 1.0) * 0.42;
  const thighTopR = Math.max(0.080 * hScale, hipHalfX * 1.22) * thighScale;
  const thighBotR = Math.max(0.056 * hScale, hipHalfX * 0.84) * thighScale;
  const calfTopR = Math.max(0.052 * hScale, hipHalfX * 0.78);
  const calfBotR = Math.max(0.038 * hScale, hipHalfX * 0.56);

  updateLimbCapsule(
    P[BodyPrimId.THIGH_L],
    refs.thighL,
    refs.kneeL,
    hipHalfX * 1.2,
    -0.06 * hScale,
    0,
    -1,
    thighLen,
    hipPos,
    hipQuat,
    thighTopR,
    thighBotR
  );
  updateLimbCapsule(
    P[BodyPrimId.THIGH_R],
    refs.thighR,
    refs.kneeR,
    -hipHalfX * 1.2,
    -0.06 * hScale,
    0,
    -1,
    thighLen,
    hipPos,
    hipQuat,
    thighTopR,
    thighBotR
  );
  updateLimbCapsule(
    P[BodyPrimId.CALF_L],
    refs.kneeL,
    refs.ankleL,
    hipHalfX * 1.2,
    -0.44 * hScale,
    0,
    -1,
    calfLen,
    hipPos,
    hipQuat,
    calfTopR,
    calfBotR
  );
  updateLimbCapsule(
    P[BodyPrimId.CALF_R],
    refs.kneeR,
    refs.ankleR,
    -hipHalfX * 1.2,
    -0.44 * hScale,
    0,
    -1,
    calfLen,
    hipPos,
    hipQuat,
    calfTopR,
    calfBotR
  );

  // Precompute per-primitive bounding spheres once per frame (applying PMX author radius calibration)
  for (let i = 0; i < BODY_PRIM_COUNT; i++) {
    const p = P[i];
    if (!p.active) continue;
    const pmxScale = world.pmxPrimRadiusScales[i];
    if (pmxScale !== 1.0) {
      p.radiusA *= pmxScale;
      p.radiusB *= pmxScale;
    }
    p.maxRadius = p.radiusA > p.radiusB ? p.radiusA : p.radiusB;
    if (p.isSphere) {
      p.mid.copy(p.a);
      p.halfSeg = 0;
    } else {
      p.mid.addVectors(p.a, p.b).multiplyScalar(0.5);
      p.halfSeg = p.a.distanceTo(p.b) * 0.5;
    }
  }
}

/**
 * Returns default collision layer bitmask for a given spring bone kind.
 */
export function getCollisionMaskForNode(kind: string, isCapeCloth = false, isSleeve = false): number {
  if (isSleeve) {
    return BODY_COL_LAYER.TORSO | BODY_COL_LAYER.BREAST | BODY_COL_LAYER.PELVIS;
  }
  switch (kind) {
    case 'skirt':
      return isCapeCloth
        ? BODY_COL_LAYER.TORSO | BODY_COL_LAYER.PELVIS | BODY_COL_LAYER.THIGH
        : BODY_COL_LAYER.TORSO |
            BODY_COL_LAYER.PELVIS |
            BODY_COL_LAYER.ARM |
            BODY_COL_LAYER.HAND |
            BODY_COL_LAYER.THIGH |
            BODY_COL_LAYER.CALF;
    case 'hair':
      return (
        BODY_COL_LAYER.HEAD_NECK |
        BODY_COL_LAYER.TORSO |
        BODY_COL_LAYER.BREAST |
        BODY_COL_LAYER.ARM |
        BODY_COL_LAYER.HAND |
        BODY_COL_LAYER.PELVIS
      );
    case 'tail':
      return (
        BODY_COL_LAYER.TORSO |
        BODY_COL_LAYER.PELVIS |
        BODY_COL_LAYER.ARM |
        BODY_COL_LAYER.HAND |
        BODY_COL_LAYER.THIGH |
        BODY_COL_LAYER.CALF
      );
    case 'chest':
      return BODY_COL_LAYER.TORSO | BODY_COL_LAYER.ARM | BODY_COL_LAYER.HAND | BODY_COL_LAYER.BREAST;
    case 'hip':
      return BODY_COL_LAYER.PELVIS | BODY_COL_LAYER.THIGH | BODY_COL_LAYER.ARM | BODY_COL_LAYER.HAND;
    default:
      return 0;
  }
}

export interface NodeBodyCalibState {
  collisionMask: number;
  skipPrimMask: number;
  primScales: Float32Array;
  activePrims: number[];
  isCapeCloth: boolean;
}

function pointToPrimDist(pt: THREE.Vector3, p: BodyPrimitive): { dist: number; t: number; radius: number } {
  if (p.isSphere) {
    return { dist: pt.distanceTo(p.a), t: 0, radius: p.radiusA };
  }
  _seg.subVectors(p.b, p.a);
  const segLenSq = _seg.lengthSq();
  const t = segLenSq > 1e-8 ? THREE.MathUtils.clamp(_delta.subVectors(pt, p.a).dot(_seg) / segLenSq, 0, 1) : 0;
  _closest.copy(p.a).addScaledVector(_seg, t);
  const radius = p.radiusA + (p.radiusB - p.radiusA) * t;
  return { dist: pt.distanceTo(_closest), t, radius };
}

/**
 * Calibrates each node once against the rest-pose body collider map so tight clothing,
 * bangs, or resting limbs never inflate or pop on frame 1 while still blocking dynamic motion.
 */
export function buildNodeBodyCalib(
  kind: string,
  side: number,
  boneName: string,
  headWorld: THREE.Vector3,
  tailWorld: THREE.Vector3,
  world: BodyColliderWorld,
  isCapeCloth = false,
  isFrontFringe = false,
  pmxCollisionMask?: number
): NodeBodyCalibState {
  const isSleeve = /(袖|sleeve)/i.test(boneName);
  const collisionMask = getCollisionMaskForNode(kind, isCapeCloth, isSleeve);
  let skipPrimMask = 0;

  // Prevent self-collision against own anatomical sphere
  if (kind === 'chest') {
    if (side < 0) skipPrimMask |= 1 << BodyPrimId.BREAST_L;
    else if (side > 0) skipPrimMask |= 1 << BodyPrimId.BREAST_R;
    else skipPrimMask |= (1 << BodyPrimId.BREAST_L) | (1 << BodyPrimId.BREAST_R);
  }
  if (kind === 'hip') {
    if (side < 0) skipPrimMask |= 1 << BodyPrimId.GLUTE_L;
    else if (side > 0) skipPrimMask |= 1 << BodyPrimId.GLUTE_R;
    else skipPrimMask |= (1 << BodyPrimId.GLUTE_L) | (1 << BodyPrimId.GLUTE_R);
  }

  const primScales = new Float32Array(BODY_PRIM_COUNT);
  primScales.fill(1.0);
  const activePrims: number[] = [];

  if (collisionMask === 0 || !world.enabled) {
    return { collisionMask, skipPrimMask, primScales, activePrims, isCapeCloth };
  }

  for (let i = 0; i < BODY_PRIM_COUNT; i++) {
    const p = world.prims[i];
    if (!p.active) continue;
    if ((collisionMask & p.layer) === 0) continue;
    if ((skipPrimMask & (1 << i)) !== 0) continue;

    // Front fringe bangs should not aggressively bounce away from the face sphere they sit over
    if (kind === 'hair' && isFrontFringe && i === BodyPrimId.FACE) {
      let minR = 1.0;
      for (let s = 0; s < 2; s++) {
        _sample.copy(headWorld).lerp(tailWorld, s === 0 ? 0.55 : 1.0);
        const res = pointToPrimDist(_sample, p);
        if (res.dist < res.radius) {
          minR = Math.min(minR, res.dist / Math.max(1e-4, res.radius));
        }
      }
      if (minR < 0.72) {
        skipPrimMask |= 1 << i;
        continue;
      }
      primScales[i] = Math.max(0.55, minR * 0.94);
      continue;
    }

    let minScale = 1.0;
    for (let s = 0; s < 2; s++) {
      const frac = s === 0 ? 0.58 : 1.0;
      _sample.copy(headWorld).lerp(tailWorld, frac);
      const res = pointToPrimDist(_sample, p);
      if (res.dist < res.radius) {
        // Keep skirt collision against pelvis/glutes/thighs strong (>= 0.90) so legs & butt never poke through!
        const isSkirtBody =
          kind === 'skirt' &&
          !isCapeCloth &&
          (p.layer === BODY_COL_LAYER.PELVIS || p.layer === BODY_COL_LAYER.THIGH || p.layer === BODY_COL_LAYER.CALF);
        const floor = isSkirtBody
          ? 0.92
          : isCapeCloth
            ? 0.62
            : kind === 'chest'
              ? 0.52
              : kind === 'hip'
                ? 0.50
                : kind === 'hair'
                  ? 0.62
                  : kind === 'tail'
                    ? 0.58
                    : 0.74;
        const marginMul = isSkirtBody ? 1.02 : isCapeCloth ? 0.94 : 0.96;
        minScale = Math.min(minScale, Math.max(floor, (res.dist * marginMul) / Math.max(1e-4, res.radius)));
      }
    }
    primScales[i] = minScale;
  }

  // Give glute bones soft compression clearance against pelvis & thighs so cheeks bounce freely before hitting bone
  if (kind === 'hip') {
    primScales[BodyPrimId.PELVIS] = Math.min(primScales[BodyPrimId.PELVIS], 0.78);
    primScales[BodyPrimId.THIGH_L] = Math.min(primScales[BodyPrimId.THIGH_L], 0.82);
    primScales[BodyPrimId.THIGH_R] = Math.min(primScales[BodyPrimId.THIGH_R], 0.82);
  }

  const fallbackPrims: number[] = [];
  for (let i = 0; i < BODY_PRIM_COUNT; i++) {
    const p = world.prims[i];
    if (!p.active) continue;
    if ((collisionMask & p.layer) === 0) continue;
    if ((skipPrimMask & (1 << i)) !== 0) continue;
    fallbackPrims.push(i);
    if (pmxCollisionMask !== undefined) {
      const pGroupMask = world.pmxPrimGroupMasks[i];
      if (pGroupMask !== 0 && (pmxCollisionMask & pGroupMask) === 0) {
        continue;
      }
    }
    activePrims.push(i);
  }
  // Safety net: if a quirky PMX export mask disables all body colliders, retain the standard layer set
  if (activePrims.length === 0 && fallbackPrims.length > 0) {
    for (let i = 0; i < fallbackPrims.length; i++) {
      activePrims.push(fallbackPrims[i]);
    }
  }

  return { collisionMask, skipPrimMask, primScales, activePrims, isCapeCloth };
}

function getLayerStrength(layer: number, params: BodyCollisionParams): number {
  switch (layer) {
    case BODY_COL_LAYER.ARM:
    case BODY_COL_LAYER.HAND:
      return params.armHandPush;
    case BODY_COL_LAYER.TORSO:
    case BODY_COL_LAYER.HEAD_NECK:
      return params.torsoGuard;
    case BODY_COL_LAYER.THIGH:
    case BODY_COL_LAYER.CALF:
    case BODY_COL_LAYER.PELVIS:
      return params.legGuard;
    case BODY_COL_LAYER.BREAST:
      return params.breastShield;
    default:
      return 1.0;
  }
}

/**
 * Enforces whole-body collision on a spring bone tail in world space with:
 * - Zero GC allocations
 * - Rest-pose auto-calibration (no frame-1 explosions)
 * - Soft progressive normal velocity deflection + smooth tangential gliding
 * - Exact bone-length preservation
 */
export function enforceWholeBodyCollision(
  tailPt: THREE.Vector3,
  bonePos: THREE.Vector3,
  boneLen: number,
  kind: string,
  calib: NodeBodyCalibState | undefined,
  world: BodyColliderWorld,
  params: BodyCollisionParams,
  fallbackDir: THREE.Vector3,
  vel: THREE.Vector3 | null,
  legacyMargin = 1.0
): void {
  if (!world.enabled || !calib || calib.collisionMask === 0) return;

  const globalG = Math.max(0, Math.min(1.6, params.globalStrength)) * Math.max(0, Math.min(1.6, legacyMargin));
  if (globalG <= 0.01) return;

  let kindG = 1.0;
  if (kind === 'skirt') kindG = params.skirtEnable;
  else if (kind === 'hair') kindG = params.hairEnable;
  else if (kind === 'tail') kindG = params.tailEnable;
  else if (kind === 'chest' || kind === 'hip') kindG = params.breastShield;
  if (kindG <= 0.01) return;

  const pad = Math.max(0.5, Math.min(1.5, params.bodyPadding));
  const restClr = Math.max(0.6, Math.min(1.2, params.restClearance));
  const passes = Math.max(1, Math.min(3, Math.round(params.antiTunnelPasses)));
  const slide = Math.max(0.1, Math.min(1.0, params.slideSmoothness));
  // Higher slideSmoothness → gentler tangential drag so cloth glides smoothly
  const velDrag = 0.90 + slide * 0.09;
  const effScale = THREE.MathUtils.clamp((0.68 + 0.32 * Math.min(1.5, globalG * kindG)) * pad, 0.4, 1.85);
  const isSkirtKind = kind === 'skirt' && !calib.isCapeCloth;
  const isCape = calib.isCapeCloth;

  const activePrims = calib.activePrims;
  const activeCount = activePrims.length;
  if (activeCount === 0) return;

  for (let pass = 0; pass < passes; pass++) {
    let hadHit = false;
    for (let ai = 0; ai < activeCount; ai++) {
      const i = activePrims[ai];
      const p = world.prims[i];
      if (!p.active) continue;

      const layerG = getLayerStrength(p.layer, params);
      if (layerG <= 0.01) continue;

      const isSkirtCore =
        isSkirtKind &&
        (p.layer === BODY_COL_LAYER.PELVIS || p.layer === BODY_COL_LAYER.THIGH || p.layer === BODY_COL_LAYER.CALF);
      // Do NOT double-shrink skirt leg/glute capsules with restClearance!
      const rawCalib = isSkirtCore ? Math.max(calib.primScales[i], restClr) : calib.primScales[i] * restClr;
      const radScale =
        effScale * rawCalib * THREE.MathUtils.clamp(0.65 + 0.35 * layerG, 0.45, 1.65) * (isSkirtCore ? 1.04 : 1.0);

      // Fast bounding-sphere early reject before running segment & mid/tip lerp math
      const maxReach = p.halfSeg + p.maxRadius * radScale + boneLen * 1.02;
      _delta.subVectors(bonePos, p.mid);
      if (_delta.lengthSq() > maxReach * maxReach) continue;

      for (let s = 0; s < 2; s++) {
        const frac = s === 0 ? 0.56 : 1.0;
        _sample.copy(bonePos).lerp(tailPt, frac);

        let rEff: number;
        if (p.isSphere) {
          rEff = p.radiusA * radScale;
          _delta.subVectors(_sample, p.a);
        } else {
          _seg.subVectors(p.b, p.a);
          const segLenSq = _seg.lengthSq();
          const t =
            segLenSq > 1e-8 ? THREE.MathUtils.clamp(_delta.subVectors(_sample, p.a).dot(_seg) / segLenSq, 0, 1) : 0;
          _closest.copy(p.a).addScaledVector(_seg, t);
          rEff = (p.radiusA + (p.radiusB - p.radiusA) * t) * radScale;
          _delta.subVectors(_sample, _closest);
        }

        const distSq = _delta.lengthSq();
        if (distSq >= rEff * rEff) continue;

        hadHit = true;
        const dist = distSq > 1e-10 ? Math.sqrt(distSq) : 0;
        if (dist > 1e-5) {
          _norm.copy(_delta).divideScalar(dist);
        } else {
          _norm.copy(fallbackDir);
        }

        // Prevent skirts or tails from being sucked INWARD behind a moving thigh, pelvis, or glute center!
        const isTailBody = kind === 'tail';
        if ((isSkirtCore || isTailBody) && _norm.dot(fallbackDir) < (isTailBody ? -0.15 : -0.10)) {
          _norm.lerp(fallbackDir, isTailBody ? 0.75 : 0.85);
          const nLen = _norm.length();
          if (nLen > 1e-5) _norm.divideScalar(nLen);
          else _norm.copy(fallbackDir);
        }

        const push = (rEff - dist) * (frac < 0.99 ? 1.0 / frac : 1.0);
        const maxPush = isSkirtCore ? boneLen * 1.25 : isTailBody ? boneLen * 0.28 : isCape ? boneLen * 0.45 : boneLen * 0.65;
        tailPt.addScaledVector(_norm, Math.min(push, maxPush));

        // Maintain rigid bone length from pivot
        _dir.subVectors(tailPt, bonePos);
        const dLen = _dir.length();
        if (dLen > 1e-6) {
          tailPt.copy(bonePos).addScaledVector(_dir, boneLen / dLen);
        } else {
          tailPt.copy(bonePos).addScaledVector(fallbackDir, boneLen);
        }

        if (vel) {
          const vIn = vel.dot(_norm);
          if (vIn < 0) {
            vel.addScaledVector(_norm, -vIn * (1.0 + (1.0 - slide) * 0.15));
          }
          vel.multiplyScalar(velDrag);
        }
      }
    }
    if (!hadHit) break;
  }
}

/**
 * Convenience helper: enforces torso-local ribcage wall & subtle cleavage check
 * for ANY bone orientation (fixes models whose breast restDirLocal is not +Z!).
 */
const _torsoInv = new THREE.Quaternion();
const _tailWorldDir = new THREE.Vector3();
const _restWorldDir = new THREE.Vector3();
const _tailTorsoLocal = new THREE.Vector3();
const _restTorsoLocal = new THREE.Vector3();

export function enforceTorsoLocalBreastOrGluteGuard(
  candDirWorld: THREE.Vector3,
  restDirWorld: THREE.Vector3,
  torsoQuat: THREE.Quaternion,
  isBreast: boolean,
  breastShield: number,
  maxConeRad: number
): boolean {
  if (breastShield <= 0.01) return false;

  _torsoInv.copy(torsoQuat).invert();
  _restTorsoLocal.copy(restDirWorld).applyQuaternion(_torsoInv);
  _tailTorsoLocal.copy(candDirWorld).applyQuaternion(_torsoInv);

  let changed = false;
  const shield = Math.min(1.8, breastShield);

  if (isBreast) {
    // Prevent inward ribcage sinking regardless of bone's own local axis convention!
    const inwardAllow = Math.max(0.018, 0.068 * (1.28 - 0.36 * Math.min(1.5, shield)));
    const wallZ = _restTorsoLocal.z - inwardAllow;
    if (_tailTorsoLocal.z < wallZ) {
      const pen = wallZ - _tailTorsoLocal.z;
      _tailTorsoLocal.z = THREE.MathUtils.lerp(_tailTorsoLocal.z, wallZ, Math.min(0.92, 0.62 + 0.22 * shield));
      _tailTorsoLocal.y += pen * 0.12;
      changed = true;
    }

    // Clamp extreme sideways splay relative to torso so armpit/cleavage skin doesn't tear
    const maxLat = Math.sin(Math.min(0.28, maxConeRad * 0.72));
    const dx = _tailTorsoLocal.x - _restTorsoLocal.x;
    if (Math.abs(dx) > maxLat) {
      _tailTorsoLocal.x = _restTorsoLocal.x + Math.sign(dx) * THREE.MathUtils.lerp(Math.abs(dx), maxLat, 0.85);
      changed = true;
    }
  } else {
    // Glute: prevent deep pelvis collapse while giving soft posterior tissue plenty of bounce & rebound squash
    const inwardAllow = Math.max(0.036, 0.125 * (1.28 - 0.30 * Math.min(1.5, shield)));
    const wallZ = _restTorsoLocal.z + inwardAllow;
    if (_tailTorsoLocal.z > wallZ) {
      const pen = _tailTorsoLocal.z - wallZ;
      _tailTorsoLocal.z = THREE.MathUtils.lerp(_tailTorsoLocal.z, wallZ, Math.min(0.72, 0.38 + 0.16 * shield));
      _tailTorsoLocal.y += pen * 0.18;
      changed = true;
    }
  }

  if (changed) {
    if (_tailTorsoLocal.lengthSq() > 1e-8) _tailTorsoLocal.normalize();
    else _tailTorsoLocal.copy(_restTorsoLocal);
    candDirWorld.copy(_tailTorsoLocal).applyQuaternion(torsoQuat);
    if (candDirWorld.lengthSq() > 1e-8) candDirWorld.normalize();
  }
  // Keep references clean
  void _tailWorldDir;
  void _restWorldDir;
  return changed;
}
