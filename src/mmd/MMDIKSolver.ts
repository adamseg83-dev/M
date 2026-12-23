import * as THREE from 'three';
import { PMXIKData } from '../types';

// Pre-allocated scratch math objects (zero GC per frame)
const _targetPos = new THREE.Vector3();
const _effectorPos = new THREE.Vector3();
const _linkPos = new THREE.Vector3();
const _invLinkQ = new THREE.Quaternion();
const _effectorVec = new THREE.Vector3();
const _targetVec = new THREE.Vector3();
const _axis = new THREE.Vector3();
const _stepQuat = new THREE.Quaternion();
const _swingQuat = new THREE.Quaternion();
const _twistQuat = new THREE.Quaternion();
const _invTwistQuat = new THREE.Quaternion();
const _euler = new THREE.Euler(0, 0, 0, 'XYZ');
const _eulerVec = new THREE.Vector3();
const _eulerCenter = new THREE.Vector3();
const _hipPos = new THREE.Vector3();
const _fallbackAxisX = new THREE.Vector3(1, 0, 0);
const _fallbackAxisZ = new THREE.Vector3(0, 0, 1);
const _prevLinkQ = new THREE.Quaternion();

const _rotMat = new THREE.Matrix4();

function extractPosAndInvQuat(mat: THREE.Matrix4, outPos: THREE.Vector3, outInvQ: THREE.Quaternion): void {
  const e = mat.elements;
  outPos.set(e[12], e[13], e[14]);
  const sxSq = e[0] * e[0] + e[1] * e[1] + e[2] * e[2];
  if (Math.abs(sxSq - 1.0) <= 1e-4) {
    outInvQ.setFromRotationMatrix(mat).invert();
    return;
  }
  const sySq = e[4] * e[4] + e[5] * e[5] + e[6] * e[6];
  const szSq = e[8] * e[8] + e[9] * e[9] + e[10] * e[10];
  const invSx = sxSq > 1e-12 ? 1 / Math.sqrt(sxSq) : 1;
  const invSy = sySq > 1e-12 ? 1 / Math.sqrt(sySq) : 1;
  const invSz = szSq > 1e-12 ? 1 / Math.sqrt(szSq) : 1;
  const re = _rotMat.elements;
  re[0] = e[0] * invSx;
  re[1] = e[1] * invSx;
  re[2] = e[2] * invSx;
  re[3] = 0;
  re[4] = e[4] * invSy;
  re[5] = e[5] * invSy;
  re[6] = e[6] * invSy;
  re[7] = 0;
  re[8] = e[8] * invSz;
  re[9] = e[9] * invSz;
  re[10] = e[10] * invSz;
  re[11] = 0;
  re[12] = 0;
  re[13] = 0;
  re[14] = 0;
  re[15] = 1;
  outInvQ.setFromRotationMatrix(_rotMat).invert();
}

function wrapAnglePi(angle: number): number {
  let a = (angle + Math.PI) % (Math.PI * 2);
  if (a < 0) a += Math.PI * 2;
  return a - Math.PI;
}

/**
 * Extracts signed twist angle theta in [-PI, PI] around a unit local axis
 * under decomposition q = q_swing * q_twist. Returns null when swing is 180 deg (w_swing ~ 0).
 */
function extractTwistAngle(q: THREE.Quaternion, axis: THREE.Vector3, outTwistQuat?: THREE.Quaternion): number | null {
  const proj = q.x * axis.x + q.y * axis.y + q.z * axis.z;
  const lenSq = proj * proj + q.w * q.w;
  if (lenSq < 1e-10) return null;
  const invLen = 1 / Math.sqrt(lenSq);
  let sinHalf = proj * invLen;
  let cosHalf = q.w * invLen;
  if (cosHalf < 0) {
    sinHalf = -sinHalf;
    cosHalf = -cosHalf;
  }
  if (outTwistQuat) {
    outTwistQuat.set(axis.x * sinHalf, axis.y * sinHalf, axis.z * sinHalf, cosHalf);
  }
  return 2 * Math.atan2(sinHalf, cosHalf);
}

interface LinkMeta {
  hingeAxis: THREE.Vector3 | null;
  isThigh: boolean;
  thighLongAxis: THREE.Vector3 | null;
  pathToEffector: THREE.Object3D[] | null;
}

interface ChainMeta {
  isLegChain: boolean;
  legRestLength: number;
  hipBone: THREE.Bone | null;
  kneeLinkIndex: number;
  linkMetas: LinkMeta[];
  preThighTwists: number[];
}

function buildLinkToEffectorPath(rootBone: THREE.Bone | undefined, endBone: THREE.Bone | undefined): THREE.Object3D[] | null {
  if (!rootBone || !endBone) return null;
  const rev: THREE.Object3D[] = [];
  let cur: THREE.Object3D | null = endBone;
  while (cur) {
    rev.push(cur);
    if (cur === rootBone) break;
    cur = cur.parent;
  }
  if (rev[rev.length - 1] !== rootBone) return null;
  rev.reverse();
  return rev;
}

