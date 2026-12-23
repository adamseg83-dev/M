import * as THREE from 'three';
import { LoadedMMDModel, PMXJointData, PMXRigidBodyData } from '../../types';
import {
  BODY_PRIM_COUNT,
  BodyColliderWorld,
  BodyPrimId,
  WholeBodyBoneRefs,
} from './BhhBodyColliderWorld';

/**
 * Lightweight author-authored physics hint extracted ONCE from .pmx/.pmd RigidBodies & Joints.
 * Guides our Soft Body Physics engine (freq, damping, bend limits, collider sizing & group masks)
 * with zero per-frame allocation and zero Bullet/WASM runtime overhead.
 */
export interface PmxBonePhysicsGuide {
  boneIndex: number;
  hasDynamicRb: boolean;
  isKinematicOnly: boolean;
  freqMul: number;
  dampingMul: number;
  maxBendRad?: number;
  collisionMask: number;
  groupBits: number;
}

const _rbTmpPos = new THREE.Vector3();
const _hipTmpPos = new THREE.Vector3();
const _hipInvQuat = new THREE.Quaternion();
const _chestTmpPos = new THREE.Vector3();
const _headTmpPos = new THREE.Vector3();

function computeJointBendLimitRad(joint: PMXJointData): number | undefined {
  const lx = Math.max(
    Math.abs(joint.angularUpperLimit[0] - joint.angularLowerLimit[0]) * 0.5,
    Math.max(Math.abs(joint.angularLowerLimit[0]), Math.abs(joint.angularUpperLimit[0]))
  );
  const ly = Math.max(
    Math.abs(joint.angularUpperLimit[1] - joint.angularLowerLimit[1]) * 0.5,
    Math.max(Math.abs(joint.angularLowerLimit[1]), Math.abs(joint.angularUpperLimit[1]))
  );
  const lz = Math.max(
    Math.abs(joint.angularUpperLimit[2] - joint.angularLowerLimit[2]) * 0.5,
    Math.max(Math.abs(joint.angularLowerLimit[2]), Math.abs(joint.angularUpperLimit[2]))
  );
  const span = Math.max(lx, lz, ly * 0.85);
  if (!Number.isFinite(span) || span < 0.025) return undefined;
  return THREE.MathUtils.clamp(span, 0.1, 1.25);
}

/**
 * Compiles model.pmxRigidBodies & model.pmxJoints once during attachModel() into per-bone physics guides.
 */
