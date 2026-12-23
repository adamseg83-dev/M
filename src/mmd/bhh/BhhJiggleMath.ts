import * as THREE from 'three';
import {
  BodyColliderWorld,
  BodyCollisionParams,
  NodeBodyCalibState,
  enforceTorsoLocalBreastOrGluteGuard,
  enforceWholeBodyCollision,
} from './BhhBodyColliderWorld';

// Zero-GC scratch objects shared inside single-threaded animation loop
const _bonePos = new THREE.Vector3();
const _boneScale = new THREE.Vector3();
const _poseQuat = new THREE.Quaternion();
const _invPoseQuat = new THREE.Quaternion();
const _parentPos = new THREE.Vector3();
const _worldDir = new THREE.Vector3();
const _simDirLocal = new THREE.Vector3();
const _targetTail = new THREE.Vector3();
const _swingQuat = new THREE.Quaternion();
const _swingAxis = new THREE.Vector3();
const _clampedQuat = new THREE.Quaternion();
const _rippleEuler = new THREE.Euler(0, 0, 0, 'YXZ');
const _rippleQuat = new THREE.Quaternion();
const _relVec = new THREE.Vector3();
const _velRel = new THREE.Vector3();
const _axis = new THREE.Vector3();
const _ortho = new THREE.Vector3();
const _identityQuat = new THREE.Quaternion();
const _radialVec = new THREE.Vector3();
const _candTail = new THREE.Vector3();
const _candDir = new THREE.Vector3();
const _samplePt = new THREE.Vector3();
const _colDelta = new THREE.Vector3();
const _colClosest = new THREE.Vector3();
const _colSeg = new THREE.Vector3();
const _colNorm = new THREE.Vector3();
const _outwardWorld = new THREE.Vector3();
const _restDirWorldTmp = new THREE.Vector3();

export type BoneSpringKind = 'chest' | 'hip' | 'hair' | 'skirt' | 'tail' | 'arm' | 'head';

/**
 * Lightweight rest-pose flag for front fringe bangs (avoids face sphere over-push).
 */
export function calibrateHairFringeFlags(
  nodes: BlenderTailNodeState[],
  headRefBone: THREE.Bone | null,
  chestRefBone: THREE.Bone | null,
  rootRef: THREE.Object3D | null,
  hScale: number
): void {
  const chestPos = _bonePos.set(0, 1.1 * hScale, 0);
  const chestQuat = _poseQuat.identity();
  const cRef = chestRefBone || rootRef;
  if (cRef) {
    cRef.getWorldPosition(chestPos);
    cRef.getWorldQuaternion(chestQuat);
  }
  const headPos = _parentPos.set(chestPos.x, chestPos.y + 0.36 * hScale, chestPos.z);
  const headQuat = _invPoseQuat.copy(chestQuat);
  if (headRefBone) {
    headRefBone.getWorldPosition(headPos);
    headRefBone.getWorldQuaternion(headQuat);
  }
  headQuat.invert();

  for (let i = 0; i < nodes.length; i++) {
    const node = nodes[i];
    if (node.kind !== 'hair') continue;
    _worldDir.setFromMatrixPosition(node.bone.matrixWorld).sub(headPos).applyQuaternion(headQuat);
    node.hairIsFrontFringe =
      /(前髪|bangs|fringe|ahoge|アホ毛)/i.test(node.bone.name) ||
      (_worldDir.z > 0.048 * hScale && !/(twin|pony|ツイン|ポニー|後髪|back)/i.test(node.bone.name));
  }
}

export function calibrateSkirtOutwardDirs(
  nodes: BlenderTailNodeState[],
  hipRefBone: THREE.Bone | null,
  rootRef: THREE.Object3D | null,
  hScale: number
): void {
  const hipRef = hipRefBone || rootRef;
  const hipPos = _bonePos.set(0, 0.85 * hScale, 0);
  const hipQuat = _poseQuat.identity();
  if (hipRef) {
    hipRef.getWorldPosition(hipPos);
    hipRef.getWorldQuaternion(hipQuat);
  }
  const invHipQuat = _invPoseQuat.copy(hipQuat).invert();

  for (let i = 0; i < nodes.length; i++) {
    const node = nodes[i];
    if (node.kind !== 'skirt') continue;

    const isSleeve = /(袖|sleeve)/i.test(node.bone.name);
    if (isSleeve || node.isCapeCloth) {
      node.skirtCollideLegs = false;
      node.skirtOutwardHipLocal = null;
      continue;
    }

    _parentPos.setFromMatrixPosition(node.bone.matrixWorld);
    _targetTail.copy(node.restTailLocal).applyMatrix4(node.bone.matrixWorld);

    const isLowerBody = _parentPos.y <= hipPos.y + 0.30 * hScale;
    node.skirtCollideLegs = isLowerBody;
    if (!isLowerBody) {
      node.skirtOutwardHipLocal = null;
      continue;
    }

    _relVec.subVectors(_targetTail, hipPos).applyQuaternion(invHipQuat);
    _relVec.y = 0;
    if (_relVec.lengthSq() < 1e-6) {
      _relVec.subVectors(_parentPos, hipPos).applyQuaternion(invHipQuat);
      _relVec.y = 0;
    }
    if (_relVec.lengthSq() > 1e-6) {
      const outwardHip = _relVec.clone().normalize();
      _worldDir.subVectors(_targetTail, _parentPos).normalize().applyQuaternion(invHipQuat);
      node.skirtOutwardHipLocal = outwardHip;
      node.skirtRestRadialOut = _worldDir.dot(outwardHip);
    } else {
      node.skirtOutwardHipLocal = null;
    }
  }
}

/**
 * Rational soft-saturation rail clamp (prevents harsh clipping without hard-stepping)
 */
export function combatRailClamp(val: number, limit: number): number {
  const lim = Math.max(0.004, limit);
  return (val * lim) / Math.sqrt(lim * lim + val * val);
}

/**
 * ZZZ Smooth Deadzone Velocity Gate:
 * Cleanly removes 30fps VMD micro-jitter & timer variance around idle poses,
 * while passing intentional footsteps, turns, and starts smoothly.
 */
