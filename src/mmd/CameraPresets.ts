import * as THREE from 'three';
import {
  CameraKeyframeCurve,
  CameraPreset,
  CameraPresetConfig,
  CustomCameraKeyframe,
} from '../types';

export const CAMERA_PRESET_ORDER: readonly CameraPreset[] = [
  'front',
  'top',
  'bottom',
  'left',
  'right',
  'ass',
  'boob',
  'under',
  'back',
];

export const DEFAULT_CAMERA_PRESETS: Record<CameraPreset, CameraPresetConfig> = {
  front: {
    id: 'front',
    label: 'Front',
    yawDeg: 0,
    pitchDeg: 4,
    distance: 2.65,
    targetYFrac: 0.56,
    targetOffsetX: 0,
    fov: 40,
  },
  top: {
    id: 'top',
    label: 'Top',
    yawDeg: 0,
    pitchDeg: 78,
    distance: 2.85,
    targetYFrac: 0.54,
    targetOffsetX: 0,
    fov: 42,
  },
  bottom: {
    id: 'bottom',
    label: 'Bottom',
    yawDeg: 0,
    pitchDeg: -38,
    distance: 2.35,
    targetYFrac: 0.36,
    targetOffsetX: 0,
    fov: 44,
  },
  left: {
    id: 'left',
    label: 'Left',
    yawDeg: 90,
    pitchDeg: 4,
    distance: 2.6,
    targetYFrac: 0.56,
    targetOffsetX: 0,
    fov: 40,
  },
  right: {
    id: 'right',
    label: 'Right',
    yawDeg: -90,
    pitchDeg: 4,
    distance: 2.6,
    targetYFrac: 0.56,
    targetOffsetX: 0,
    fov: 40,
  },
  ass: {
    id: 'ass',
    label: 'Ass',
    yawDeg: 180,
    pitchDeg: 7,
    distance: 1.25,
    targetYFrac: 0.51,
    targetOffsetX: 0,
    fov: 38,
  },
  boob: {
    id: 'boob',
    label: 'Boob',
    yawDeg: 0,
    pitchDeg: 5,
    distance: 1.0,
    targetYFrac: 0.72,
    targetOffsetX: 0,
    fov: 36,
  },
  under: {
    id: 'under',
    label: 'Under',
    yawDeg: 14,
    pitchDeg: -68,
    distance: 1.4,
    targetYFrac: 0.46,
    targetOffsetX: 0,
    fov: 46,
  },
  back: {
    id: 'back',
    label: 'Back',
    yawDeg: 180,
    pitchDeg: 6,
    distance: 2.7,
    targetYFrac: 0.56,
    targetOffsetX: 0,
    fov: 40,
  },
};

const STORAGE_KEY_PRESETS = 'mmd_studio_camera_presets_v1';

export function cloneDefaultCameraPresets(): Record<CameraPreset, CameraPresetConfig> {
  const out = {} as Record<CameraPreset, CameraPresetConfig>;
  for (const id of CAMERA_PRESET_ORDER) {
    out[id] = { ...DEFAULT_CAMERA_PRESETS[id] };
  }
  return out;
}

export function loadSavedCameraPresets(): Record<CameraPreset, CameraPresetConfig> {
  const base = cloneDefaultCameraPresets();
  try {
    const raw = localStorage.getItem(STORAGE_KEY_PRESETS);
    if (!raw) return base;
    const parsed = JSON.parse(raw) as Partial<Record<CameraPreset, Partial<CameraPresetConfig>>>;
    for (const id of CAMERA_PRESET_ORDER) {
      const p = parsed[id];
      if (p && typeof p === 'object') {
        base[id] = {
          ...base[id],
          yawDeg: typeof p.yawDeg === 'number' ? THREE.MathUtils.clamp(p.yawDeg, -180, 180) : base[id].yawDeg,
          pitchDeg: typeof p.pitchDeg === 'number' ? THREE.MathUtils.clamp(p.pitchDeg, -88, 88) : base[id].pitchDeg,
          distance: typeof p.distance === 'number' ? THREE.MathUtils.clamp(p.distance, 0.35, 7.0) : base[id].distance,
          targetYFrac:
            typeof p.targetYFrac === 'number' ? THREE.MathUtils.clamp(p.targetYFrac, -0.2, 1.3) : base[id].targetYFrac,
          targetOffsetX:
            typeof p.targetOffsetX === 'number' ? THREE.MathUtils.clamp(p.targetOffsetX, -1.5, 1.5) : base[id].targetOffsetX,
          fov: typeof p.fov === 'number' ? THREE.MathUtils.clamp(p.fov, 16, 85) : base[id].fov,
        };
      }
    }
  } catch {
    // Ignore storage read errors
  }
  return base;
}