export function buildPmxBonePhysicsMap(model: LoadedMMDModel): Map<number, PmxBonePhysicsGuide> {
  const result = new Map<number, PmxBonePhysicsGuide>();
  const rbs = model.pmxRigidBodies;
  if (!rbs || rbs.length === 0) return result;

  const joints = model.pmxJoints ?? [];
  const incomingJoints = new Map<number, PMXJointData[]>();
  for (let i = 0; i < joints.length; i++) {
    const j = joints[i];
    if (j.rigidBodyB < 0 || j.rigidBodyB >= rbs.length) continue;
    let list = incomingJoints.get(j.rigidBodyB);
    if (!list) {
      list = [];
      incomingJoints.set(j.rigidBodyB, list);
    }
    list.push(j);
  }

  const boneRbs = new Map<number, PMXRigidBodyData[]>();
  for (let i = 0; i < rbs.length; i++) {
    const rb = rbs[i];
    if (rb.boneIndex < 0 || rb.boneIndex >= model.bones.length) continue;
    let list = boneRbs.get(rb.boneIndex);
    if (!list) {
      list = [];
      boneRbs.set(rb.boneIndex, list);
    }
    list.push(rb);
  }

  for (const [boneIndex, list] of boneRbs.entries()) {
    let hasDynamicRb = false;
    let massSum = 0;
    let dampSum = 0;
    let springSum = 0;
    let springCount = 0;
    let dynCount = 0;
    let maxBend = 0;
    let hasBend = false;
    let collisionMask = 0;
    let groupBits = 0;

    for (let i = 0; i < list.length; i++) {
      const rb = list[i];
      groupBits |= 1 << (rb.group & 0x0f);
      if (rb.physicsMode === 1 || rb.physicsMode === 2) {
        hasDynamicRb = true;
        dynCount++;
        massSum += Math.max(0.05, rb.mass);
        dampSum += rb.angularDamping * 0.65 + rb.linearDamping * 0.35;
        collisionMask |= rb.collisionMask;

        const jList = incomingJoints.get(rb.index);
        if (jList) {
          for (let ji = 0; ji < jList.length; ji++) {
            const j = jList[ji];
            const bend = computeJointBendLimitRad(j);
            if (bend !== undefined) {
              maxBend = hasBend ? Math.max(maxBend, bend) : bend;
              hasBend = true;
            }
            const spMag = Math.max(
              Math.abs(j.angularSpring[0]),
              Math.abs(j.angularSpring[1]),
              Math.abs(j.angularSpring[2])
            );
            if (Number.isFinite(spMag) && spMag > 0) {
              springSum += spMag;
              springCount++;
            }
          }
        }
      }
    }

    let freqMul = 1.0;
    let dampingMul = 1.0;
    if (dynCount > 0) {
      const avgMass = massSum / dynCount;
      const avgDamp = dampSum / dynCount;
      const avgSpring = springCount > 0 ? springSum / springCount : 0;

      // Center around typical MMD damping (~0.65) so default models stay silky & lively
      dampingMul = THREE.MathUtils.clamp(1.0 + (avgDamp - 0.65) * 0.6, 0.74, 1.38);

      // Heavier mass slightly lowers frequency; stronger joint angularSpring slightly raises it
      const massShift = THREE.MathUtils.clamp(Math.log2(Math.max(0.25, avgMass)) * 0.08, -0.18, 0.18);
      const springShift = avgSpring > 0 ? THREE.MathUtils.clamp(Math.log10(1 + avgSpring) * 0.11 - 0.12, -0.06, 0.22) : 0;
      freqMul = THREE.MathUtils.clamp(1.0 + springShift - massShift, 0.72, 1.38);
    }

    result.set(boneIndex, {
      boneIndex,
      hasDynamicRb,
      isKinematicOnly: !hasDynamicRb,
      freqMul,
      dampingMul,
      maxBendRad: hasBend ? maxBend : undefined,
      collisionMask: dynCount > 0 ? collisionMask : 0xffff,
      groupBits,
    });
  }

  return result;
}

/**
 * Classifies an otherwise unnamed bone that has an authored dynamic PMX rigid body
 * so custom ribbons, scarves, animal ears, tails, or hair strands animate automatically.
 */
export function inferPmxDynamicBoneKind(
  bone: THREE.Bone,
  headRef: THREE.Bone | null,
  chestRef: THREE.Bone | null,
  hipRef: THREE.Bone | null,
  hScale: number
): 'tail' | 'hair' | 'skirt' | null {
  // Check ancestry first (cheapest & most reliable signal)
  let cur: THREE.Object3D | null = bone.parent;
  let steps = 0;
  while (cur && steps < 10) {
    if (headRef && cur === headRef) return 'hair';
    cur = cur.parent;
    steps++;
  }

  bone.getWorldPosition(_rbTmpPos);
  const headY = headRef ? headRef.getWorldPosition(_headTmpPos).y : 1.42 * hScale;
  const chestY = chestRef ? chestRef.getWorldPosition(_chestTmpPos).y : 1.15 * hScale;
  if (_rbTmpPos.y >= (headY + chestY) * 0.5) {
    return 'hair';
  }

  if (hipRef) {
    hipRef.getWorldPosition(_hipTmpPos);
    hipRef.getWorldQuaternion(_hipInvQuat).invert();
    _rbTmpPos.sub(_hipTmpPos).applyQuaternion(_hipInvQuat);
    // Single narrow midline appendage behind pelvis -> treat as tail
    if (_rbTmpPos.z < -0.055 * hScale && Math.abs(_rbTmpPos.x) < 0.08 * hScale && _rbTmpPos.y > -0.35 * hScale) {
      return 'tail';
    }
    if (_rbTmpPos.y < 0.14 * hScale) {
      return 'skirt';
    }
  } else if (_rbTmpPos.y < chestY) {
    return 'skirt';
  }

  return 'hair';
}

function getRbEffectiveRadius(rb: PMXRigidBodyData): number {
  if (rb.shapeType === 1) {
    // Box: PMX stores half-extents (or full half-sizes depending on export convention; compare min horizontal)
    return Math.max(0.015, Math.min(rb.size[0], rb.size[2]));
  }
  return Math.max(0.015, rb.size[0]);
}