export function shapeVelocityZZZ(
  vx: number,
  vy: number,
  vz: number,
  deadzone: number,
  snapGain: number,
  out: THREE.Vector3
): THREE.Vector3 {
  const speed = Math.sqrt(vx * vx + vy * vy + vz * vz);
  if (speed < 1e-6) {
    return out.set(0, 0, 0);
  }
  const low = Math.max(0.015, deadzone);
  const high = low * 3.2;
  let t = (speed - low) / (high - low);
  t = t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t);

  const boost = 1.0 + Math.min(0.28, Math.max(0, snapGain) * 0.09 * Math.min(1.0, speed / 3.2));
  const scale = t * boost;
  return out.set(vx * scale, vy * scale, vz * scale);
}

/**
 * t3ssel8r Second-Order Dynamics (f, zeta, r) with Energy-Safe Asymmetric Recoil:
 * - Semi-implicit Euler + unconditionally stable eigenvalue-clamped k2
 * - C1-continuous velocity-weighted return snap (zero energy injection at peak turnaround!)
 * - Soft spherical rail cushion with smooth tangential velocity projection (no rail chatter)
 */
export function stepSecondOrder3D(
  y: THREE.Vector3,
  yd: THREE.Vector3,
  x: THREE.Vector3,
  xd: THREE.Vector3,
  freqHz: number,
  zeta: number,
  _responseR: number,
  recoilBoost: number,
  extAccelX: number,
  extAccelY: number,
  extAccelZ: number,
  maxRadius: number,
  h: number
): void {
  const omega = 2.0 * Math.PI * Math.max(0.75, Math.min(7.5, freqHz));
  const safeZeta = Math.max(0.14, Math.min(1.45, zeta));
  const k1 = (2.0 * safeZeta) / omega;
  const k2 = 1.0 / (omega * omega);
  const k2Stable = Math.max(k2, h * h * 0.5 + h * k1 * 0.5, h * k1 * 1.12);

  // Passive C1-continuous rebound asymmetry on restoring spring only (zero negative-k3 energy injection)
  const asymDelta = THREE.MathUtils.clamp((recoilBoost - 1.0) * 0.24, -0.18, 0.28);
  const invK2 = 1.0 / k2Stable;
  const kIn = invK2 * (1.0 + asymDelta);
  const kOut = invK2 * (1.0 - asymDelta * 0.35);

  const errX = x.x - y.x;
  const errY = x.y - y.y;
  const errZ = x.z - y.z;
  const kY = errY > 0 ? kIn : kOut;
  const kZ = errZ < 0 ? kIn : kOut;

  const accelCap = 95;
  const ax = THREE.MathUtils.clamp((errX * invK2 - k1 * yd.x * invK2) + extAccelX, -accelCap, accelCap);
  const ay = THREE.MathUtils.clamp((errY * kY - k1 * yd.y * invK2) + extAccelY, -accelCap, accelCap);
  const az = THREE.MathUtils.clamp((errZ * kZ - k1 * yd.z * invK2) + extAccelZ, -accelCap, accelCap);

  yd.x += h * ax;
  yd.y += h * ay;
  yd.z += h * az;

  // Minimal sub-step safety bleed preserving true heavy-mass hang & overshoot
  const bleedDrag = Math.exp(-0.08 * h);
  yd.multiplyScalar(bleedDrag);

  y.x += h * yd.x;
  y.y += h * yd.y;
  y.z += h * yd.z;

  // Soft spherical rail clamp around target x
  const rx = y.x - x.x;
  const ry = y.y - x.y;
  const rz = y.z - x.z;
  const distSq = rx * rx + ry * ry + rz * rz;
  const lim = Math.max(0.008, maxRadius);
  if (distSq > lim * lim * 0.56) {
    const dist = Math.sqrt(distSq);
    const softDist = combatRailClamp(dist, lim);
    if (dist > 1e-6) {
      const ratio = softDist / dist;
      y.x = x.x + rx * ratio;
      y.y = x.y + ry * ratio;
      y.z = x.z + rz * ratio;

      if (dist > lim * 0.72) {
        const nx = rx / dist;
        const ny = ry / dist;
        const nz = rz / dist;
        const vRad = yd.x * nx + yd.y * ny + yd.z * nz;
        if (vRad > 0) {
          const bleed = Math.min(0.92, ((dist - lim * 0.72) / (lim * 0.45)) * 0.92);
          yd.x -= nx * vRad * bleed;
          yd.y -= ny * vRad * bleed;
          yd.z -= nz * vRad * bleed;
        }
      }
    }
  }
}

/**
 * Anisotropic t3ssel8r Second-Order Dynamics for anatomical soft tissue:
 * Evaluates stiffness ratios in bone-local frame (fx, fy, fz) smoothly without energy injection.
 */
export function stepAnisotropicSecondOrder3D(
  y: THREE.Vector3,
  yd: THREE.Vector3,
  x: THREE.Vector3,
  xd: THREE.Vector3,
  worldToLocalQuat: THREE.Quaternion,
  freqX: number,
  freqY: number,
  freqZ: number,
  zeta: number,
  _responseR: number,
  recoilBoost: number,
  extAccelWorldX: number,
  extAccelWorldY: number,
  extAccelWorldZ: number,
  maxRadius: number,
  h: number
): void {
  _relVec.subVectors(y, x).applyQuaternion(worldToLocalQuat);
  _velRel.subVectors(yd, xd).applyQuaternion(worldToLocalQuat);
  _axis.copy(xd).applyQuaternion(worldToLocalQuat);

  const safeZeta = Math.max(0.14, Math.min(1.45, zeta));
  const asymDelta = THREE.MathUtils.clamp((recoilBoost - 1.0) * 0.24, -0.18, 0.28);
  const accelCap = 95;

  const evalAxis = (err: number, vel: number, baseFreq: number, targetVelLocal: number, axisBias: number): number => {
    const f = Math.max(0.75, Math.min(6.8, baseFreq));
    const omega = 2.0 * Math.PI * f;
    const k1 = (2.0 * safeZeta) / omega;
    const k2 = 1.0 / (omega * omega);
    const k2Stable = Math.max(k2, h * h * 0.5 + h * k1 * 0.5, h * k1 * 1.12);
    const stiffBias = axisBias > 0 ? 1.0 + asymDelta : axisBias < 0 ? 1.0 - asymDelta * 0.35 : 1.0;
    return THREE.MathUtils.clamp(((-err * stiffBias) - k1 * vel - k1 * targetVelLocal) / k2Stable, -accelCap, accelCap);
  };

  const axL = evalAxis(_relVec.x, _velRel.x, freqX, _axis.x, 0);
  const ayL = evalAxis(_relVec.y, _velRel.y, freqY, _axis.y, _relVec.y < 0 ? 1 : -1);
  const azL = evalAxis(_relVec.z, _velRel.z, freqZ, _axis.z, 0);

  _ortho.set(axL, ayL, azL);
  _invPoseQuat.copy(worldToLocalQuat).invert();
  _ortho.applyQuaternion(_invPoseQuat);

  const totAx = THREE.MathUtils.clamp(_ortho.x + extAccelWorldX, -accelCap, accelCap);
  const totAy = THREE.MathUtils.clamp(_ortho.y + extAccelWorldY, -accelCap, accelCap);
  const totAz = THREE.MathUtils.clamp(_ortho.z + extAccelWorldZ, -accelCap, accelCap);

  yd.x += h * totAx;
  yd.y += h * totAy;
  yd.z += h * totAz;

  yd.multiplyScalar(Math.exp(-0.08 * h));

  y.x += h * yd.x;
  y.y += h * yd.y;
  y.z += h * yd.z;

  const rx = y.x - x.x;
  const ry = y.y - x.y;
  const rz = y.z - x.z;
  const distSq = rx * rx + ry * ry + rz * rz;
  const lim = Math.max(0.008, maxRadius);
  if (distSq > lim * lim * 0.56) {
    const dist = Math.sqrt(distSq);
    const softDist = combatRailClamp(dist, lim);
    if (dist > 1e-6) {
      const ratio = softDist / dist;
      y.x = x.x + rx * ratio;
      y.y = x.y + ry * ratio;
      y.z = x.z + rz * ratio;
      if (dist > lim * 0.72) {
        const nx = rx / dist;
        const ny = ry / dist;
        const nz = rz / dist;
        const vRad = yd.x * nx + yd.y * ny + yd.z * nz;
        if (vRad > 0) {
          const bleed = Math.min(0.92, ((dist - lim * 0.72) / (lim * 0.45)) * 0.92);
          yd.x -= nx * vRad * bleed;
          yd.y -= ny * vRad * bleed;
          yd.z -= nz * vRad * bleed;
        }
      }
    }
  }
}