let _camPresetSaveTimer = 0;
let _pendingCamPresets: Record<CameraPreset, CameraPresetConfig> | null = null;

function flushPendingCameraPresets() {
  if (_camPresetSaveTimer) {
    window.clearTimeout(_camPresetSaveTimer);
    _camPresetSaveTimer = 0;
  }
  if (!_pendingCamPresets) return;
  const payload = _pendingCamPresets;
  _pendingCamPresets = null;
  try {
    localStorage.setItem(STORAGE_KEY_PRESETS, JSON.stringify(payload));
  } catch {
    // Ignore storage quota errors
  }
}

if (typeof window !== 'undefined') {
  window.addEventListener('pagehide', flushPendingCameraPresets);
}

export function saveCameraPresets(presets: Record<CameraPreset, CameraPresetConfig>) {
  _pendingCamPresets = presets;
  if (typeof window === 'undefined') return;
  if (_camPresetSaveTimer) window.clearTimeout(_camPresetSaveTimer);
  _camPresetSaveTimer = window.setTimeout(flushPendingCameraPresets, 200);
}

export type SimpleCameraRecipe = 'showcase_360' | 'top_to_under' | 'glamour_scan' | 'front_to_back';

export function buildKeyframesFromPresetChain(
  chain: CameraPreset[],
  presets: Record<CameraPreset, CameraPresetConfig>,
  durationSec: number,
  options: {
    zoomScale?: number;
    speedCycles?: number;
    curve?: CameraKeyframeCurve;
  } = {}
): CustomCameraKeyframe[] {
  const list: CameraPreset[] = chain.length > 0 ? chain : ['front', 'right', 'ass', 'left', 'front'];
  const zoom = options.zoomScale ?? 1.0;
  const cycles = Math.max(0.5, options.speedCycles ?? 1.0);
  const curve = options.curve ?? 'smooth';
  const totalFrames = Math.max(30, Math.round((Math.max(1.5, durationSec) / cycles) * 30));

  const out: CustomCameraKeyframe[] = [];
  const stepDenom = Math.max(1, list.length - 1);

  for (let i = 0; i < list.length; i++) {
    const presetId = list[i];
    const p = presets[presetId] || DEFAULT_CAMERA_PRESETS.front;
    const frame = Math.round((i / stepDenom) * totalFrames);
    out.push({
      id: `ckf_${i}_${presetId}_${Math.random().toString(36).slice(2, 6)}`,
      frame,
      yawDeg: p.yawDeg,
      pitchDeg: p.pitchDeg,
      rollDeg: 0,
      distance: +(THREE.MathUtils.clamp(p.distance / Math.max(0.4, zoom), 0.35, 7.0)).toFixed(2),
      targetYFrac: p.targetYFrac,
      targetOffsetX: p.targetOffsetX,
      fov: p.fov,
      curve,
      presetTag: presetId,
    });
  }
  return out;
}

export function createSimpleRecipeKeyframes(
  recipe: SimpleCameraRecipe,
  presets: Record<CameraPreset, CameraPresetConfig>,
  durationSec: number,
  zoomScale = 1.0,
  speedCycles = 1.0,
  curve: CameraKeyframeCurve = 'smooth'
): CustomCameraKeyframe[] {
  let chain: CameraPreset[];
  if (recipe === 'top_to_under') {
    chain = ['top', 'front', 'boob', 'bottom', 'under', 'front'];
  } else if (recipe === 'glamour_scan') {
    chain = ['front', 'boob', 'right', 'ass', 'under', 'left', 'front'];
  } else if (recipe === 'front_to_back') {
    chain = ['front', 'boob', 'ass', 'back', 'front'];
  } else {
    chain = ['front', 'right', 'ass', 'left', 'front'];
  }
  return buildKeyframesFromPresetChain(chain, presets, durationSec, {
    zoomScale,
    speedCycles,
    curve,
  });
}

function shapeCurveT(t: number, curve: CameraKeyframeCurve): number {
  const c = THREE.MathUtils.clamp(t, 0, 1);
  if (curve === 'linear') return c;
  if (curve === 'snap') return c >= 0.999 ? 1 : c * c * c * c;
  if (curve === 'ease_in_out') {
    return c < 0.5 ? 4 * c * c * c : 1 - Math.pow(-2 * c + 2, 3) / 2;
  }
  // smoothstep default
  return c * c * (3 - 2 * c);
}