export class MMDIKSolver {
  mesh: THREE.SkinnedMesh;
  iks: PMXIKData[];
  private chainMetas: ChainMeta[];

  constructor(mesh: THREE.SkinnedMesh, iks: PMXIKData[] = []) {
    this.mesh = mesh;
    this.iks = iks;
    this.chainMetas = this.buildChainMetas();
  }

  private buildChainMetas(): ChainMeta[] {
    const bones = this.mesh.skeleton.bones;
    const metas: ChainMeta[] = [];

    for (const ik of this.iks) {
      const targetBone = bones[ik.target];
      const effectorBone = bones[ik.effector];
      const targetName = targetBone?.name || '';
      const isLegChain =
        ik.links.length >= 2 &&
        /足|leg|foot/i.test(targetName) &&
        !/つま先|toe/i.test(targetName);

      const linkMetas: LinkMeta[] = [];
      let kneeLinkIndex = -1;
      let hipBone: THREE.Bone | null = null;
      let legRestLength = 0;

      for (let j = 0; j < ik.links.length; j++) {
        const link = ik.links[j];
        const linkBone = bones[link.index];
        const bName = linkBone?.name || '';

        let hingeAxis: THREE.Vector3 | null = null;
        if (link.limitation && link.limitation.lengthSq() > 1e-6) {
          hingeAxis = link.limitation.clone().normalize();
        } else if (/ひざ|膝|knee/i.test(bName)) {
          hingeAxis = new THREE.Vector3(1, 0, 0);
        }

        if (isLegChain && kneeLinkIndex < 0 && (hingeAxis || /ひざ|膝|knee/i.test(bName))) {
          kneeLinkIndex = j;
        }

        const isThigh =
          isLegChain &&
          (j === ik.links.length - 1 || /^(左|右)?(足|足d|thigh_?[lr]?|leg_?[lr]?|[lr]_?(leg|thigh))$/i.test(bName.trim()));

        let thighLongAxis: THREE.Vector3 | null = null;
        if (isThigh && linkBone) {
          const childKnee = j > 0 ? bones[ik.links[j - 1].index] : null;
          if (childKnee && childKnee.position.lengthSq() > 1e-6) {
            thighLongAxis = childKnee.position.clone().normalize();
          } else {
            thighLongAxis = new THREE.Vector3(0, -1, 0);
          }
          hipBone = linkBone;
        }

        linkMetas.push({
          hingeAxis,
          isThigh,
          thighLongAxis,
          pathToEffector: buildLinkToEffectorPath(linkBone, effectorBone),
        });
      }

      if (isLegChain && hipBone && effectorBone && kneeLinkIndex >= 0) {
        const kneeBone = bones[ik.links[kneeLinkIndex].index];
        if (kneeBone) {
          const hipW = new THREE.Vector3();
          const kneeW = new THREE.Vector3();
          const effW = new THREE.Vector3();
          hipBone.getWorldPosition(hipW);
          kneeBone.getWorldPosition(kneeW);
          effectorBone.getWorldPosition(effW);
          legRestLength = hipW.distanceTo(kneeW) + kneeW.distanceTo(effW);
        }
      }

      metas.push({
        isLegChain,
        legRestLength,
        hipBone,
        kneeLinkIndex,
        linkMetas,
        preThighTwists: new Array(ik.links.length).fill(0),
      });
    }

    return metas;
  }

  update(): this {
    for (let i = 0; i < this.iks.length; i++) {
      this.updateOne(this.iks[i], this.chainMetas[i]);
    }
    return this;
  }