/**
 * Blender Wiggle 2 Tail Resolver:
 * Determines true local rest tail vector for ANY MMD bone orientation.
 */
export function computeAnatomicalLocalTail(
  bone: THREE.Bone,
  kind: BoneSpringKind,
  sideSign: number,
  hScale: number,
  isCapeCloth = false
): { restTailLocal: THREE.Vector3; restDirLocal: THREE.Vector3; boneLen: number } {
  bone.matrixWorld.decompose(_bonePos, _poseQuat, _boneScale);

  let childSumX = 0;
  let childSumY = 0;
  let childSumZ = 0;
  let childCount = 0;
  for (let i = 0; i < bone.children.length; i++) {
    const ch = bone.children[i];
    if ((ch as THREE.Bone).isBone && ch.position.lengthSq() > 1e-5) {
      childSumX += ch.position.x;
      childSumY += ch.position.y;
      childSumZ += ch.position.z;
      childCount++;
    }
  }

  const restTailLocal = new THREE.Vector3();
  if (childCount > 0) {
    restTailLocal.set(childSumX / childCount, childSumY / childCount, childSumZ / childCount);
    // Separate cape/cloak hub or collar-row bones with horizontally-spread or lateral-bridge children can twist 90 deg;
    // keep cape bone tail hanging cleanly downward-back along gravity if child vector points sideways/upward
    if (isCapeCloth) {
      _worldDir.copy(restTailLocal).applyQuaternion(_poseQuat);
      if (_worldDir.lengthSq() > 1e-6) {
        _worldDir.normalize();
        if (_worldDir.y > -0.25 && (childCount > 1 || Math.abs(_worldDir.x) > Math.abs(_worldDir.y) * 1.35 || _worldDir.z > 0.35)) {
          _worldDir.set(0, -0.96, -0.28).normalize();
          _invPoseQuat.copy(_poseQuat).invert();
          restTailLocal.copy(_worldDir).applyQuaternion(_invPoseQuat).multiplyScalar(Math.max(0.08 * hScale, restTailLocal.length()));
        }
      }
    }
  } else {
    if (kind === 'chest') {
      const xBias = sideSign !== 0 ? -sideSign * 0.10 : 0;
      _worldDir.set(xBias, -0.04, 1.0).normalize();
    } else if (kind === 'hip') {
      const xBias = sideSign !== 0 ? -sideSign * 0.12 : 0;
      _worldDir.set(xBias, -0.10, -1.0).normalize();
    } else if (kind === 'head') {
      _worldDir.set(0, 1.0, 0.10).normalize();
    } else if (kind === 'tail') {
      if (bone.parent && (bone.parent as THREE.Bone).isBone) {
        bone.parent.matrixWorld.decompose(_parentPos, _invPoseQuat, _boneScale);
        _worldDir.subVectors(_bonePos, _parentPos);
        if (_worldDir.lengthSq() > 1e-5) {
          _worldDir.normalize();
        } else {
          _worldDir.set(0, -0.05, -1.0).normalize();
        }
      } else {
        _worldDir.set(0, -0.05, -1.0).normalize();
      }
    } else if (bone.parent && (bone.parent as THREE.Bone).isBone) {
      bone.parent.matrixWorld.decompose(_parentPos, _invPoseQuat, _boneScale);
      _worldDir.subVectors(_bonePos, _parentPos);
      if (_worldDir.lengthSq() < 1e-5) {
        _worldDir.set(0, -1, isCapeCloth ? -0.24 : 0).normalize();
      } else {
        _worldDir.normalize();
        // If a leaf cape bone sits horizontally beside its parent (shoulder/collar -> side cape column),
        // point the hanging tail downward instead of sideways so cloth doesn't twist & fold
        if (isCapeCloth && _worldDir.y > -0.35) {
          _worldDir.set(0, -0.96, -0.28).normalize();
        }
      }
    } else {
      _worldDir.set(0, -1, isCapeCloth ? -0.24 : 0).normalize();
    }

    _invPoseQuat.copy(_poseQuat).invert();
    restTailLocal.copy(_worldDir).applyQuaternion(_invPoseQuat);
    const defaultLen =
      kind === 'chest' || kind === 'hip' ? 0.115 * hScale : kind === 'head' ? 0.12 * hScale : 0.095 * hScale;
    restTailLocal.multiplyScalar(defaultLen);
  }

  let boneLen = restTailLocal.length();
  if (!Number.isFinite(boneLen) || boneLen < 0.03 * hScale) {
    boneLen = 0.08 * hScale;
    if (isCapeCloth) {
      _worldDir.set(0, -0.96, -0.28).normalize();
      _invPoseQuat.copy(_poseQuat).invert();
      restTailLocal.copy(_worldDir).applyQuaternion(_invPoseQuat).multiplyScalar(boneLen);
    } else if (Number.isFinite(restTailLocal.lengthSq()) && restTailLocal.lengthSq() > 1e-8) {
      restTailLocal.normalize().multiplyScalar(boneLen);
    } else {
      restTailLocal.set(0, 0, boneLen);
    }
  } else if ((kind === 'chest' || kind === 'hip') && boneLen < 0.075 * hScale) {
    boneLen = 0.095 * hScale;
    restTailLocal.normalize().multiplyScalar(boneLen);
  }

  const restDirLocal = restTailLocal.clone();
  if (restDirLocal.lengthSq() > 1e-8) {
    restDirLocal.normalize();
  } else {
    restDirLocal.set(0, 0, 1);
  }
  return { restTailLocal, restDirLocal, boneLen };
}