function lerpShortestAngleDeg(a: number, b: number, t: number): number {
  let diff = b - a;
  while (diff > 180) diff -= 360;
  while (diff < -180) diff += 360;
  return a + diff * t;
}

export function evaluateCustomCameraTrack(
  keyframes: CustomCameraKeyframe[],
  timeSec: number,
  centerX: number,
  centerBaseY: number,
  centerZ: number,
  charRotY: number,
  modelHeight: number,
  modelScale: number,
  camera: THREE.PerspectiveCamera,
  targetOut: THREE.Vector3,
  posOut: THREE.Vector3,
  rollAxisOut: THREE.Vector3,
  rollQuatOut: THREE.Quaternion
): boolean {
  if (!keyframes || keyframes.length === 0) return false;

  const lastFrame = Math.max(1, keyframes[keyframes.length - 1].frame);
  const curFrame = keyframes.length === 1 ? 0 : (Math.max(0, timeSec) * 30) % lastFrame;

  let k0 = keyframes[0];
  let k1 = keyframes[0];
  let alpha = 0;

  if (keyframes.length > 1) {
    if (curFrame <= keyframes[0].frame) {
      k0 = keyframes[0];
      k1 = keyframes[0];
    } else if (curFrame >= keyframes[keyframes.length - 1].frame) {
      k0 = keyframes[keyframes.length - 1];
      k1 = keyframes[keyframes.length - 1];
    } else {
      let lo = 0;
      let hi = keyframes.length - 1;
      while (lo + 1 < hi) {
        const mid = (lo + hi) >> 1;
        if (keyframes[mid].frame <= curFrame) lo = mid;
        else hi = mid;
      }
      k0 = keyframes[lo];
      k1 = keyframes[hi];
      const span = Math.max(1e-4, k1.frame - k0.frame);
      const rawT = THREE.MathUtils.clamp((curFrame - k0.frame) / span, 0, 1);
      alpha = shapeCurveT(rawT, k0.curve);
    }
  }

  const yawDeg = lerpShortestAngleDeg(k0.yawDeg, k1.yawDeg, alpha);
  const pitchDeg = THREE.MathUtils.lerp(k0.pitchDeg, k1.pitchDeg, alpha);
  const rollDeg = THREE.MathUtils.lerp(k0.rollDeg, k1.rollDeg, alpha);
  const distBase = THREE.MathUtils.lerp(k0.distance, k1.distance, alpha);
  const yFrac = THREE.MathUtils.lerp(k0.targetYFrac, k1.targetYFrac, alpha);
  const offX = THREE.MathUtils.lerp(k0.targetOffsetX, k1.targetOffsetX, alpha);
  const fov = THREE.MathUtils.lerp(k0.fov, k1.fov, alpha);

  const scaledHeight = Math.max(0.5, modelHeight * modelScale);
  const dist = distBase * (scaledHeight / 1.65);
  const yawRad = (yawDeg * Math.PI) / 180 + charRotY;
  const pitchRad = THREE.MathUtils.clamp((pitchDeg * Math.PI) / 180, -1.53, 1.53);

  const targetY = centerBaseY + scaledHeight * yFrac;
  const cosChar = Math.cos(charRotY);
  const sinChar = Math.sin(charRotY);

  targetOut.set(
    centerX + offX * cosChar,
    targetY,
    centerZ - offX * sinChar
  );

  const horizDist = dist * Math.cos(pitchRad);
  posOut.set(
    targetOut.x + Math.sin(yawRad) * horizDist,
    Math.max(-0.42, targetOut.y + Math.sin(pitchRad) * dist),
    targetOut.z + Math.cos(yawRad) * horizDist
  );

  camera.up.set(0, 1, 0);
  camera.position.copy(posOut);
  camera.lookAt(targetOut);

  if (Math.abs(rollDeg) > 0.05) {
    rollAxisOut.subVectors(targetOut, posOut).normalize();
    rollQuatOut.setFromAxisAngle(rollAxisOut, (rollDeg * Math.PI) / 180);
    camera.quaternion.premultiply(rollQuatOut);
  }

  if (Math.abs(camera.fov - fov) > 0.2) {
    camera.fov = THREE.MathUtils.clamp(fov, 16, 85);
    camera.updateProjectionMatrix();
  }

  return true;
}