  private updateOne(ik: PMXIKData, meta: ChainMeta) {
    const links = ik.links;
    if (!links || links.length === 0 || links[0].enabled === false) return;

    const bones = this.mesh.skeleton.bones;
    const effector = bones[ik.effector];
    const target = bones[ik.target];
    if (!effector || !target) return;

    _targetPos.setFromMatrixPosition(target.matrixWorld);
    _effectorPos.setFromMatrixPosition(effector.matrixWorld);

    // Record pre-IK thigh longitudinal twist (from VMD/rest pose) so CCD never corkscrews the leg 180 deg
    for (let j = 0; j < links.length; j++) {
      const lm = meta.linkMetas[j];
      if (lm.isThigh && lm.thighLongAxis) {
        const linkBone = bones[links[j].index];
        const t = linkBone ? extractTwistAngle(linkBone.quaternion, lm.thighLongAxis) : 0;
        meta.preThighTwists[j] = t ?? 0;
      }
    }

    // Prevent straight-leg singularity (knee locked at <= 0 deg) before CCD starts
    let seededKnee = false;
    if (meta.isLegChain && meta.kneeLinkIndex >= 0 && meta.hipBone && meta.legRestLength > 1e-4) {
      const kneeLink = links[meta.kneeLinkIndex];
      const kneeMeta = meta.linkMetas[meta.kneeLinkIndex];
      const kneeBone = bones[kneeLink.index];
      if (kneeBone && kneeMeta.hingeAxis) {
        _hipPos.setFromMatrixPosition(meta.hipBone.matrixWorld);
        const targetDist = _hipPos.distanceTo(_targetPos);
        const curTheta = extractTwistAngle(kneeBone.quaternion, kneeMeta.hingeAxis) ?? 0;
        if (targetDist < meta.legRestLength * 0.998 && curTheta < 0.015) {
          const minX = kneeLink.rotationMin?.x ?? 0.01;
          const seed = Math.max(0.015, minX);
          kneeBone.quaternion.setFromAxisAngle(kneeMeta.hingeAxis, seed);
          updatePathFast(kneeMeta.pathToEffector, kneeBone, effector);
          _effectorPos.setFromMatrixPosition(effector.matrixWorld);
          seededKnee = true;
        }
      }
    }

    // Early-out if effector already satisfies target within sub-millimeter tolerance
    if (!seededKnee && _effectorPos.distanceToSquared(_targetPos) < 1e-6) {
      return;
    }

    const iteration = ik.iteration !== undefined ? ik.iteration : 16;
    const stepMaxAngle = Math.min(ik.maxAngle > 1e-4 ? ik.maxAngle : 1.0, 0.52);

    for (let iter = 0; iter < iteration; iter++) {
      let rotated = false;

      for (let j = 0, jl = links.length; j < jl; j++) {
        const linkCfg = links[j];
        if (linkCfg.enabled === false) break;

        const link = bones[linkCfg.index];
        if (!link) continue;

        const lm = meta.linkMetas[j];

        extractPosAndInvQuat(link.matrixWorld, _linkPos, _invLinkQ);
        _effectorPos.setFromMatrixPosition(effector.matrixWorld);

        _effectorVec.subVectors(_effectorPos, _linkPos).applyQuaternion(_invLinkQ);
        _targetVec.subVectors(_targetPos, _linkPos).applyQuaternion(_invLinkQ);

        const effLenSq = _effectorVec.lengthSq();
        const tgtLenSq = _targetVec.lengthSq();
        if (effLenSq < 1e-12 || tgtLenSq < 1e-12) continue;
        _effectorVec.multiplyScalar(1 / Math.sqrt(effLenSq));
        _targetVec.multiplyScalar(1 / Math.sqrt(tgtLenSq));

        const dot = THREE.MathUtils.clamp(_effectorVec.dot(_targetVec), -1, 1);
        let angle = Math.acos(dot);
        if (angle < 1e-5) continue;
        if (angle > stepMaxAngle) angle = stepMaxAngle;

        _axis.crossVectors(_effectorVec, _targetVec);
        const axisLenSq = _axis.lengthSq();
        if (axisLenSq < 1e-10) {
          if (lm.hingeAxis) {
            _axis.copy(lm.hingeAxis);
          } else if (lm.isThigh) {
            _axis.copy(_fallbackAxisX);
          } else {
            _axis.crossVectors(_effectorVec, Math.abs(_effectorVec.x) < 0.9 ? _fallbackAxisX : _fallbackAxisZ);
            const fallbackLenSq = _axis.lengthSq();
            if (fallbackLenSq < 1e-10) _axis.copy(_fallbackAxisX);
            else _axis.multiplyScalar(1 / Math.sqrt(fallbackLenSq));
          }
        } else {
          _axis.multiplyScalar(1 / Math.sqrt(axisLenSq));
        }

        _prevLinkQ.copy(link.quaternion);
        _stepQuat.setFromAxisAngle(_axis, angle);
        link.quaternion.multiply(_stepQuat).normalize();

        if (
          !Number.isFinite(link.quaternion.x) ||
          !Number.isFinite(link.quaternion.y) ||
          !Number.isFinite(link.quaternion.z) ||
          !Number.isFinite(link.quaternion.w)
        ) {
          link.quaternion.copy(_prevLinkQ);
          continue;
        }

        if (lm.hingeAxis) {
          let theta = extractTwistAngle(link.quaternion, lm.hingeAxis);
          if (theta === null) theta = 0;

          if (linkCfg.rotationMin !== undefined && linkCfg.rotationMax !== undefined) {
            let minA = linkCfg.rotationMin.x;
            let maxA = linkCfg.rotationMax.x;
            if (Math.abs(lm.hingeAxis.y) > 0.7) {
              minA = linkCfg.rotationMin.y;
              maxA = linkCfg.rotationMax.y;
            } else if (Math.abs(lm.hingeAxis.z) > 0.7) {
              minA = linkCfg.rotationMin.z;
              maxA = linkCfg.rotationMax.z;
            }
            const center = 0.5 * (minA + maxA);
            theta = center + wrapAnglePi(theta - center);
            theta = THREE.MathUtils.clamp(theta, minA, maxA);
          } else if (linkCfg.rotationMin !== undefined) {
            theta = Math.max(theta, linkCfg.rotationMin.x);
          } else if (linkCfg.rotationMax !== undefined) {
            theta = Math.min(theta, linkCfg.rotationMax.x);
          }

          link.quaternion.setFromAxisAngle(lm.hingeAxis, theta);
          if (!Number.isFinite(link.quaternion.w)) {
            link.quaternion.copy(_prevLinkQ);
          }
        } else {
          if (lm.isThigh && lm.thighLongAxis) {
            const curTwist = extractTwistAngle(link.quaternion, lm.thighLongAxis, _twistQuat);
            if (curTwist !== null) {
              const preTwist = meta.preThighTwists[j];
              const dTwist = wrapAnglePi(curTwist - preTwist);
              const maxIkTwist = 0.48;
              if (Math.abs(dTwist) > maxIkTwist) {
                const clampedTwist = preTwist + THREE.MathUtils.clamp(dTwist, -maxIkTwist, maxIkTwist);
                _invTwistQuat.copy(_twistQuat).invert();
                _swingQuat.multiplyQuaternions(link.quaternion, _invTwistQuat);
                _twistQuat.setFromAxisAngle(lm.thighLongAxis, clampedTwist);
                link.quaternion.multiplyQuaternions(_swingQuat, _twistQuat).normalize();
              }
            }
          }

          if (linkCfg.rotationMin !== undefined || linkCfg.rotationMax !== undefined) {
            _euler.setFromQuaternion(link.quaternion, 'XYZ');
            // Guard against Euler singularity / Gimbal lock near pitch = +/- PI/2 (~1.57)
            if (Math.abs(_euler.y) > 1.52) {
              _euler.y = Math.sign(_euler.y) * 1.52;
            }
            _eulerVec.set(_euler.x, _euler.y, _euler.z);

            if (linkCfg.rotationMin !== undefined && linkCfg.rotationMax !== undefined) {
              _eulerCenter.addVectors(linkCfg.rotationMin, linkCfg.rotationMax).multiplyScalar(0.5);
              _eulerVec.x = _eulerCenter.x + wrapAnglePi(_eulerVec.x - _eulerCenter.x);
              _eulerVec.y = _eulerCenter.y + wrapAnglePi(_eulerVec.y - _eulerCenter.y);
              _eulerVec.z = _eulerCenter.z + wrapAnglePi(_eulerVec.z - _eulerCenter.z);
            }

            if (linkCfg.rotationMin !== undefined) _eulerVec.max(linkCfg.rotationMin);
            if (linkCfg.rotationMax !== undefined) _eulerVec.min(linkCfg.rotationMax);
            _euler.set(_eulerVec.x, _eulerVec.y, _eulerVec.z, 'XYZ');
            link.quaternion.setFromEuler(_euler);
            if (!Number.isFinite(link.quaternion.w)) {
              link.quaternion.copy(_prevLinkQ);
            }
          }
        }

        updatePathFast(lm.pathToEffector, link, effector);
        rotated = true;
      }

      if (!rotated) break;
      _effectorPos.setFromMatrixPosition(effector.matrixWorld);
      if (_effectorPos.distanceToSquared(_targetPos) < 1e-6) break;
    }
  }
}

const _chainPath: THREE.Object3D[] = [];
function updatePathFast(cachedPath: THREE.Object3D[] | null, rootBone: THREE.Bone, endBone: THREE.Bone): void {
  if (cachedPath) {
    for (let i = 0, len = cachedPath.length; i < len; i++) {
      const node = cachedPath[i];
      node.updateMatrix();
      if (node.parent) {
        node.matrixWorld.multiplyMatrices(node.parent.matrixWorld, node.matrix);
      } else {
        node.matrixWorld.copy(node.matrix);
      }
    }
    return;
  }

  _chainPath.length = 0;
  let cur: THREE.Object3D | null = endBone;
  while (cur) {
    _chainPath.push(cur);
    if (cur === rootBone) break;
    cur = cur.parent;
  }
  if (_chainPath[_chainPath.length - 1] !== rootBone) {
    rootBone.updateMatrixWorld(true);
    return;
  }
  for (let i = _chainPath.length - 1; i >= 0; i--) {
    const node = _chainPath[i];
    node.updateMatrix();
    if (node.parent) {
      node.matrixWorld.multiplyMatrices(node.parent.matrixWorld, node.matrix);
    } else {
      node.matrixWorld.copy(node.matrix);
    }
  }
}