export interface BlenderTailNodeState {
  bone: THREE.Bone;
  restPos: THREE.Vector3;
  restTailLocal: THREE.Vector3;
  restDirLocal: THREE.Vector3;
  boneLen: number;
  preJiggleQuat: THREE.Quaternion;
  simTailWorld: THREE.Vector3;
  simTailVel: THREE.Vector3;
  prevPoseTailWorld: THREE.Vector3;
  smoothedPoseVel: THREE.Vector3;
  prevSmoothedPoseVel: THREE.Vector3;
  smoothedPoseAccel: THREE.Vector3;
  lastSwingAngle: number;
  tailInitialized: boolean;
  kind: BoneSpringKind;
  side: number;
  chainDepth: number;
  parentNode: BlenderTailNodeState | null;
  skirtOutwardHipLocal?: THREE.Vector3 | null;
  skirtRestRadialOut?: number;
  skirtCollideLegs?: boolean;
  isCapeCloth?: boolean;
  hairIsFrontFringe?: boolean;
  bodyCalib?: NodeBodyCalibState;
  capeSiblings?: Array<{ node: BlenderTailNodeState; weight: number }>;
  capePoseTailCache?: THREE.Vector3;
  capePivotCache?: THREE.Vector3;
  capePoseQuatCache?: THREE.Quaternion;
  pmxFreqMul?: number;
  pmxDampingMul?: number;
  pmxMaxBendRad?: number;
  pmxCollisionMask?: number;
}

/**
 * Computes clean pose-space target velocity & inertial frame acceleration ONCE per frame BEFORE substeps run!
 * Uses precomputed velAlpha / accAlpha so Math.exp() is evaluated only once per frame instead of twice per bone.
 */
export function sampleNodePoseVelocity(
  node: BlenderTailNodeState,
  deadzoneVel: number,
  inertiaGain: number,
  invDt: number,
  velAlpha: number,
  accAlpha: number
): boolean {
  _targetTail.copy(node.restTailLocal).applyMatrix4(node.bone.matrixWorld);
  if (!Number.isFinite(_targetTail.x) || !Number.isFinite(_targetTail.y) || !Number.isFinite(_targetTail.z)) {
    return false;
  }

  if (!node.tailInitialized) {
    node.simTailWorld.copy(_targetTail);
    node.prevPoseTailWorld.copy(_targetTail);
    node.simTailVel.set(0, 0, 0);
    node.smoothedPoseVel.set(0, 0, 0);
    node.prevSmoothedPoseVel.set(0, 0, 0);
    node.smoothedPoseAccel.set(0, 0, 0);
    node.tailInitialized = true;
    return false;
  }

  const dxT = _targetTail.x - node.prevPoseTailWorld.x;
  const dyT = _targetTail.y - node.prevPoseTailWorld.y;
  const dzT = _targetTail.z - node.prevPoseTailWorld.z;
  const jumpSq = dxT * dxT + dyT * dyT + dzT * dzT;
  node.prevPoseTailWorld.copy(_targetTail);

  if (!Number.isFinite(jumpSq) || jumpSq > 0.30) {
    node.simTailWorld.copy(_targetTail);
    node.simTailVel.set(0, 0, 0);
    node.smoothedPoseVel.set(0, 0, 0);
    node.prevSmoothedPoseVel.set(0, 0, 0);
    node.smoothedPoseAccel.set(0, 0, 0);
    return false;
  }

  shapeVelocityZZZ(dxT * invDt, dyT * invDt, dzT * invDt, deadzoneVel, 0, _radialVec);
  _radialVec.multiplyScalar(Math.min(1.65, inertiaGain));
  node.smoothedPoseVel.lerp(_radialVec, velAlpha);

  shapeVelocityZZZ(
    (node.smoothedPoseVel.x - node.prevSmoothedPoseVel.x) * invDt,
    (node.smoothedPoseVel.y - node.prevSmoothedPoseVel.y) * invDt,
    (node.smoothedPoseVel.z - node.prevSmoothedPoseVel.z) * invDt,
    Math.max(0.06, deadzoneVel * 2.5),
    0,
    _radialVec
  );
  node.smoothedPoseAccel.lerp(_radialVec, accAlpha);
  node.smoothedPoseAccel.clampLength(0, 48.0);
  node.prevSmoothedPoseVel.copy(node.smoothedPoseVel);
  return true;
}



/**
 * Lightweight 360-degree pelvis-outward ring guard so skirt panels never fold inward
 * when the centralized Whole-Body Collision World handles all capsule collisions.
 */