/**
 * Calibrates our 20 lightweight BodyColliderWorld primitive radii & group masks
 * from author's kinematic (physicsMode === 0) PMX rigid bodies ONCE at model load.
 * Runtime cost per frame is a single multiply per primitive (zero GC).
 */
export function calibrateBodyWorldFromPmx(
  world: BodyColliderWorld,
  refs: WholeBodyBoneRefs,
  model: LoadedMMDModel,
  boneIndexMap: Map<THREE.Bone, number>
): void {
  world.pmxPrimRadiusScales.fill(1.0);
  world.pmxPrimGroupMasks.fill(0);

  const rbs = model.pmxRigidBodies;
  if (!rbs || rbs.length === 0) return;

  const primByBoneIdx = new Map<number, BodyPrimId[]>();
  const register = (bone: THREE.Bone | null, primId: BodyPrimId) => {
    if (!bone) return;
    const idx = boneIndexMap.get(bone);
    if (idx === undefined) return;
    let list = primByBoneIdx.get(idx);
    if (!list) {
      list = [];
      primByBoneIdx.set(idx, list);
    }
    list.push(primId);
  };

  register(refs.head, BodyPrimId.HEAD);
  register(refs.head, BodyPrimId.FACE);
  register(refs.neck, BodyPrimId.NECK);
  register(refs.chest, BodyPrimId.TORSO_UPPER);
  register(refs.waist, BodyPrimId.TORSO_LOWER);
  register(refs.hip, BodyPrimId.PELVIS);
  register(refs.breastL, BodyPrimId.BREAST_L);
  register(refs.breastR, BodyPrimId.BREAST_R);
  register(refs.armL, BodyPrimId.ARM_L_UPPER);
  register(refs.armR, BodyPrimId.ARM_R_UPPER);
  register(refs.elbowL, BodyPrimId.ARM_L_LOWER);
  register(refs.elbowR, BodyPrimId.ARM_R_LOWER);
  register(refs.wristL, BodyPrimId.HAND_L);
  register(refs.wristR, BodyPrimId.HAND_R);
  register(refs.thighL, BodyPrimId.THIGH_L);
  register(refs.thighR, BodyPrimId.THIGH_R);
  register(refs.kneeL, BodyPrimId.CALF_L);
  register(refs.kneeR, BodyPrimId.CALF_R);

  const accumRatio = new Float32Array(BODY_PRIM_COUNT);
  const accumCount = new Uint8Array(BODY_PRIM_COUNT);

  for (let i = 0; i < rbs.length; i++) {
    const rb = rbs[i];
    if (rb.physicsMode !== 0) continue;
    const targets = primByBoneIdx.get(rb.boneIndex);
    if (!targets) continue;

    const rbRadius = getRbEffectiveRadius(rb);
    const groupBit = 1 << (rb.group & 0x0f);

    for (let t = 0; t < targets.length; t++) {
      const pid = targets[t];
      const prim = world.prims[pid];
      if (!prim || !prim.active) continue;
      world.pmxPrimGroupMasks[pid] |= groupBit;

      const baseR = Math.max(0.02, (prim.radiusA + prim.radiusB) * 0.5);
      const ratio = rbRadius / baseR;
      if (Number.isFinite(ratio) && ratio > 0.35 && ratio < 2.2) {
        accumRatio[pid] += ratio;
        accumCount[pid]++;
      }
    }
  }

  for (let i = 0; i < BODY_PRIM_COUNT; i++) {
    if (accumCount[i] > 0) {
      const avgRatio = accumRatio[i] / accumCount[i];
      // Blend softly toward author's rigid-body radius so petite or curvy models match .pmx cleanly
      const scale = THREE.MathUtils.clamp(
        THREE.MathUtils.lerp(1.0, avgRatio, 0.65),
        0.74,
        1.32
      );
      world.pmxPrimRadiusScales[i] = scale;
      const prim = world.prims[i];
      if (prim && prim.active && scale !== 1.0) {
        prim.radiusA *= scale;
        prim.radiusB *= scale;
        prim.maxRadius = prim.radiusA > prim.radiusB ? prim.radiusA : prim.radiusB;
      }
    }
  }
}