function enforceSkirtOutwardRing(
  tailPt: THREE.Vector3,
  bonePos: THREE.Vector3,
  node: BlenderTailNodeState,
  hipPosWorld: THREE.Vector3,
  hipQuatWorld: THREE.Quaternion,
  colliderMargin: number,
  vel: THREE.Vector3 | null
): void {
  if (node.kind !== 'skirt' || node.isCapeCloth || !node.skirtCollideLegs) return;
  const colStrength = Math.max(0, Math.min(1.6, colliderMargin));
  if (colStrength <= 0.01) return;

  if (node.skirtOutwardHipLocal) {
    _outwardWorld.copy(node.skirtOutwardHipLocal).applyQuaternion(hipQuatWorld);
    _outwardWorld.y = 0;
    const oLenSq = _outwardWorld.lengthSq();
    if (oLenSq > 1e-8) _outwardWorld.divideScalar(Math.sqrt(oLenSq));
    else _outwardWorld.set(0, 0, 1);
  } else {
    _outwardWorld.subVectors(tailPt, hipPosWorld);
    _outwardWorld.y = 0;
    const oLen = _outwardWorld.length();
    if (oLen > 1e-5) _outwardWorld.divideScalar(oLen);
    else _outwardWorld.set(0, 0, 1);
  }

  if (node.skirtOutwardHipLocal && node.skirtRestRadialOut !== undefined) {
    _candDir.subVectors(tailPt, bonePos);
    const dirLen = _candDir.length();
    if (dirLen > 1e-6) {
      _candDir.divideScalar(dirLen);
      const curOut = _candDir.dot(_outwardWorld);
      const allowance = 0.065 * (1.28 - 0.32 * Math.min(1.5, colStrength));
      const minOut = node.skirtRestRadialOut - Math.max(0.015, allowance);
      if (curOut < minOut) {
        _candDir.addScaledVector(_outwardWorld, minOut - curOut).normalize();
        tailPt.copy(bonePos).addScaledVector(_candDir, node.boneLen);
        if (vel) {
          const vInward = vel.dot(_outwardWorld);
          if (vInward < 0) {
            vel.addScaledVector(_outwardWorld, -vInward * 1.02);
          }
        }
      }
    }
  }
}

/**
 * Soft Body Physics World-Tail Pendulum Solver (Single Source of Truth):
 * - Uses pre-sampled clean per-frame velocity (no substep division artifacts)
 * - Strictly separates visual gain from physical tether (zero feedback blowup)
 * - Enforces centralized BodyColliderWorld anti-clipping cleanly without double sweeps
 */
export function stepBlenderTailBone(
  node: BlenderTailNodeState,
  freqHz: number,
  zeta: number,
  recoilBoost: number,
  partGain: number,
  extAccelWorldX: number,
  extAccelWorldY: number,
  extAccelWorldZ: number,
  maxConeRad: number,
  colliderMargin: number,
  h: number,
  chainFollow = 0.06,
  inertiaScale = 1.0,
  boneLengthLock = 0.94,
  bodyWorld?: BodyColliderWorld | null,
  bodyParams?: BodyCollisionParams | null,
  skipBodyCollision = false,
  decay16 = Math.exp(-16.0 * h)
): void {
  if (!node.tailInitialized) return;
  const bone = node.bone;

  // Rebuild animated rest matrix with unit scale so bones stay cleanly rigid like Blender
  if (bone.parent) {
    _boneScale.set(1, 1, 1);
    bone.matrix.compose(node.restPos, node.preJiggleQuat, _boneScale);
    bone.matrixWorld.multiplyMatrices(bone.parent.matrixWorld, bone.matrix);
  }

  bone.matrixWorld.decompose(_bonePos, _poseQuat, _boneScale);
  _targetTail.copy(node.restTailLocal).applyMatrix4(bone.matrixWorld);

  if (partGain <= 0.001) {
    node.simTailWorld.lerp(_targetTail, 1.0 - decay16);
    node.simTailVel.multiplyScalar(decay16);
    bone.quaternion.copy(node.preJiggleQuat);
    bone.position.copy(node.restPos);
    bone.scale.set(1, 1, 1);
    bone.matrix.compose(node.restPos, bone.quaternion, bone.scale);
    if (bone.parent) {
      bone.matrixWorld.multiplyMatrices(bone.parent.matrixWorld, bone.matrix);
    }
    return;
  }

  // Calm parent-to-child velocity transfer (tunable via bpChainFollow; stronger on capes & tails so waves roll smoothly root-to-tip)
  let pFeedX = 0;
  let pFeedY = 0;
  let pFeedZ = 0;
  if (node.parentNode && (node.kind === 'hair' || node.kind === 'skirt' || node.kind === 'tail')) {
    const pf =
      node.kind === 'tail'
        ? Math.max(0.14, Math.min(0.45, chainFollow * 2.5))
        : Math.max(0, Math.min(0.48, chainFollow * (node.isCapeCloth ? 1.6 : 1.0))) *
          (node.isCapeCloth ? 1.35 : node.kind === 'skirt' ? 1.0 : 1.25);
    const pfCap = node.kind === 'tail' ? 1.6 : 1.4;
    if (pf > 1e-4) {
      pFeedX = THREE.MathUtils.clamp(node.parentNode.simTailVel.x * pf, -pfCap, pfCap);
      pFeedY = THREE.MathUtils.clamp(node.parentNode.simTailVel.y * pf, -pfCap, pfCap);
      pFeedZ = THREE.MathUtils.clamp(node.parentNode.simTailVel.z * pf, -pfCap, pfCap);
    }
  }

  // Newtonian non-inertial frame force F = -m * a_pose (tapered along tail chains so sudden steps roll smoothly instead of snapping)
  const baseInert =
    node.kind === 'chest' || node.kind === 'hip'
      ? -3.35 * inertiaScale
      : node.kind === 'tail'
        ? -1.45 / (1.0 + node.chainDepth * 0.25)
        : node.kind === 'hair' || node.kind === 'skirt'
          ? -2.85
          : 0;
  const inertX = node.smoothedPoseAccel.x * baseInert;
  const inertY = node.smoothedPoseAccel.y * baseInert;
  const inertZ = node.smoothedPoseAccel.z * baseInert;

  const clampedMaxCone = Math.max(0.03, Math.min(1.15, maxConeRad));
  const maxLinearTravel = node.boneLen * Math.sin(clampedMaxCone) * 1.18;
  const driveGain = Math.min(1.75, Math.max(0.08, partGain));

  stepSecondOrder3D(
    node.simTailWorld,
    node.simTailVel,
    _targetTail,
    node.smoothedPoseVel,
    freqHz,
    zeta,
    0,
    THREE.MathUtils.clamp(recoilBoost, 0.65, 1.85),
    (extAccelWorldX + inertX) * driveGain + pFeedX,
    (extAccelWorldY + inertY) * driveGain + pFeedY,
    (extAccelWorldZ + inertZ) * driveGain + pFeedZ,
    maxLinearTravel * Math.min(1.25, 0.45 + driveGain * 0.55),
    h
  );

  // Inextensible bone-length constraint (1.0 = rigid Blender pendulum length)
  _radialVec.subVectors(node.simTailWorld, _bonePos);
  const radLen = _radialVec.length();
  if (radLen > 1e-6) {
    _radialVec.divideScalar(radLen);
    const lock = Math.max(0.5, Math.min(1.0, boneLengthLock));
    const projBlend = node.kind === 'skirt' || node.kind === 'hair' || node.kind === 'tail' ? lock : Math.min(lock, 0.88);
    const correctedX = _bonePos.x + _radialVec.x * node.boneLen;
    const correctedY = _bonePos.y + _radialVec.y * node.boneLen;
    const correctedZ = _bonePos.z + _radialVec.z * node.boneLen;
    node.simTailWorld.set(
      THREE.MathUtils.lerp(node.simTailWorld.x, correctedX, projBlend),
      THREE.MathUtils.lerp(node.simTailWorld.y, correctedY, projBlend),
      THREE.MathUtils.lerp(node.simTailWorld.z, correctedZ, projBlend)
    );
    const vRad = node.simTailVel.dot(_radialVec);
    node.simTailVel.addScaledVector(_radialVec, -vRad * 0.85);
  } else {
    _radialVec.copy(node.restTailLocal).applyQuaternion(_poseQuat).normalize();
  }

  // Enforce centralized whole-body collider map (zero GC, covers head/torso/pelvis/arms/hands/thighs/calves/breasts)
  if (!skipBodyCollision && bodyWorld && bodyWorld.enabled && bodyParams && node.bodyCalib && node.bodyCalib.collisionMask !== 0) {
    _restDirWorldTmp.copy(node.restDirLocal).applyQuaternion(_poseQuat).normalize();
    let colFallbackDir = _restDirWorldTmp;
    if (node.kind === 'skirt' && !node.isCapeCloth) {
      enforceSkirtOutwardRing(
        node.simTailWorld,
        _bonePos,
        node,
        bodyWorld.hipPos,
        bodyWorld.hipQuat,
        colliderMargin * bodyParams.skirtEnable,
        node.simTailVel
      );
      if (node.skirtOutwardHipLocal) {
        _outwardWorld.copy(node.skirtOutwardHipLocal).applyQuaternion(bodyWorld.hipQuat);
        _outwardWorld.y = 0;
        const oLenSq = _outwardWorld.lengthSq();
        if (oLenSq > 1e-8) _outwardWorld.divideScalar(Math.sqrt(oLenSq));
        else _outwardWorld.copy(_restDirWorldTmp);
        colFallbackDir = _outwardWorld;
      }
    }
    enforceWholeBodyCollision(
      node.simTailWorld,
      _bonePos,
      node.boneLen,
      node.kind,
      node.bodyCalib,
      bodyWorld,
      bodyParams,
      colFallbackDir,
      node.simTailVel,
      node.kind === 'chest' || node.kind === 'hip' ? Math.max(0.4, colliderMargin) : Math.max(0.35, colliderMargin)
    );
    _radialVec.subVectors(node.simTailWorld, _bonePos);
    const postLen = _radialVec.length();
    if (postLen > 1e-6) _radialVec.divideScalar(postLen);
    else _radialVec.copy(_restDirWorldTmp);
  }

  // Convert physical direction into bone-local space
  _invPoseQuat.copy(_poseQuat).invert();
  _simDirLocal.copy(_radialVec).applyQuaternion(_invPoseQuat);
  if (_simDirLocal.lengthSq() > 1e-8) {
    _simDirLocal.normalize();
  } else {
    _simDirLocal.copy(node.restDirLocal);
  }

  _swingQuat.setFromUnitVectors(node.restDirLocal, _simDirLocal);
  if (_swingQuat.w < 0) {
    _swingQuat.set(-_swingQuat.x, -_swingQuat.y, -_swingQuat.z, -_swingQuat.w);
  }
  const sinH = Math.sqrt(_swingQuat.x * _swingQuat.x + _swingQuat.y * _swingQuat.y + _swingQuat.z * _swingQuat.z);
  const rawAngle = sinH > 1e-5 ? 2.0 * Math.atan2(sinH, _swingQuat.w) : 0;
  let angle = rawAngle;

  if (Number.isFinite(angle) && angle > 1e-5 && sinH > 1e-5) {
    _swingAxis.set(_swingQuat.x / sinH, _swingQuat.y / sinH, _swingQuat.z / sinH);
    // Smooth C1 soft-cap: 1:1 lively response for normal bounce, saturates gently at clampedMaxCone
    const softAngle = clampedMaxCone * Math.tanh(angle / clampedMaxCone);
    _clampedQuat.setFromAxisAngle(_swingAxis, softAngle);
    angle = softAngle;
  } else {
    _clampedQuat.identity();
    _swingAxis.set(1, 0, 0);
    angle = 0;
  }

  const hasBodyWorld = Boolean(bodyWorld && bodyWorld.enabled && bodyParams && node.bodyCalib && node.bodyCalib.collisionMask !== 0);
  const needsPostClampCollision = !skipBodyCollision && rawAngle > clampedMaxCone * 1.04;

  // Apply post-clamp whole-body collision only when tanh cone clamp materially moved the solved tail
  if (needsPostClampCollision && hasBodyWorld && bodyWorld && bodyParams && node.bodyCalib) {
    _simDirLocal.copy(node.restDirLocal).applyQuaternion(_clampedQuat);
    if (_simDirLocal.lengthSq() > 1e-8) _simDirLocal.normalize();
    else _simDirLocal.copy(node.restDirLocal);
    _candDir.copy(_simDirLocal).applyQuaternion(_poseQuat);
    if (_candDir.lengthSq() > 1e-8) _candDir.normalize();
    _candTail.copy(_bonePos).addScaledVector(_candDir, node.boneLen);
    _restDirWorldTmp.copy(node.restDirLocal).applyQuaternion(_poseQuat).normalize();
    let colFallbackFinal = _restDirWorldTmp;

    if (node.kind === 'skirt' && node.skirtCollideLegs) {
      enforceSkirtOutwardRing(
        _candTail,
        _bonePos,
        node,
        bodyWorld.hipPos,
        bodyWorld.hipQuat,
        colliderMargin * bodyParams.skirtEnable,
        null
      );
      if (node.skirtOutwardHipLocal) {
        _outwardWorld.copy(node.skirtOutwardHipLocal).applyQuaternion(bodyWorld.hipQuat);
        _outwardWorld.y = 0;
        const oLenSq = _outwardWorld.lengthSq();
        if (oLenSq > 1e-8) _outwardWorld.divideScalar(Math.sqrt(oLenSq));
        else _outwardWorld.copy(_restDirWorldTmp);
        colFallbackFinal = _outwardWorld;
      }
    }

    enforceWholeBodyCollision(
      _candTail,
      _bonePos,
      node.boneLen,
      node.kind,
      node.bodyCalib,
      bodyWorld,
      bodyParams,
      colFallbackFinal,
      null,
      node.kind === 'chest' || node.kind === 'hip' ? Math.max(0.4, colliderMargin) : Math.max(0.35, colliderMargin)
    );

    _candDir.subVectors(_candTail, _bonePos);
    const cLen = _candDir.length();
    if (cLen > 1e-6) _candDir.divideScalar(cLen);
    else _candDir.copy(_restDirWorldTmp);

    _simDirLocal.copy(_candDir).applyQuaternion(_invPoseQuat);
    if (_simDirLocal.lengthSq() > 1e-8) _simDirLocal.normalize();
    else _simDirLocal.copy(node.restDirLocal);
    _clampedQuat.setFromUnitVectors(node.restDirLocal, _simDirLocal);
    if (_clampedQuat.w < 0) {
      _clampedQuat.set(-_clampedQuat.x, -_clampedQuat.y, -_clampedQuat.z, -_clampedQuat.w);
    }
    const cSin = Math.sqrt(_clampedQuat.x * _clampedQuat.x + _clampedQuat.y * _clampedQuat.y + _clampedQuat.z * _clampedQuat.z);
    angle = cSin > 1e-5 ? 2.0 * Math.atan2(cSin, _clampedQuat.w) : 0;
  }

  // Orientation-independent ribcage/pelvis guard for chest & glute bones (no redundant 20-prim re-sweep)
  if (hasBodyWorld && bodyWorld && bodyParams && (node.kind === 'chest' || node.kind === 'hip')) {
    _simDirLocal.copy(node.restDirLocal).applyQuaternion(_clampedQuat);
    if (_simDirLocal.lengthSq() > 1e-8) _simDirLocal.normalize();
    else _simDirLocal.copy(node.restDirLocal);
    _candDir.copy(_simDirLocal).applyQuaternion(_poseQuat);
    if (_candDir.lengthSq() > 1e-8) _candDir.normalize();
    _restDirWorldTmp.copy(node.restDirLocal).applyQuaternion(_poseQuat).normalize();
    if (
      enforceTorsoLocalBreastOrGluteGuard(
        _candDir,
        _restDirWorldTmp,
        node.kind === 'chest' ? bodyWorld.chestQuat : bodyWorld.hipQuat,
        node.kind === 'chest',
        bodyParams.breastShield * Math.max(0.2, colliderMargin),
        clampedMaxCone
      )
    ) {
      _simDirLocal.copy(_candDir).applyQuaternion(_invPoseQuat);
      if (_simDirLocal.lengthSq() > 1e-8) _simDirLocal.normalize();
      else _simDirLocal.copy(node.restDirLocal);
      _clampedQuat.setFromUnitVectors(node.restDirLocal, _simDirLocal);
      if (_clampedQuat.w < 0) {
        _clampedQuat.set(-_clampedQuat.x, -_clampedQuat.y, -_clampedQuat.z, -_clampedQuat.w);
      }
      const cSin = Math.sqrt(_clampedQuat.x * _clampedQuat.x + _clampedQuat.y * _clampedQuat.y + _clampedQuat.z * _clampedQuat.z);
      angle = cSin > 1e-5 ? 2.0 * Math.atan2(cSin, _clampedQuat.w) : 0;
      if (cSin > 1e-5) {
        const hardCap = Math.min(node.kind === 'chest' ? 0.44 : 0.48, clampedMaxCone * 1.18);
        if (angle > hardCap) {
          _swingAxis.set(_clampedQuat.x / cSin, _clampedQuat.y / cSin, _clampedQuat.z / cSin);
          _clampedQuat.setFromAxisAngle(_swingAxis, hardCap);
          angle = hardCap;
        }
      }
    }
  }

  node.lastSwingAngle = angle;

  if (
    Number.isFinite(_clampedQuat.x) &&
    Number.isFinite(_clampedQuat.y) &&
    Number.isFinite(_clampedQuat.z) &&
    Number.isFinite(_clampedQuat.w)
  ) {
    bone.quaternion.copy(node.preJiggleQuat).multiply(_clampedQuat).normalize();
  } else {
    bone.quaternion.copy(node.preJiggleQuat);
    node.simTailWorld.copy(_targetTail);
    node.simTailVel.set(0, 0, 0);
  }

  bone.scale.set(1, 1, 1);
  bone.position.copy(node.restPos);
  bone.matrix.compose(node.restPos, bone.quaternion, bone.scale);
  if (bone.parent) {
    bone.matrixWorld.multiplyMatrices(bone.parent.matrixWorld, bone.matrix);
  }
}

const _capeAvgDelta = new THREE.Vector3();
const _capeSibDelta = new THREE.Vector3();
const _capeDir = new THREE.Vector3();
const _capeLocalDir = new THREE.Vector3();

/**
 * Lateral cloth-sheet coherence pass for separate / multi-strip cape bones (O(N) cached rest poses).
 */
export function applyCapeSheetCoherence(capeNodes: BlenderTailNodeState[], h: number): void {
  const count = capeNodes.length;
  if (count < 2) return;
  const blend = THREE.MathUtils.clamp(1.0 - Math.exp(-14.0 * h), 0.08, 0.34);

  // Pass 1: compute & cache each cape node's rest pose pivot, quat, and tail ONCE
  for (let i = 0; i < count; i++) {
    const node = capeNodes[i];
    if (!node.tailInitialized) continue;
    const bone = node.bone;
    if (bone.parent) {
      _boneScale.set(1, 1, 1);
      bone.matrix.compose(node.restPos, node.preJiggleQuat, _boneScale);
      bone.matrixWorld.multiplyMatrices(bone.parent.matrixWorld, bone.matrix);
    }
    if (!node.capePoseTailCache) node.capePoseTailCache = new THREE.Vector3();
    if (!node.capePivotCache) node.capePivotCache = new THREE.Vector3();
    if (!node.capePoseQuatCache) node.capePoseQuatCache = new THREE.Quaternion();
    bone.matrixWorld.decompose(node.capePivotCache, node.capePoseQuatCache, _boneScale);
    node.capePoseTailCache.copy(node.restTailLocal).applyMatrix4(bone.matrixWorld);
  }

  // Pass 2: blend displacement toward cached lateral sibling columns & re-align bone rotation
  for (let i = 0; i < count; i++) {
    const node = capeNodes[i];
    const sibs = node.capeSiblings;
    const poseTail = node.capePoseTailCache;
    const pivot = node.capePivotCache;
    const poseQuat = node.capePoseQuatCache;
    if (!sibs || sibs.length === 0 || !node.tailInitialized || !poseTail || !pivot || !poseQuat) continue;

    let wSum = 0;
    _capeAvgDelta.set(0, 0, 0);
    for (let s = 0; s < sibs.length; s++) {
      const sib = sibs[s].node;
      if (!sib.tailInitialized || !sib.capePoseTailCache) continue;
      _capeSibDelta.subVectors(sib.simTailWorld, sib.capePoseTailCache);
      const w = sibs[s].weight;
      _capeAvgDelta.addScaledVector(_capeSibDelta, w);
      wSum += w;
    }
    if (wSum <= 1e-4) continue;
    _capeAvgDelta.divideScalar(wSum);

    _capeSibDelta.subVectors(node.simTailWorld, poseTail).lerp(_capeAvgDelta, blend);
    node.simTailWorld.copy(poseTail).add(_capeSibDelta);

    _capeDir.subVectors(node.simTailWorld, pivot);
    const len = _capeDir.length();
    if (len > 1e-6) {
      _capeDir.divideScalar(len);
      node.simTailWorld.copy(pivot).addScaledVector(_capeDir, node.boneLen);
      _invPoseQuat.copy(poseQuat).invert();
      _capeLocalDir.copy(_capeDir).applyQuaternion(_invPoseQuat).normalize();
      _swingQuat.setFromUnitVectors(node.restDirLocal, _capeLocalDir);
      if (_swingQuat.w < 0) {
        _swingQuat.set(-_swingQuat.x, -_swingQuat.y, -_swingQuat.z, -_swingQuat.w);
      }
      const bone = node.bone;
      bone.quaternion.copy(node.preJiggleQuat).multiply(_swingQuat).normalize();
      bone.matrix.compose(node.restPos, bone.quaternion, bone.scale);
      if (bone.parent) {
        bone.matrixWorld.multiplyMatrices(bone.parent.matrixWorld, bone.matrix);
      }
    }
  }
}

const _tailParentRestDir = new THREE.Vector3();
const _tailParentCurDir = new THREE.Vector3();
const _tailRestDir = new THREE.Vector3();
const _tailCurDir = new THREE.Vector3();
const _tailTargetDir = new THREE.Vector3();
const _tailSwingDelta = new THREE.Quaternion();
const _tailPivot = new THREE.Vector3();
const _tailPoseQuat = new THREE.Quaternion();

/**
 * Soft kink-only bend limiter for tail bone chains (root -> tip sorted).
 * Uses the parent's simulated world matrix directly (already carried into bone.matrixWorld)
 * so smooth fish-like U and inverted-U traveling waves move freely inside a generous
 * curvature deadzone, while sharp collision/flip kinks are gently rounded out.
 */
export function applyTailChainCoherence(tailNodes: BlenderTailNodeState[], h: number): void {
  const count = tailNodes.length;
  if (count < 2) return;

  // Generous smooth U-curve bend allowance per joint (~32 deg per bone link).
  const maxSmoothBendRad = 0.56;
  const maxCosThreshold = Math.cos(maxSmoothBendRad);
  const dtGain = THREE.MathUtils.clamp(1.0 - Math.exp(-10.0 * h), 0.10, 0.28);

  for (let i = 0; i < count; i++) {
    const node = tailNodes[i];
    const pNode = node.parentNode;
    if (!pNode || !node.tailInitialized || !pNode.tailInitialized) continue;
    const bone = node.bone;
    if (!bone.parent) continue;

    // Parent's matrixWorld ALREADY includes its simulated rotation; composing with preJiggleQuat
    // gives the exact parent-aligned tangent direction without double-applying parent swing.
    _boneScale.set(1, 1, 1);
    bone.matrix.compose(node.restPos, node.preJiggleQuat, _boneScale);
    bone.matrixWorld.multiplyMatrices(bone.parent.matrixWorld, bone.matrix);
    bone.matrixWorld.decompose(_tailPivot, _tailPoseQuat, _boneScale);

    _tailTargetDir.copy(node.restDirLocal).applyQuaternion(_tailPoseQuat);
    if (_tailTargetDir.lengthSq() < 1e-6) continue;
    _tailTargetDir.normalize();

    _tailCurDir.subVectors(node.simTailWorld, _tailPivot);
    const len = _tailCurDir.length();
    if (len <= 1e-6) continue;
    _tailCurDir.divideScalar(len);

    const alignDot = THREE.MathUtils.clamp(_tailCurDir.dot(_tailTargetDir), -1, 1);
    // Preserve full fluid U / inverted-U wave inside the smooth curvature deadzone
    if (alignDot >= maxCosThreshold) continue;

    const bendRad = Math.acos(alignDot);
    const excessRad = bendRad - maxSmoothBendRad;
    if (excessRad <= 1e-4) continue;

    // Gently round sharp excess kinks toward the parent-aligned tangent
    const pullRatio = THREE.MathUtils.clamp((excessRad / Math.max(0.05, bendRad)) * dtGain * 1.85, 0, 0.30);
    _tailCurDir.lerp(_tailTargetDir, pullRatio);
    if (_tailCurDir.lengthSq() < 1e-6) continue;
    _tailCurDir.normalize();

    node.simTailWorld.copy(_tailPivot).addScaledVector(_tailCurDir, node.boneLen);

    _invPoseQuat.copy(_tailPoseQuat).invert();
    _capeLocalDir.copy(_tailCurDir).applyQuaternion(_invPoseQuat).normalize();
    _swingQuat.setFromUnitVectors(node.restDirLocal, _capeLocalDir);
    if (_swingQuat.w < 0) {
      _swingQuat.set(-_swingQuat.x, -_swingQuat.y, -_swingQuat.z, -_swingQuat.w);
    }

    bone.quaternion.copy(node.preJiggleQuat).multiply(_swingQuat).normalize();
    bone.scale.set(1, 1, 1);
    bone.position.copy(node.restPos);
    bone.matrix.compose(node.restPos, bone.quaternion, bone.scale);
    bone.matrixWorld.multiplyMatrices(bone.parent.matrixWorld, bone.matrix);
  }
}

void _tailParentRestDir;
void _tailParentCurDir;
void _tailRestDir;
void _tailSwingDelta;

