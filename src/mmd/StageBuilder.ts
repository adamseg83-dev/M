import * as THREE from 'three';
import { Reflector } from 'three/examples/jsm/objects/Reflector.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { OBJLoader } from 'three/examples/jsm/loaders/OBJLoader.js';
import {
  CrowdSilhouetteConfig,
  LoadedMMDModel,
  ModularAccentMetal,
  ModularCeilingStyle,
  ModularParticleMotion,
  ModularStageVariant,
  ModularTrimStyle,
  ModularWallStyle,
  ParsedVMD,
  PMXMaterialMeta,
  PMXMorphDef,
  PMXUVMorphOffset,
  StageAdvancedConfig,
  StageAutoLuminousConfig,
  StageFloorReflectionConfig,
  StageFloorShape,
  StageFloorType,
  StageParticleType,
  StagePropTransformConfig,
  VMDBoneKeyframe,
  VMDMorphKeyframe,
} from '../types';
import {
  ALL_STAGE_THEMES,
  DEFAULT_STAGE_AUTO_LUMINOUS_CONFIG,
  DEFAULT_STAGE_FLOOR_REFLECTION_CONFIG,
  DEFAULT_STAGE_PROP_CONFIG,
} from './StageThemes';
import {
  createFlutedWallPBR,
  createOpticalBokehTexture,
  getSharedRealisticFloorPBR,
  createSilkPetalTexture,
  createSoftStarGlintTexture,
  ProceduralPBRSet,
  RealisticFloorFinishId,
} from './RealisticStagePBR';
import { parsePMXOrPMD } from './PMXParser';
import { parseDirectXStage } from './DirectXLoader';
import { evalMmdBezier } from './VMDParser';
import {
  applyStageMaterialColorState,
  createGlobalShaderUniforms,
  createStageShaderUniforms,
  srgbToLinearChannel,
  StageMaterialLocalUniforms,
  StageShaderUniforms,
  syncStageShaderUniforms,
  upgradeObjectForStageAutoLuminous,
} from './ShaderLibrary';
import type { ImportedStageAsset } from './AssetImporter';

const _tmpColorA = new THREE.Color();
const _tmpColorB = new THREE.Color();
const _tmpFloorColor = new THREE.Color();
const _tmpFogColor = new THREE.Color();
const _stgPosA = new THREE.Vector3();
const _stgPosB = new THREE.Vector3();
const _stgQuatA = new THREE.Quaternion();
const _stgQuatB = new THREE.Quaternion();
const _stgMorphQuat = new THREE.Quaternion();
const _proxyBoxTmp = new THREE.Box3();
const _proxyPosTmp = new THREE.Vector3();
const _propBoxTmp = new THREE.Box3();
const _propCenterTmp = new THREE.Vector3();
const _propSizeTmp = new THREE.Vector3();
const _propCamPos = new THREE.Vector3();
const _propWorldPos = new THREE.Vector3();
const _propLookMat = new THREE.Matrix4();
const _propQuat = new THREE.Quaternion();
const _propQuatOffset = new THREE.Quaternion();
const _propEuler = new THREE.Euler(0, 0, 0, 'YXZ');
const _propUp = new THREE.Vector3(0, 1, 0);
const _propTmpA = new THREE.Vector3();
const _propTmpB = new THREE.Vector3();
const _propTmpC = new THREE.Vector3();
const _propEdge1 = new THREE.Vector3();
const _propEdge2 = new THREE.Vector3();
const _propFaceNorm = new THREE.Vector3();
const _stgGrantDeltaQ = new THREE.Quaternion();
const _stgGrantLerpQ = new THREE.Quaternion();
const _stgGrantAxis = new THREE.Vector3();
const _stgPreGrantQuats: THREE.Quaternion[] = [];

export interface StagePropInfo {
  id: string;
  name: string;
  kind: 'companion' | 'billboard_submesh';
  sourceKind?: string;
  autoRepairedCeiling: boolean;
  originalMaxDim: number;
  originalCenterY: number;
  originalMinY: number;
  originalMaxY: number;
  autoElevY: number;
  autoScale: number;
  stageMaxY: number;
  stageHorizSpan: number;
}

interface StagePropRuntime {
  id: string;
  name: string;
  kind: 'companion' | 'billboard_submesh';
  sourceKind?: string;
  pivot: THREE.Group;
  basePos: THREE.Vector3;
  baseQuat: THREE.Quaternion;
  baseScale: THREE.Vector3;
  appliedDirty: boolean;
  autoElevY: number;
  autoScale: number;
  autoRepairedCeiling: boolean;
  originalMaxDim: number;
  originalCenterY: number;
  originalMinY: number;
  originalMaxY: number;
  stageMaxY: number;
  stageHorizSpan: number;
  materials: THREE.Material[];
  baseOpacities: number[];
  baseTransparents: boolean[];
  baseSides: THREE.Side[];
}

const STAGE_STRUCTURAL_IGNORE_RE =
  /floor|ground|wall|ceiling|sky|dome|stage|base|platform|stair|step|bed|rug|carpet|mirror|dummy|workingfloor|床|地面|壁|天井|空|ステージ|鏡/i;

const STAGE_PROXY_MIRROR_FILE_RE =
  /^(?:working[_ -]?floor.*|mirror(?:[_ -]?(?:al|x|dx|s|m|0?\d+|plane|quad|panel))?|reflect[_ -]?floor.*|floor[_ -]?mirror.*|床鏡.*|鏡面.*|反射床.*|作業床.*)$/i;
const STAGE_PROXY_MME_FILE_RE =
  /^(?:autoluminous.*|al\d+|al_.*|diffusion.*|excellentshadow.*|svssao.*|hgsao.*|xdof.*|powerdof.*|ikbokeh.*|iksunshaft.*|iklensghost.*|ikpolish.*|o_ssao.*|o_selfoverlay.*|o_diffusion.*|o_likehdr.*|o_bleachbypass.*|o_tonemap.*|cheaplens.*|postmovie.*|postrimlighting.*|posthatching.*|motionblur.*|kirakira.*|worldsnow.*|snowcovor.*|lightbloom.*|objectluminous.*|screentex.*|ray[-_ ]?controller.*|ray[-_ ]?mmd.*|shadowdummy.*|cameraframe.*|(?:.*[_-])?dummy(?:[_-]?(?:\d+|box|plane|mesh|floor|pos|bone))?|(?:.*[_-])?controller(?:[_-]?\d+)?|ダミー.*|カメラ枠.*|影ダミー.*|コントローラ.*)$/i;
const STAGE_MIRROR_BALL_EXCLUDE_RE = /mirror[_ -]?ball|ミラーボール/i;
const STAGE_MIRROR_MAT_NAME_RE =
  /working[_ -]?floor|reflect[_ -]?floor|floor[_ -]?mirror|mirror|鏡|ミラー|床鏡|作業床|反射床/i;
const STAGE_DUMMY_MAT_NAME_RE =
  /(?:^|[_-])dummy(?:[_-]?(?:\d+|box|plane|mesh|floor|pos|bone))?$|shadowdummy|cameraframe|effectbox|guideline|collision|collider|ダミー|当たり判定|カメラ枠|影ダミー|非表示/i;
const STAGE_KEEP_FLOOR_MAT_RE =
  /floor|stage|ground|tile|rug|carpet|platform|床|ステージ|地面|舞台/i;
const STAGE_SKYDOME_FILE_RE =
  /(?:skydome|sky[_ -]?dome|skybox|スカイドーム)/i;
const STAGE_SKYDOME_MAT_RE =
  /^(?:sky|skydome|dome|skybox|空|スカイドーム|遠景|背景空)$/i;

function stripStem(name: string): string {
  const base = (name.replace(/\\+/g, '/').split('/').pop() || '').normalize('NFKC');
  return base.replace(/\.[^.]+$/, '').trim();
}

const WORKING_FLOOR_REFLECTOR_SHADER = {
  name: 'WorkingFloorReflectorShader',
  uniforms: {
    color: { value: new THREE.Color(0xffffff) },
    tDiffuse: { value: null as THREE.Texture | null },
    textureMatrix: { value: new THREE.Matrix4() },
    uOpacity: { value: 0.36 },
    uFresnelPower: { value: 1.35 },
    uHeightFade: { value: 1.65 },
    uBlurRadius: { value: 0.65 },
    uBrightness: { value: 1.05 },
    uSaturation: { value: 1.05 },
    uRadius: { value: 12.0 },
    uEdgeFeather: { value: 0.24 },
    uTexelSize: { value: new THREE.Vector2(1 / 256, 1 / 256) },
    uFocusXZ: { value: new THREE.Vector2(0, 0) },
    uSingleTapBlur: { value: 0.0 },
  },
  vertexShader: /* glsl */ `
    uniform mat4 textureMatrix;
    varying vec4 vUv;
    varying vec3 vWorldPos;
    varying vec2 vLocalPos;

    #include <common>
    #include <logdepthbuf_pars_vertex>

    void main() {
      vUv = textureMatrix * vec4(position, 1.0);
      vec4 wp = modelMatrix * vec4(position, 1.0);
      vWorldPos = wp.xyz;
      vLocalPos = position.xy;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      #include <logdepthbuf_vertex>
    }
  `,
  fragmentShader: /* glsl */ `
    precision mediump float;
    uniform vec3 color;
    uniform sampler2D tDiffuse;
    uniform float uOpacity;
    uniform float uFresnelPower;
    uniform float uHeightFade;
    uniform float uBlurRadius;
    uniform float uBrightness;
    uniform float uSaturation;
    uniform float uRadius;
    uniform float uEdgeFeather;
    uniform vec2 uTexelSize;
    uniform vec2 uFocusXZ;
    uniform float uSingleTapBlur;

    varying vec4 vUv;
    varying vec3 vWorldPos;
    varying vec2 vLocalPos;

    #include <logdepthbuf_pars_fragment>

    void main() {
      #include <logdepthbuf_fragment>
      if (vUv.w <= 0.0001) discard;

      float radial = length(vLocalPos);
      float featherStart = max(0.0, 1.0 - clamp(uEdgeFeather, 0.02, 0.95));
      float edgeMask = 1.0 - smoothstep(featherStart, 1.0, radial);

      vec4 refl = vec4(0.0);
      if (edgeMask > 0.002) {
        vec2 projUv = vUv.xy / max(0.0001, vUv.w);
        float mipBias = clamp(uBlurRadius * 1.25, 0.0, 2.5);
        if (uBlurRadius > 0.04 && uSingleTapBlur < 0.5) {
          // 4-tap diamond bilinear kernel with mipBias - silky smooth liquid gloss without blocky pixels
          vec2 offX = vec2(uTexelSize.x * uBlurRadius * 1.25, 0.0);
          vec2 offY = vec2(0.0, uTexelSize.y * uBlurRadius * 1.25);
          vec4 s0 = texture2D(tDiffuse, clamp(projUv - offX, 0.001, 0.999), mipBias);
          vec4 s1 = texture2D(tDiffuse, clamp(projUv + offX, 0.001, 0.999), mipBias);
          vec4 s2 = texture2D(tDiffuse, clamp(projUv - offY, 0.001, 0.999), mipBias);
          vec4 s3 = texture2D(tDiffuse, clamp(projUv + offY, 0.001, 0.999), mipBias);
          refl = (s0 + s1 + s2 + s3) * 0.25;
        } else {
          // Hardware trilinear mipmap smoothing eliminates pixelation in 1 texture fetch
          refl = texture2D(tDiffuse, clamp(projUv, 0.001, 0.999), uBlurRadius > 0.02 ? mipBias : 0.0);
        }
      }

      vec3 viewDir = normalize(cameraPosition - vWorldPos);
      float ndotv = clamp(abs(viewDir.y), 0.0, 1.0);
      float fresnel = uFresnelPower > 0.01
        ? mix(0.62, 1.0, pow(max(0.0, 1.0 - ndotv), uFresnelPower))
        : 1.0;

      float distFocus = length(vWorldPos.xz - uFocusXZ);
      float heightAtten = mix(0.52, 1.0, exp2(-distFocus * 1.442695 / max(0.4, uHeightFade * 2.8)));

      float luma = dot(refl.rgb, vec3(0.2126, 0.7152, 0.0722));
      vec3 satCol = max(vec3(0.0), mix(vec3(luma), refl.rgb, uSaturation));
      vec3 outRgb = satCol * color * uBrightness;

      float outAlpha = clamp(uOpacity * edgeMask * fresnel * heightAtten, 0.0, 0.96);

      gl_FragColor = vec4(outRgb, outAlpha);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }
  `,
};

const WALL_MIRROR_REFLECTOR_SHADER = {
  name: 'WallMirrorReflectorShader',
  uniforms: {
    color: { value: new THREE.Color(0xdde8f8) },
    tDiffuse: { value: null as THREE.Texture | null },
    textureMatrix: { value: new THREE.Matrix4() },
    uBrightness: { value: 1.05 },
    uSaturation: { value: 1.06 },
    uFresnelStrength: { value: 0.25 },
    uTexelSize: { value: new THREE.Vector2(1 / 256, 1 / 256) },
  },
  vertexShader: /* glsl */ `
    uniform mat4 textureMatrix;
    varying vec4 vUv;
    varying vec3 vWorldPos;
    varying vec3 vWorldNormal;

    #include <common>
    #include <logdepthbuf_pars_vertex>

    void main() {
      vUv = textureMatrix * vec4(position, 1.0);
      vec4 wp = modelMatrix * vec4(position, 1.0);
      vWorldPos = wp.xyz;
      vWorldNormal = normalize(mat3(modelMatrix) * normal);
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      #include <logdepthbuf_vertex>
    }
  `,
  fragmentShader: /* glsl */ `
    precision mediump float;
    uniform vec3 color;
    uniform sampler2D tDiffuse;
    uniform float uBrightness;
    uniform float uSaturation;
    uniform float uFresnelStrength;
    uniform vec2 uTexelSize;

    varying vec4 vUv;
    varying vec3 vWorldPos;
    varying vec3 vWorldNormal;

    #include <logdepthbuf_pars_fragment>

    void main() {
      #include <logdepthbuf_fragment>
      vec4 baseSample = texture2DProj(tDiffuse, vUv);
      vec3 refl = baseSample.rgb;

      float luma = dot(refl, vec3(0.2126, 0.7152, 0.0722));
      refl = mix(vec3(luma), refl, uSaturation) * uBrightness * color;

      vec3 viewDir = normalize(cameraPosition - vWorldPos);
      float ndv = clamp(abs(dot(normalize(vWorldNormal), viewDir)), 0.0, 1.0);
      float fresnel = pow(1.0 - ndv, 2.2) * uFresnelStrength;
      vec3 glassCol = mix(refl, vec3(0.78, 0.88, 1.0), clamp(fresnel * 0.45, 0.0, 0.35));

      gl_FragColor = vec4(glassCol, 0.94);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }
  `,
};

function getAccentMetalHex(metal: ModularAccentMetal): { hex: number; metalness: number; roughness: number } {
  if (metal === 'champagne_gold') return { hex: 0xdcc093, metalness: 0.90, roughness: 0.24 };
  if (metal === 'rose_gold') return { hex: 0xdfb2a7, metalness: 0.88, roughness: 0.25 };
  if (metal === 'obsidian') return { hex: 0x2a2d36, metalness: 0.78, roughness: 0.30 };
  return { hex: 0xd2d7e0, metalness: 0.92, roughness: 0.22 }; // silver
}

function createFloorTypeTexture(type: StageFloorType): THREE.CanvasTexture {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;

  if (type === 'office') {
    ctx.fillStyle = '#3c424d';
    ctx.fillRect(0, 0, size, size);
    // Subtle woven office carpet tiles
    ctx.strokeStyle = 'rgba(255,255,255,0.06)';
    ctx.lineWidth = 2;
    for (let i = 0; i <= size; i += 64) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i, size);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, i);
      ctx.lineTo(size, i);
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(255,255,255,0.04)';
    for (let y = 0; y < size; y += 8) {
      for (let x = (y % 16 === 0 ? 0 : 4); x < size; x += 8) {
        ctx.fillRect(x, y, 2, 2);
      }
    }
  } else if (type === 'mosaic') {
    const tile = 32;
    for (let y = 0; y < size; y += tile) {
      for (let x = 0; x < size; x += tile) {
        const idx = ((x / tile) + (y / tile)) % 4;
        ctx.fillStyle =
          idx === 0 ? '#dbe4f0' : idx === 1 ? '#94a3b8' : idx === 2 ? '#64748b' : '#cbd5e1';
        ctx.fillRect(x + 1, y + 1, tile - 2, tile - 2);
      }
    }
    ctx.strokeStyle = 'rgba(15,23,42,0.45)';
    ctx.lineWidth = 2;
    for (let i = 0; i <= size; i += tile) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i, size);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, i);
      ctx.lineTo(size, i);
      ctx.stroke();
    }
  } else if (type === 'white') {
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(0, 0, size, size);
    ctx.strokeStyle = 'rgba(148,163,184,0.28)';
    ctx.lineWidth = 2;
    for (let i = 0; i <= size; i += 64) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i, size);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, i);
      ctx.lineTo(size, i);
      ctx.stroke();
    }
  } else if (type === 'mirror') {
    const grad = ctx.createLinearGradient(0, 0, size, size);
    grad.addColorStop(0, '#1e293b');
    grad.addColorStop(0.5, '#334155');
    grad.addColorStop(1, '#0f172a');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  } else {
    // 'grid'
    ctx.fillStyle = '#182032';
    ctx.fillRect(0, 0, size, size);
    ctx.strokeStyle = 'rgba(24,255,255,0.25)';
    ctx.lineWidth = 2;
    ctx.strokeRect(1, 1, size - 2, size - 2);
    ctx.strokeStyle = 'rgba(24,255,255,0.10)';
    ctx.lineWidth = 1;
    for (let i = 32; i < size; i += 32) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i, size);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, i);
      ctx.lineTo(size, i);
      ctx.stroke();
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(6, 6);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createParticleTexture(type: StageParticleType): THREE.CanvasTexture {
  const s = 128;
  const c = document.createElement('canvas');
  c.width = s;
  c.height = s;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, s, s);
  ctx.translate(s / 2, s / 2);

  const glow = ctx.createRadialGradient(0, 0, 2, 0, 0, s * 0.48);
  glow.addColorStop(0, 'rgba(255,255,255,0.95)');
  glow.addColorStop(0.35, 'rgba(255,255,255,0.45)');
  glow.addColorStop(1, 'rgba(255,255,255,0)');

  if (type === 'love') {
    ctx.fillStyle = glow;
    ctx.fillRect(-s / 2, -s / 2, s, s);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(0, 26);
    ctx.bezierCurveTo(-42, -2, -38, -38, -14, -34);
    ctx.bezierCurveTo(-4, -32, 0, -20, 0, -14);
    ctx.bezierCurveTo(0, -20, 4, -32, 14, -34);
    ctx.bezierCurveTo(38, -38, 42, -2, 0, 26);
    ctx.fill();
  } else if (type === 'sakura') {
    ctx.fillStyle = glow;
    ctx.fillRect(-s / 2, -s / 2, s, s);
    ctx.fillStyle = '#ffffff';
    for (let k = 0; k < 5; k++) {
      ctx.save();
      ctx.rotate((k * Math.PI * 2) / 5);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.bezierCurveTo(-14, -18, -12, -38, 0, -40);
      ctx.bezierCurveTo(12, -38, 14, -18, 0, 0);
      ctx.fill();
      ctx.restore();
    }
  } else if (type === 'ice') {
    ctx.strokeStyle = '#ffffff';
    ctx.lineCap = 'round';
    ctx.lineWidth = 4;
    for (let k = 0; k < 6; k++) {
      ctx.save();
      ctx.rotate((k * Math.PI) / 3);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(0, -42);
      ctx.moveTo(0, -24);
      ctx.lineTo(-10, -32);
      ctx.moveTo(0, -24);
      ctx.lineTo(10, -32);
      ctx.stroke();
      ctx.restore();
    }
  } else if (type === 'fire') {
    const flame = ctx.createRadialGradient(0, 10, 4, 0, 0, 44);
    flame.addColorStop(0, 'rgba(255,255,255,1)');
    flame.addColorStop(0.5, 'rgba(255,230,190,0.78)');
    flame.addColorStop(1, 'rgba(255,150,80,0)');
    ctx.fillStyle = flame;
    ctx.beginPath();
    ctx.moveTo(0, -44);
    ctx.bezierCurveTo(26, -12, 28, 22, 0, 38);
    ctx.bezierCurveTo(-28, 22, -26, -12, 0, -44);
    ctx.fill();
  } else if (type === 'star') {
    ctx.fillStyle = glow;
    ctx.fillRect(-s / 2, -s / 2, s, s);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    for (let k = 0; k < 8; k++) {
      const ang = (k * Math.PI) / 4;
      const r = k % 2 === 0 ? 42 : 13;
      const x = Math.cos(ang) * r;
      const y = Math.sin(ang) * r;
      if (k === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fill();
  } else if (type === 'bubble') {
    ctx.strokeStyle = 'rgba(255,255,255,0.92)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(0, 0, 34, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.45)';
    ctx.beginPath();
    ctx.arc(-12, -12, 8, 0, Math.PI * 2);
    ctx.fill();
  } else {
    // 'ember'
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(0, 0, 36, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(0, -24);
    ctx.lineTo(14, 0);
    ctx.lineTo(0, 24);
    ctx.lineTo(-14, 0);
    ctx.closePath();
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function getPolygonSides(shape: StageFloorShape): number {
  if (shape === 'triangle') return 3;
  if (shape === 'square') return 4;
  if (shape === 'hexagon') return 6;
  if (shape === 'octagon') return 8;
  return 80; // smooth gallery circle
}

function buildFloorGeometry(shape: StageFloorShape, radius: number): THREE.BufferGeometry {
  const sides = getPolygonSides(shape);
  const geo = new THREE.CircleGeometry(radius, sides);
  if (shape === 'square') {
    geo.rotateZ(Math.PI / 4);
  }
  return geo;
}

export interface StageWorldBounds {
  min: THREE.Vector3;
  max: THREE.Vector3;
  center: THREE.Vector3;
  horizRadius: number;
  hasEnclosedWalls?: boolean;
  hasEnclosedCeiling?: boolean;
}

export class StageBuilder {
  stageGroup = new THREE.Group();
  floorGroup = new THREE.Group();
  wallsGroup = new THREE.Group();
  ceilingGroup = new THREE.Group();
  variantDecorGroup = new THREE.Group();
  importedStageGroup = new THREE.Group();
  stageReflectorGroup = new THREE.Group();

  floorMesh: THREE.Mesh;
  private stageReflector: Reflector | null = null;
  private wallReflectors: Reflector[] = [];
  private readonly _wallPosTmp = new THREE.Vector3();
  private readonly _wallNormTmp = new THREE.Vector3();
  private readonly _wallCamDeltaTmp = new THREE.Vector3();
  private readonly _wallCamFwdTmp = new THREE.Vector3();
  private stageReflectorUniforms: typeof WORKING_FLOOR_REFLECTOR_SHADER.uniforms | null = null;
  private lastReflTexW = 0;
  private lastReflTexH = 0;
  private reflHalfRate = true;
  private reflStrictThrottle = false;
  private reflFrameSkip = 2;
  private reflForceNext = true;
  private reflActive = false;
  private reflFrameCounter = 0;
  private reflBeforeRenderHook: (() => void) | null = null;
  private reflAfterRenderHook: (() => void) | null = null;
  private reflLastCamMat = new THREE.Matrix4();
  private reflHasCamMat = false;
  private lastReflState: {
    texW: number;
    texH: number;
    hasImported: boolean;
    stageMode: string;
    kawaiiBackdrop: string;
    floorSize: number;
    kawaiiScale: number;
    baseScale: number;
    appliedScale: number;
    stagePosY: number;
    stageOffsetY: number;
    autoMatch: boolean;
    floorOffsetY: number;
    targetY: number;
    radius: number;
    opacity: number;
    fresnelPower: number;
    heightFade: number;
    blurRadius: number;
    tintColor: string;
    brightness: number;
    saturation: number;
    edgeFeather: number;
    singleTapBlur: boolean;
  } | null = null;
  private grooveFogMesh: THREE.Mesh;
  private grooveFogUniforms: {
    uTime: { value: number };
    uDensity: { value: number };
    uColorA: { value: THREE.Color };
    uColorB: { value: THREE.Color };
  };
  private outlineLines: THREE.LineSegments[] = [];
  private haloLines: THREE.LineSegments[] = [];
  private outlineMaterial: THREE.LineBasicMaterial;
  private haloMaterial: THREE.LineBasicMaterial;

  private variantPrimaryMats: THREE.MeshBasicMaterial[] = [];
  private variantSecondaryMats: THREE.MeshBasicMaterial[] = [];
  private variantBodyMats: THREE.MeshStandardMaterial[] = [];
  private variantMetalMats: THREE.MeshStandardMaterial[] = [];
  private variantAnimatedItems: {
    obj: THREE.Object3D;
    kind: 'spin_y' | 'halo_a' | 'halo_b' | 'crystal';
    baseY: number;
    phase: number;
  }[] = [];

  private floorTextures = new Map<StageFloorType, THREE.CanvasTexture>();
  private floorPBRCache = new Map<RealisticFloorFinishId, ProceduralPBRSet>();
  private flutedWallPBR: ProceduralPBRSet | null = null;
  private studioEnvMap: THREE.Texture | null = null;
  private opticalBokehTex: THREE.CanvasTexture | null = null;
  private opticalStarTex: THREE.CanvasTexture | null = null;
  private opticalPetalTex: THREE.CanvasTexture | null = null;
  private plinthGroup = new THREE.Group();
  private plinthMesh: THREE.Mesh | null = null;
  private plinthTrimMesh: THREE.Mesh | null = null;
  private particleTextures = new Map<StageParticleType, THREE.CanvasTexture>();
  private particlePoints: THREE.Points;
  private particleGeometry: THREE.BufferGeometry;
  private particleMaterial: THREE.PointsMaterial;
  private particlePositions = new Float32Array(240 * 3);
  private particleSpeeds = new Float32Array(240);
  private particlePhases = new Float32Array(240);
  private particleColors = new Float32Array(240 * 3);
  private activeParticleCount = 96;
  private frameParity = 0;

  private currentVariant: ModularStageVariant = 'classic_room';
  private currentShape: StageFloorShape = 'circle';
  private currentSize = 10.5;
  private currentWallHeight = 5.0;
  private currentCeilingHeight = 5.4;
  private currentReflective = 0.2;
  private currentFloorType: StageFloorType = 'marble';
  private currentWallStyle: ModularWallStyle = 'fluted_panels';
  private currentCeilingStyle: ModularCeilingStyle = 'canopy_oculus';
  private currentTrimStyle: ModularTrimStyle = 'minimal_hairline';
  private currentAccentMetal: ModularAccentMetal = 'champagne_gold';
  private currentPlinthEnabled = true;
  private currentPlinthRadius = 2.0;
  private currentPlinthHeight = 0.08;

  private isSoftwareGl: boolean;
  private isMobileDevice: boolean;

  readonly stageUniforms: StageShaderUniforms = createStageShaderUniforms();
  private importedStageObj: THREE.Object3D | null = null;
  private importedStageModel: LoadedMMDModel | null = null;
  private importedStageExtraModels: LoadedMMDModel[] = [];
  private importedStageVMD: ParsedVMD | null = null;
  private importedStageBaseScale = 1.0;
  private lastAppliedStageScale = 1.0;
  private importedStageBasePos = new THREE.Vector3();
  private importedStageLocalBox = new THREE.Box3();
  private importedStageWorldBounds: StageWorldBounds = {
    min: new THREE.Vector3(),
    max: new THREE.Vector3(),
    center: new THREE.Vector3(),
    horizRadius: 5,
    hasEnclosedWalls: false,
    hasEnclosedCeiling: false,
  };
  private importedStageHasEnclosedWalls = false;
  private importedStageHasEnclosedCeiling = false;
  private importedStageKind: ImportedStageAsset['kind'] | null = null;
  private importedStageMorphOverrides = new Map<string, number>();
  private importedStageMorphWeights = new Float32Array(256);
  private importedStageBoneRestPos: THREE.Vector3[] = [];
  private importedStageBoneRestQuat: THREE.Quaternion[] = [];
  private importedStageMaterialList: THREE.Material[] = [];
  private importedStageBaseUV: Float32Array | null = null;
  private importedStageUVDirty = false;
  private importedHasALMaterials = false;
  private importedHasNeonHintMaterials = false;
  private importedDetectedMirrorProxy = false;
  private importedMirrorLocalY: number | null = null;
  private importedDetectedFloorY: number | null = null;
  private hideMirrorProxyQuads = true;
  private lastHideMirrorProxyQuads: boolean | null = null;
  private lastStageDoubleSided: boolean | null = null;
  private importedPartCount = 0;
  private lastAppliedStageOffsetY = NaN;
  private lastAppliedStageScaleCheck = NaN;
  private lastStageReceiveShadow: boolean | null = null;
  private importedStageNeedsAnimReset = true;
  private importedStageProps: StagePropRuntime[] = [];
  private activeStagePropId: string | null = null;
  private lastOLTargetSig = '';
  private importedExtraBoneRestPos: THREE.Vector3[][] = [];
  private importedExtraBoneRestQuat: THREE.Quaternion[][] = [];
  private compiledStageBoneTracks: { boneIndex: number; kfs: VMDBoneKeyframe[] }[] = [];
  private compiledStageExtraBoneTracks: { modelIndex: number; boneIndex: number; kfs: VMDBoneKeyframe[] }[][] = [];
  private compiledStageMorphTracks: { morphIndex: number; kfs: VMDMorphKeyframe[] }[] = [];
  private smartFrustumCulling = false;
  private mirrorSingleTapBlur = false;
  private mirrorHideParticlesAndFx = false;

  private stageBVH: {
    triCount: number;
    verts: Float32Array;
    normalY: Float32Array;
    triMatIdx: Int32Array;
    triOrder: Int32Array;
    nodeBounds: Float32Array;
    nodeLeftOrFirst: Int32Array;
    nodeRight: Int32Array;
    nodeTriCount: Int32Array;
    nodeCount: number;
  } | null = null;
  private readonly bvhStack = new Int32Array(64);

  private readonly stairRaycaster = new THREE.Raycaster();
  private readonly stairRayOrigin = new THREE.Vector3();
  private readonly stairRayDown = new THREE.Vector3(0, -1, 0);
  private readonly stairRayHits: THREE.Intersection[] = [];
  private readonly stairNormalMat = new THREE.Matrix3();
  private readonly stairWorldNormal = new THREE.Vector3();

  constructor(isSoftwareGl: boolean, isMobileDevice = false) {
    this.isSoftwareGl = isSoftwareGl;
    this.isMobileDevice = isMobileDevice;
    this.stageGroup.name = 'AdvancedStageRoot';

    this.outlineMaterial = new THREE.LineBasicMaterial({
      color: 0x18ffff,
      transparent: true,
      opacity: 0.95,
    });

    this.haloMaterial = new THREE.LineBasicMaterial({
      color: 0x18ffff,
      transparent: true,
      opacity: 0.45,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    const floorGeo = buildFloorGeometry('circle', 5.75);
    const floorMat = new THREE.MeshStandardMaterial({
      color: 0xf2eee9,
      roughness: 0.24,
      metalness: 0.12,
      envMapIntensity: 0.95,
    });
    this.floorMesh = new THREE.Mesh(floorGeo, floorMat);
    this.floorMesh.rotation.x = -Math.PI / 2;
    this.floorMesh.receiveShadow = !isSoftwareGl;
    this.floorGroup.add(this.floorMesh);

    this.grooveFogUniforms = {
      uTime: { value: 0 },
      uDensity: { value: 0.42 },
      uColorA: { value: new THREE.Color(0xe6c28b) },
      uColorB: { value: new THREE.Color(0xf5ebe0) },
    };

    const fogMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: this.grooveFogUniforms,
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        precision mediump float;
        uniform float uTime;
        uniform float uDensity;
        uniform vec3 uColorA;
        uniform vec3 uColorB;
        varying vec2 vUv;
        void main() {
          vec2 p = (vUv - 0.5) * 2.0;
          float r2 = dot(p, p);
          float edge = 1.0 - smoothstep(0.18, 0.94, r2);
          float w1 = sin(p.x * 2.8 + uTime * 0.35 + p.y * 1.2);
          float w2 = cos(p.y * 3.1 - uTime * 0.28 - p.x * 1.1);
          float groove = clamp(0.5 + 0.25 * (w1 + w2), 0.0, 1.0);
          float mist = (groove * groove * 0.65 + groove * 0.35) * edge;
          vec3 col = mix(uColorA, uColorB, 0.5 + 0.5 * sin(uTime * 0.22 + p.x * 1.8 - p.y * 1.4));
          float alpha = clamp(mist * 0.24 * uDensity, 0.0, 0.42);
          gl_FragColor = vec4(col * alpha, alpha);
        }
      `,
    });
    this.grooveFogMesh = new THREE.Mesh(new THREE.PlaneGeometry(11.5, 11.5), fogMat);
    this.grooveFogMesh.rotation.x = -Math.PI / 2;
    this.grooveFogMesh.position.y = 0.012;
    this.stageGroup.add(this.grooveFogMesh);

    // Pooled smooth optical atmospheric particle system (up to 240 motes/petals/glints)
    this.opticalBokehTex = createOpticalBokehTexture();
    this.opticalStarTex = createSoftStarGlintTexture();
    this.opticalPetalTex = createSilkPetalTexture();

    this.particleGeometry = new THREE.BufferGeometry();
    for (let i = 0; i < 240; i++) {
      this.particlePositions[i * 3] = (Math.random() - 0.5) * 9.0;
      this.particlePositions[i * 3 + 1] = Math.random() * 4.6;
      this.particlePositions[i * 3 + 2] = (Math.random() - 0.5) * 9.0;
      this.particleSpeeds[i] = 0.45 + Math.random() * 0.55;
      this.particlePhases[i] = Math.random() * Math.PI * 2;
      this.particleColors[i * 3] = 1;
      this.particleColors[i * 3 + 1] = 1;
      this.particleColors[i * 3 + 2] = 1;
    }
    this.particleGeometry.setAttribute('position', new THREE.BufferAttribute(this.particlePositions, 3));
    this.particleGeometry.setAttribute('color', new THREE.BufferAttribute(this.particleColors, 3));
    this.particleGeometry.setDrawRange(0, 64);

    this.particleMaterial = new THREE.PointsMaterial({
      size: 0.16,
      map: this.opticalStarTex,
      transparent: true,
      alphaTest: 0.02,
      opacity: 0.80,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexColors: true,
    });
    this.particlePoints = new THREE.Points(this.particleGeometry, this.particleMaterial);
    this.particlePoints.frustumCulled = false;

    this.stageGroup.add(this.floorGroup);
    this.stageGroup.add(this.plinthGroup);
    this.stageGroup.add(this.wallsGroup);
    this.stageGroup.add(this.ceilingGroup);
    this.stageGroup.add(this.variantDecorGroup);
    this.stageGroup.add(this.particlePoints);
    // NOTE: importedStageGroup and stageReflectorGroup are mounted directly in scene by MMDStageEngine so Kawaii360 mode cannot hide them.
    this.importedStageGroup.name = 'ImportedStageRoot';
    this.stageReflectorGroup.name = 'StageReflectorRoot';

    this.rebuildStageMeshes('circle', 10.5, 5.0, 5.4, 'marble', 0.2, 'classic_room');
  }

  setStudioEnvMap(envMap: THREE.Texture | null) {
    this.studioEnvMap = envMap;
    const fMat = this.floorMesh.material as THREE.MeshStandardMaterial;
    if (fMat.isMeshStandardMaterial) {
      fMat.envMap = envMap;
      fMat.needsUpdate = true;
    }
    this.wallsGroup.traverse((n) => {
      const m = (n as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined;
      if (m?.isMeshStandardMaterial) {
        m.envMap = envMap;
        m.needsUpdate = true;
      }
    });
    this.ceilingGroup.traverse((n) => {
      const m = (n as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined;
      if (m?.isMeshStandardMaterial) {
        m.envMap = envMap;
        m.needsUpdate = true;
      }
    });
    this.plinthGroup.traverse((n) => {
      const m = (n as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined;
      if (m?.isMeshStandardMaterial) {
        m.envMap = envMap;
        m.needsUpdate = true;
      }
    });
    this.variantBodyMats.forEach((m) => {
      m.envMap = envMap;
      m.needsUpdate = true;
    });
    this.variantMetalMats.forEach((m) => {
      m.envMap = envMap;
      m.needsUpdate = true;
    });
  }

  private getFloorPBR(type: StageFloorType): ProceduralPBRSet {
    const key: RealisticFloorFinishId = type;
    const isMob = typeof window !== 'undefined' && (window.innerWidth < 820 || /Android|Mobile|Mali|Helio/i.test(navigator.userAgent));
    const aniso = isMob ? 1 : 4;
    let set = this.floorPBRCache.get(key);
    if (!set) {
      set = getSharedRealisticFloorPBR(key, 1024, 4.0, aniso);
      this.floorPBRCache.set(key, set);
    }
    return set;
  }

  private getFlutedWallPBR(repeatX: number): ProceduralPBRSet {
    if (!this.flutedWallPBR) {
      const isMob = typeof window !== 'undefined' && (window.innerWidth < 820 || /Android|Mobile|Mali|Helio/i.test(navigator.userAgent));
      this.flutedWallPBR = createFlutedWallPBR(512, repeatX, isMob ? 1 : 4);
    } else {
      this.flutedWallPBR.map.repeat.set(repeatX, 1);
      this.flutedWallPBR.roughnessMap.repeat.set(repeatX, 1);
      this.flutedWallPBR.bumpMap.repeat.set(repeatX, 1);
      this.flutedWallPBR.normalMap.repeat.set(repeatX, 1);
    }
    return this.flutedWallPBR;
  }

  private getFloorTexture(type: StageFloorType): THREE.CanvasTexture {
    let tex = this.floorTextures.get(type);
    if (!tex) {
      tex = createFloorTypeTexture(type);
      this.floorTextures.set(type, tex);
    }
    return tex;
  }

  private getParticleTexture(type: StageParticleType): THREE.CanvasTexture {
    let tex = this.particleTextures.get(type);
    if (!tex) {
      tex = createParticleTexture(type);
      this.particleTextures.set(type, tex);
    }
    return tex;
  }

  private disposeVariantDecor() {
    while (this.variantDecorGroup.children.length > 0) {
      const ch = this.variantDecorGroup.children[0];
      this.variantDecorGroup.remove(ch);
      ch.traverse((node) => {
        const mesh = node as THREE.Mesh;
        if (mesh.geometry) mesh.geometry.dispose();
        if (mesh.material) {
          const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
          mats.forEach((m) => {
            if (m !== this.outlineMaterial && m !== this.haloMaterial) {
              m.dispose();
            }
          });
        }
      });
    }
    this.variantPrimaryMats = [];
    this.variantSecondaryMats = [];
    this.variantBodyMats = [];
    this.variantMetalMats = [];
    this.variantAnimatedItems = [];
  }

  private rebuildVariantDecor(
    variant: ModularStageVariant,
    shape: StageFloorShape,
    radius: number,
    wallHeight: number,
    ceilingHeight: number,
    accentMetal: ModularAccentMetal = this.currentAccentMetal,
    trimStyle: ModularTrimStyle = this.currentTrimStyle
  ) {
    this.disposeVariantDecor();
    this.currentVariant = variant;
    if (variant === 'classic_room') return;

    const metalSpec = getAccentMetalHex(accentMetal);
    const bodyMat = new THREE.MeshStandardMaterial({
      color: 0x20232e,
      roughness: 0.42,
      metalness: 0.14,
      envMap: this.studioEnvMap,
      envMapIntensity: 0.72,
    });
    const metalMat = new THREE.MeshStandardMaterial({
      color: metalSpec.hex,
      roughness: metalSpec.roughness,
      metalness: metalSpec.metalness,
      envMap: this.studioEnvMap,
      envMapIntensity: 1.05,
    });
    const showLuminous = trimStyle !== 'off';
    const priGlowMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: trimStyle === 'luminous_glow' ? 0.92 : trimStyle === 'champagne_metal' ? 0.40 : 0.62,
    });
    const secGlowMat = new THREE.MeshBasicMaterial({
      color: 0xe2e8f0,
      transparent: true,
      opacity: trimStyle === 'luminous_glow' ? 0.72 : trimStyle === 'champagne_metal' ? 0.28 : 0.42,
    });
    this.variantBodyMats.push(bodyMat);
    this.variantMetalMats.push(metalMat);
    this.variantPrimaryMats.push(priGlowMat);
    this.variantSecondaryMats.push(secGlowMat);

    const archH = THREE.MathUtils.clamp(Math.min(ceilingHeight - 0.12, wallHeight * 0.94), 2.8, 8.2);

    // Helper: sculpted architectural column with turned LatheGeometry base & capital (zero boxy poles!)
    const makeColumnGeo = (colH: number, colR = 0.095) => {
      const profile = [
        new THREE.Vector2(0.0, 0.0),
        new THREE.Vector2(colR * 1.95, 0.0),
        new THREE.Vector2(colR * 1.88, 0.06),
        new THREE.Vector2(colR * 1.48, 0.11),
        new THREE.Vector2(colR * 1.18, 0.18),
        new THREE.Vector2(colR * 1.02, 0.24),
        new THREE.Vector2(colR * 0.94, colH - 0.26),
        new THREE.Vector2(colR * 1.16, colH - 0.18),
        new THREE.Vector2(colR * 1.52, colH - 0.10),
        new THREE.Vector2(colR * 1.85, colH - 0.04),
        new THREE.Vector2(colR * 1.90, colH),
        new THREE.Vector2(0.0, colH),
      ];
      return new THREE.LatheGeometry(profile, 28);
    };

    if (variant === 'neon_catwalk') {
      // Runway Pavilion: smooth beveled catwalk carpet/marble runner + curved brushed-metal portals
      const catW = Math.max(1.5, radius * 0.36);
      const catL = radius * 1.72;
      const deckShape = new THREE.Shape();
      const hw = catW * 0.5;
      const hl = catL * 0.5;
      deckShape.moveTo(-hw + 0.18, -hl);
      deckShape.lineTo(hw - 0.18, -hl);
      deckShape.quadraticCurveTo(hw, -hl, hw, -hl + 0.18);
      deckShape.lineTo(hw, hl - 0.18);
      deckShape.quadraticCurveTo(hw, hl, hw - 0.18, hl);
      deckShape.lineTo(-hw + 0.18, hl);
      deckShape.quadraticCurveTo(-hw, hl, -hw, hl - 0.18);
      deckShape.lineTo(-hw, -hl + 0.18);
      deckShape.quadraticCurveTo(-hw, -hl, -hw + 0.18, -hl);
      const deckGeo = new THREE.ExtrudeGeometry(deckShape, {
        depth: 0.014,
        bevelEnabled: true,
        bevelThickness: 0.008,
        bevelSize: 0.012,
        bevelSegments: 3,
      });
      deckGeo.rotateX(-Math.PI / 2);
      const deck = new THREE.Mesh(deckGeo, bodyMat);
      deck.position.set(0, 0.002, 0);
      this.variantDecorGroup.add(deck);

      // Flush brushed-metal runway inlay rails + delicate recessed LED glow
      const railGeo = new THREE.BoxGeometry(0.028, 0.010, catL * 0.94);
      const stripGeo = new THREE.BoxGeometry(0.014, 0.006, catL * 0.94);
      for (const side of [-1, 1]) {
        const rail = new THREE.Mesh(railGeo, metalMat);
        rail.position.set(side * (catW * 0.5 - 0.03), 0.018, 0);
        this.variantDecorGroup.add(rail);
        if (showLuminous) {
          const strip = new THREE.Mesh(stripGeo, priGlowMat);
          strip.position.set(side * (catW * 0.5 - 0.055), 0.022, 0);
          this.variantDecorGroup.add(strip);
        }
      }

      // Twin smooth arched pavilion portals spanning across runway
      const archR = Math.max(1.55, catW * 0.95);
      const archGeo = new THREE.TorusGeometry(archR, 0.058, 16, 48, Math.PI);
      const archTrimGeo = new THREE.TorusGeometry(archR - 0.052, 0.012, 10, 48, Math.PI);
      const legH = Math.max(1.0, archH - archR);
      const colGeo = makeColumnGeo(legH, 0.068);
      for (const [idx, zPos] of [-radius * 0.48, radius * 0.34].entries()) {
        for (const side of [-1, 1]) {
          const post = new THREE.Mesh(colGeo, metalMat);
          post.position.set(side * archR, 0, zPos);
          this.variantDecorGroup.add(post);
        }
        const arch = new THREE.Mesh(archGeo, metalMat);
        arch.position.set(0, legH, zPos);
        this.variantDecorGroup.add(arch);

        if (showLuminous) {
          const trim = new THREE.Mesh(archTrimGeo, idx === 0 ? priGlowMat : secGlowMat);
          trim.position.set(0, legH, zPos);
          this.variantDecorGroup.add(trim);
        }
      }
    } else if (variant === 'halo_arena') {
      // Celestial Halo: sleek metallic orbital chandeliers + flush floor inlay rings + turned corner columns
      const innerRingGeo = new THREE.TorusGeometry(1.38, 0.012, 10, 80);
      const innerRing = new THREE.Mesh(innerRingGeo, metalMat);
      innerRing.rotation.x = Math.PI / 2;
      innerRing.position.y = 0.009;
      this.variantDecorGroup.add(innerRing);

      const outerRingGeo = new THREE.TorusGeometry(radius * 0.68, 0.014, 10, 80);
      const outerRing = new THREE.Mesh(outerRingGeo, metalMat);
      outerRing.rotation.x = Math.PI / 2;
      outerRing.position.y = 0.009;
      this.variantDecorGroup.add(outerRing);

      if (showLuminous) {
        const glowRingGeo = new THREE.RingGeometry(1.36, 1.40, 80);
        const gr = new THREE.Mesh(glowRingGeo, priGlowMat);
        gr.rotation.x = -Math.PI / 2;
        gr.position.y = 0.012;
        this.variantDecorGroup.add(gr);
      }

      // Sculpted overhead dual halo rings (metal outer body + soft inner light core)
      const haloH = THREE.MathUtils.clamp(ceilingHeight * 0.74, 2.5, 7.2);
      const haloAGroup = new THREE.Group();
      haloAGroup.position.set(0, haloH, 0);
      haloAGroup.rotation.x = Math.PI * 0.5 + 0.14;
      haloAGroup.add(new THREE.Mesh(new THREE.TorusGeometry(radius * 0.46, 0.042, 16, 72), metalMat));
      if (showLuminous) {
        haloAGroup.add(new THREE.Mesh(new THREE.TorusGeometry(radius * 0.445, 0.014, 10, 72), priGlowMat));
      }
      this.variantDecorGroup.add(haloAGroup);
      this.variantAnimatedItems.push({ obj: haloAGroup, kind: 'halo_a', baseY: haloH, phase: 0 });

      const haloBGroup = new THREE.Group();
      haloBGroup.position.set(0, haloH + 0.34, 0);
      haloBGroup.rotation.x = Math.PI * 0.5 - 0.16;
      haloBGroup.add(new THREE.Mesh(new THREE.TorusGeometry(radius * 0.31, 0.032, 16, 64), metalMat));
      if (showLuminous) {
        haloBGroup.add(new THREE.Mesh(new THREE.TorusGeometry(radius * 0.298, 0.011, 10, 64), secGlowMat));
      }
      this.variantDecorGroup.add(haloBGroup);
      this.variantAnimatedItems.push({ obj: haloBGroup, kind: 'halo_b', baseY: haloH + 0.34, phase: 1.2 });

      // 4 turned gallery columns with opal glass globe sconces on top (zero octahedron polygons!)
      const colH = Math.max(2.6, archH * 0.88);
      const colGeo = makeColumnGeo(colH, 0.09);
      const globeGeo = new THREE.SphereGeometry(0.16, 28, 20);
      for (let i = 0; i < 4; i++) {
        const ang = (i * Math.PI) / 2 + Math.PI / 4;
        const tx = Math.cos(ang) * radius * 0.72;
        const tz = Math.sin(ang) * radius * 0.72;
        const col = new THREE.Mesh(colGeo, metalMat);
        col.position.set(tx, 0, tz);
        this.variantDecorGroup.add(col);

        const globe = new THREE.Mesh(globeGeo, i % 2 === 0 ? priGlowMat : secGlowMat);
        globe.position.set(tx, colH + 0.14, tz);
        this.variantDecorGroup.add(globe);
      }
    } else if (variant === 'prism_shrine') {
      // Archway Sanctuary: monumental grand semicircular brushed-metal & stone sanctuary arch + floating pearl orbs
      const portalR = THREE.MathUtils.clamp(radius * 0.44, 1.75, 3.8);
      const portalZ = -radius * 0.56;
      const archBaseY = 1.25;

      const outerArchGeo = new THREE.TorusGeometry(portalR, 0.12, 20, 64, Math.PI);
      const outerArch = new THREE.Mesh(outerArchGeo, bodyMat);
      outerArch.position.set(0, archBaseY, portalZ);
      this.variantDecorGroup.add(outerArch);

      const brassTrimGeo = new THREE.TorusGeometry(portalR - 0.11, 0.026, 14, 64, Math.PI);
      const brassTrim = new THREE.Mesh(brassTrimGeo, metalMat);
      brassTrim.position.set(0, archBaseY, portalZ + 0.03);
      this.variantDecorGroup.add(brassTrim);

      if (showLuminous) {
        const innerHaloGeo = new THREE.TorusGeometry(portalR - 0.16, 0.014, 10, 64, Math.PI);
        const innerHalo = new THREE.Mesh(innerHaloGeo, priGlowMat);
        innerHalo.position.set(0, archBaseY, portalZ + 0.06);
        this.variantDecorGroup.add(innerHalo);
      }

      const colGeo = makeColumnGeo(archBaseY + 0.05, 0.12);
      for (const side of [-1, 1]) {
        const post = new THREE.Mesh(colGeo, metalMat);
        post.position.set(side * portalR, 0, portalZ);
        this.variantDecorGroup.add(post);
      }

      // Smooth suspended blown-glass pearl pendant lanterns orbiting sanctuary (zero faceted octahedrons!)
      const numOrbs = Math.min(8, Math.max(4, getPolygonSides(shape) > 8 ? 6 : getPolygonSides(shape)));
      const orbGeo = new THREE.SphereGeometry(0.14, 28, 20);
      const ringGeo = new THREE.TorusGeometry(0.21, 0.010, 10, 32);
      for (let i = 0; i < numOrbs; i++) {
        const ang = (i / numOrbs) * Math.PI * 2 + Math.PI / numOrbs;
        const dist = radius * 0.72;
        const baseY = 1.45 + (i % 3) * 0.38;
        const grp = new THREE.Group();
        grp.position.set(Math.cos(ang) * dist, baseY, Math.sin(ang) * dist);
        grp.add(new THREE.Mesh(orbGeo, i % 2 === 0 ? priGlowMat : secGlowMat));
        const halo = new THREE.Mesh(ringGeo, metalMat);
        halo.rotation.x = Math.PI / 2 + 0.35;
        grp.add(halo);
        this.variantDecorGroup.add(grp);
        this.variantAnimatedItems.push({ obj: grp, kind: 'crystal', baseY, phase: i * 1.1 });
      }
    } else if (variant === 'skydeck_monolith') {
      // Glass Colonnade: classical-modern turned columns around perimeter + sweeping curved ceiling ribs + crown oculus
      const sides = Math.min(10, Math.max(4, getPolygonSides(shape) > 10 ? 8 : getPolygonSides(shape)));
      const rotOffset = shape === 'square' ? Math.PI / 4 : 0;
      const deckH = Math.max(wallHeight, ceilingHeight);
      const colGeo = makeColumnGeo(deckH, 0.115);

      const crownGeo = new THREE.TorusGeometry(radius * 0.28, 0.055, 16, 64);
      const crown = new THREE.Mesh(crownGeo, metalMat);
      crown.rotation.x = Math.PI / 2;
      crown.position.set(0, deckH - 0.10, 0);
      this.variantDecorGroup.add(crown);
      if (showLuminous) {
        const crownGlow = new THREE.Mesh(new THREE.TorusGeometry(radius * 0.27, 0.016, 10, 64), priGlowMat);
        crownGlow.rotation.x = Math.PI / 2;
        crownGlow.position.set(0, deckH - 0.12, 0);
        this.variantDecorGroup.add(crownGlow);
      }

      const ribCurveLen = radius * 0.60;
      const ribGeo = new THREE.CylinderGeometry(0.036, 0.036, ribCurveLen, 16);
      ribGeo.rotateX(Math.PI / 2);

      for (let i = 0; i < sides; i++) {
        const ang = (i / sides) * Math.PI * 2 + rotOffset;
        const px = Math.sin(ang) * (radius * 0.86);
        const pz = Math.cos(ang) * (radius * 0.86);

        const pillar = new THREE.Mesh(colGeo, metalMat);
        pillar.position.set(px, 0, pz);
        this.variantDecorGroup.add(pillar);

        const rib = new THREE.Mesh(ribGeo, bodyMat);
        rib.position.set(Math.sin(ang) * (radius * 0.56), deckH - 0.08, Math.cos(ang) * (radius * 0.56));
        rib.rotation.y = ang;
        this.variantDecorGroup.add(rib);
      }
    }
  }

  private clearOutlineLines() {
    this.outlineLines.forEach((l) => {
      l.parent?.remove(l);
      l.geometry.dispose();
    });
    this.outlineLines = [];
    this.haloLines.forEach((l) => {
      l.parent?.remove(l);
      l.geometry.dispose();
    });
    this.haloLines = [];
  }

  private rebuildStageMeshes(
    shape: StageFloorShape,
    size: number,
    wallHeight: number,
    ceilingHeight: number,
    floorType: StageFloorType,
    reflection: number,
    variant: ModularStageVariant = this.currentVariant,
    wallStyle: ModularWallStyle = this.currentWallStyle,
    ceilingStyle: ModularCeilingStyle = this.currentCeilingStyle,
    trimStyle: ModularTrimStyle = this.currentTrimStyle,
    accentMetal: ModularAccentMetal = this.currentAccentMetal,
    plinthEnabled = this.currentPlinthEnabled,
    plinthRadius = this.currentPlinthRadius,
    plinthHeight = this.currentPlinthHeight
  ) {
    this.currentShape = shape;
    this.currentSize = size;
    this.currentWallHeight = wallHeight;
    this.currentCeilingHeight = ceilingHeight;
    this.currentFloorType = floorType;
    this.currentReflective = reflection;
    this.currentVariant = variant;
    this.currentWallStyle = wallStyle;
    this.currentCeilingStyle = ceilingStyle;
    this.currentTrimStyle = trimStyle;
    this.currentAccentMetal = accentMetal;
    this.currentPlinthEnabled = plinthEnabled;
    this.currentPlinthRadius = plinthRadius;
    this.currentPlinthHeight = plinthHeight;

    const radius = Math.max(2.0, size * 0.55);
    const sides = getPolygonSides(shape);
    const metalSpec = getAccentMetalHex(accentMetal);

    this.clearOutlineLines();

    // 1. High-resolution smooth PBR floor (organic veined marble / pearl / slate / limestone)
    const oldFloorGeo = this.floorMesh.geometry;
    const newFloorGeo = buildFloorGeometry(shape, radius);
    this.floorMesh.geometry = newFloorGeo;
    oldFloorGeo.dispose();

    const pbr = this.getFloorPBR(floorType);
    const floorMat = this.floorMesh.material as THREE.MeshStandardMaterial;
    floorMat.map = pbr.map;
    floorMat.roughnessMap = pbr.roughnessMap;
    floorMat.normalMap = pbr.normalMap;
    floorMat.normalScale.set(
      floorType === 'slate' || floorType === 'mosaic' || floorType === 'office' ? 0.92 : 0.58,
      floorType === 'slate' || floorType === 'mosaic' || floorType === 'office' ? 0.92 : 0.58
    );
    floorMat.bumpMap = null;
    floorMat.roughness =
      floorType === 'mirror'
        ? 0.06
        : floorType === 'marble'
          ? 0.18
          : floorType === 'pearl'
            ? 0.22
            : floorType === 'office'
              ? 0.80
              : 0.30;
    floorMat.metalness = floorType === 'mirror' ? 0.52 : floorType === 'slate' ? 0.18 : 0.14;
    floorMat.envMap = this.studioEnvMap;
    floorMat.envMapIntensity = floorType === 'office' ? 0.38 : 1.08;
    floorMat.transparent = false;
    floorMat.depthWrite = true;
    floorMat.opacity = 1.0;
    floorMat.needsUpdate = true;

    // Subtle hairline floor rim border (smooth outline, never harsh blocky wireframe)
    const floorEdgeGeo = new THREE.EdgesGeometry(newFloorGeo, 15);
    const floorEdge = new THREE.LineSegments(floorEdgeGeo, this.outlineMaterial);
    floorEdge.rotation.x = -Math.PI / 2;
    floorEdge.position.y = 0.008;
    this.floorGroup.add(floorEdge);
    this.outlineLines.push(floorEdge);

    const floorHalo = new THREE.LineSegments(floorEdgeGeo.clone(), this.haloMaterial);
    floorHalo.rotation.x = -Math.PI / 2;
    floorHalo.position.y = 0.011;
    floorHalo.scale.setScalar(1.008);
    this.floorGroup.add(floorHalo);
    this.haloLines.push(floorHalo);
    this.floorMesh.position.y = 0;

    // 1b. Architectural beveled center plinth / showcase medallion (LatheGeometry, 72 segments)
    while (this.plinthGroup.children.length > 0) {
      const ch = this.plinthGroup.children[0] as THREE.Mesh;
      this.plinthGroup.remove(ch);
      ch.geometry?.dispose();
      const mats = Array.isArray(ch.material) ? ch.material : [ch.material];
      mats.forEach((m) => m?.dispose());
    }
    this.plinthMesh = null;
    this.plinthTrimMesh = null;
    if (plinthEnabled) {
      const pR = THREE.MathUtils.clamp(plinthRadius, 1.0, Math.min(3.8, radius * 0.65));
      const pH = THREE.MathUtils.clamp(plinthHeight, 0.012, 0.14);
      const prof = [
        new THREE.Vector2(0.0, 0.0),
        new THREE.Vector2(pR + 0.06, 0.0),
        new THREE.Vector2(pR + 0.03, pH * 0.55),
        new THREE.Vector2(pR - 0.02, pH),
        new THREE.Vector2(0.0, pH),
      ];
      const pGeo = new THREE.LatheGeometry(prof, 72);
      const pMat = new THREE.MeshStandardMaterial({
        color: 0xf6f3ee,
        map: pbr.map,
        roughnessMap: pbr.roughnessMap,
        bumpMap: pbr.bumpMap,
        bumpScale: 0.009,
        roughness: 0.24,
        metalness: 0.12,
        envMap: this.studioEnvMap,
        envMapIntensity: 0.98,
      });
      this.plinthMesh = new THREE.Mesh(pGeo, pMat);
      this.plinthMesh.receiveShadow = !this.isSoftwareGl;
      this.plinthGroup.add(this.plinthMesh);

      const trimGeo = new THREE.TorusGeometry(pR + 0.015, 0.012, 12, 72);
      const trimMat = new THREE.MeshStandardMaterial({
        color: metalSpec.hex,
        metalness: metalSpec.metalness,
        roughness: metalSpec.roughness,
        envMap: this.studioEnvMap,
        envMapIntensity: 1.05,
      });
      this.plinthTrimMesh = new THREE.Mesh(trimGeo, trimMat);
      this.plinthTrimMesh.rotation.x = Math.PI / 2;
      this.plinthTrimMesh.position.y = pH * 0.68;
      this.plinthGroup.add(this.plinthTrimMesh);
    }

    // 2. Soft floor mist sizing
    const fogGeo = this.grooveFogMesh.geometry;
    this.grooveFogMesh.geometry = new THREE.PlaneGeometry(radius * 2.0, radius * 2.0);
    fogGeo.dispose();

    // 3. Architectural Walls (fluted plaster/timber, frosted glass, open colonnade, or solid matte + baseboard/crown molding!)
    while (this.wallsGroup.children.length > 0) {
      const ch = this.wallsGroup.children[0] as THREE.Mesh;
      this.wallsGroup.remove(ch);
      ch.geometry?.dispose();
      const mats = Array.isArray(ch.material) ? ch.material : [ch.material];
      mats.forEach((m) => {
        if (m !== this.outlineMaterial && m !== this.haloMaterial) m?.dispose();
      });
    }

    const wallGeo = new THREE.CylinderGeometry(radius, radius, wallHeight, sides, 1, true);
    if (shape === 'square') wallGeo.rotateY(Math.PI / 4);

    if (wallStyle !== 'open_pillars') {
      const fluted = wallStyle === 'fluted_panels' ? this.getFlutedWallPBR(Math.max(8, Math.round(radius * 2.4))) : null;
      const wallMat = new THREE.MeshStandardMaterial({
        color: wallStyle === 'frosted_glass' ? 0xdbe6f4 : 0x2a2d3a,
        map: fluted?.map ?? null,
        roughnessMap: fluted?.roughnessMap ?? null,
        normalMap: fluted?.normalMap ?? null,
        normalScale: new THREE.Vector2(fluted ? 0.95 : 0, fluted ? 0.95 : 0),
        roughness: wallStyle === 'frosted_glass' ? 0.22 : wallStyle === 'fluted_panels' ? 0.52 : 0.78,
        metalness: wallStyle === 'frosted_glass' ? 0.12 : 0.05,
        envMap: this.studioEnvMap,
        envMapIntensity: wallStyle === 'frosted_glass' ? 1.15 : 0.52,
        side: THREE.BackSide,
        transparent: true,
        depthWrite: false,
        opacity: wallStyle === 'frosted_glass' ? 0.42 : 0.72,
      });
      const wallMesh = new THREE.Mesh(wallGeo, wallMat);
      wallMesh.position.y = wallHeight * 0.5;
      this.wallsGroup.add(wallMesh);
    } else {
      wallGeo.dispose();
    }

    // Architectural baseboard & crown molding rings in accent metal
    const trimBandMat = new THREE.MeshStandardMaterial({
      color: metalSpec.hex,
      metalness: metalSpec.metalness,
      roughness: metalSpec.roughness,
      envMap: this.studioEnvMap,
      envMapIntensity: 1.0,
    });
    const baseBandGeo = new THREE.TorusGeometry(radius - 0.02, 0.045, 10, sides);
    const baseBand = new THREE.Mesh(baseBandGeo, trimBandMat);
    baseBand.rotation.x = Math.PI / 2;
    if (shape === 'square') baseBand.rotation.z = Math.PI / 4;
    baseBand.position.y = 0.045;
    this.wallsGroup.add(baseBand);

    const crownBandGeo = new THREE.TorusGeometry(radius - 0.02, 0.055, 10, sides);
    const crownBand = new THREE.Mesh(crownBandGeo, trimBandMat);
    crownBand.rotation.x = Math.PI / 2;
    if (shape === 'square') crownBand.rotation.z = Math.PI / 4;
    crownBand.position.y = wallHeight - 0.04;
    this.wallsGroup.add(crownBand);

    // 4. Open-pillars sleek perimeter pilasters OR solid architectural pilasters
    const pilasterCount = wallStyle === 'open_pillars' ? Math.max(8, Math.min(12, sides)) : 0;
    if (pilasterCount > 0) {
      const pGeo = new THREE.CylinderGeometry(0.085, 0.105, wallHeight, 24);
      for (let i = 0; i < pilasterCount; i++) {
        const ang = (i / pilasterCount) * Math.PI * 2 + (shape === 'square' ? Math.PI / 4 : 0);
        const col = new THREE.Mesh(pGeo, trimBandMat);
        col.position.set(Math.sin(ang) * (radius - 0.08), wallHeight * 0.5, Math.cos(ang) * (radius - 0.08));
        this.wallsGroup.add(col);
      }
    }

    // 5. Ceiling Canopy (canopy_oculus, ring_truss, solid_soft, ribbed_dome)
    while (this.ceilingGroup.children.length > 0) {
      const ch = this.ceilingGroup.children[0] as THREE.Mesh;
      this.ceilingGroup.remove(ch);
      ch.geometry?.dispose();
      const mats = Array.isArray(ch.material) ? ch.material : [ch.material];
      mats.forEach((m) => {
        if (m !== this.outlineMaterial && m !== this.haloMaterial) m?.dispose();
      });
    }

    const ceilMat = new THREE.MeshStandardMaterial({
      color: 0x1e222e,
      roughness: 0.72,
      metalness: 0.08,
      envMap: this.studioEnvMap,
      envMapIntensity: 0.45,
      side: THREE.FrontSide,
      transparent: true,
      depthWrite: false,
      opacity: 0.72,
    });
    const ceilMetalMat = new THREE.MeshStandardMaterial({
      color: metalSpec.hex,
      metalness: metalSpec.metalness,
      roughness: metalSpec.roughness,
      envMap: this.studioEnvMap,
      envMapIntensity: 1.0,
    });

    if (ceilingStyle === 'canopy_oculus') {
      const outerR = radius * 1.01;
      const oculusR = Math.max(1.2, radius * 0.36);
      const canopyGeo = new THREE.RingGeometry(oculusR, outerR, Math.max(48, sides));
      const canopy = new THREE.Mesh(canopyGeo, ceilMat);
      canopy.rotation.x = Math.PI / 2;
      canopy.position.y = ceilingHeight;
      this.ceilingGroup.add(canopy);

      const oculusRim = new THREE.Mesh(new THREE.TorusGeometry(oculusR, 0.06, 16, 72), ceilMetalMat);
      oculusRim.rotation.x = Math.PI / 2;
      oculusRim.position.y = ceilingHeight - 0.04;
      this.ceilingGroup.add(oculusRim);

      if (trimStyle !== 'off') {
        const coveGlow = new THREE.Mesh(
          new THREE.TorusGeometry(oculusR - 0.05, 0.018, 10, 72),
          new THREE.MeshBasicMaterial({ color: 0xfff5e6, transparent: true, opacity: 0.78 })
        );
        coveGlow.rotation.x = Math.PI / 2;
        coveGlow.position.y = ceilingHeight - 0.05;
        this.ceilingGroup.add(coveGlow);
      }
    } else if (ceilingStyle === 'ring_truss') {
      for (const frac of [0.35, 0.65, 0.94]) {
        const ring = new THREE.Mesh(new THREE.TorusGeometry(radius * frac, 0.045, 14, 72), ceilMetalMat);
        ring.rotation.x = Math.PI / 2;
        ring.position.y = ceilingHeight;
        this.ceilingGroup.add(ring);
      }
    } else if (ceilingStyle === 'ribbed_dome') {
      const domeGeo = new THREE.SphereGeometry(radius * 1.02, 48, 20, 0, Math.PI * 2, 0, Math.PI * 0.42);
      const dome = new THREE.Mesh(domeGeo, ceilMat);
      dome.scale.y = Math.max(0.28, (ceilingHeight * 0.45) / radius);
      dome.position.y = ceilingHeight - 0.4;
      dome.material = ceilMat.clone();
      (dome.material as THREE.MeshStandardMaterial).side = THREE.BackSide;
      this.ceilingGroup.add(dome);
    } else {
      const ceilGeo = buildFloorGeometry(shape, radius);
      const ceilMesh = new THREE.Mesh(ceilGeo, ceilMat);
      ceilMesh.rotation.x = Math.PI / 2;
      ceilMesh.position.y = ceilingHeight;
      this.ceilingGroup.add(ceilMesh);
    }

    // 6. Variant Architectural Decor
    this.rebuildVariantDecor(variant, shape, radius, wallHeight, ceilingHeight, accentMetal, trimStyle);
  }

  applyConfig(
    cfg: StageAdvancedConfig,
    _crowd: CrowdSilhouetteConfig,
    helioPerfMode = false,
    modelCount = 1
  ) {
    const theme = ALL_STAGE_THEMES[THREE.MathUtils.clamp(cfg.themeIndex, 0, ALL_STAGE_THEMES.length - 1)];
    const primaryHex = cfg.customColorsEnabled ? cfg.primaryColor : theme.primaryColor;
    const secondaryHex = cfg.customColorsEnabled ? cfg.secondaryColor : theme.secondaryColor;
    const floorHex = cfg.customColorsEnabled ? cfg.floorColor : theme.floorColor;
    const fogHex = cfg.customColorsEnabled ? cfg.fogColor : theme.fogColor;
    const wallHex = cfg.wallColor || '#262936';

    const nextVariant = cfg.modularVariant ?? 'classic_room';
    const nextWallStyle: ModularWallStyle = cfg.wallStyle ?? 'fluted_panels';
    const nextCeilingStyle: ModularCeilingStyle = cfg.ceilingStyle ?? 'canopy_oculus';
    const nextTrimStyle: ModularTrimStyle = cfg.trimStyle ?? 'minimal_hairline';
    const nextAccentMetal: ModularAccentMetal = cfg.accentMetal ?? 'champagne_gold';
    const nextPlinthEnabled = cfg.plinthEnabled ?? true;
    const nextPlinthRadius = cfg.plinthRadius ?? 2.0;
    const nextPlinthHeight = cfg.plinthHeight ?? 0.08;

    if (
      this.currentVariant !== nextVariant ||
      this.currentShape !== cfg.floorShape ||
      Math.abs(this.currentSize - cfg.floorSize) > 0.05 ||
      Math.abs(this.currentWallHeight - cfg.wallHeight) > 0.05 ||
      Math.abs(this.currentCeilingHeight - cfg.ceilingHeight) > 0.05 ||
      this.currentFloorType !== cfg.floorType ||
      Math.abs(this.currentReflective - cfg.reflectiveReflection) > 0.02 ||
      this.currentWallStyle !== nextWallStyle ||
      this.currentCeilingStyle !== nextCeilingStyle ||
      this.currentTrimStyle !== nextTrimStyle ||
      this.currentAccentMetal !== nextAccentMetal ||
      this.currentPlinthEnabled !== nextPlinthEnabled ||
      Math.abs(this.currentPlinthRadius - nextPlinthRadius) > 0.05 ||
      Math.abs(this.currentPlinthHeight - nextPlinthHeight) > 0.01
    ) {
      this.rebuildStageMeshes(
        cfg.floorShape,
        cfg.floorSize,
        cfg.wallHeight,
        cfg.ceilingHeight,
        cfg.floorType,
        cfg.reflectiveReflection,
        nextVariant,
        nextWallStyle,
        nextCeilingStyle,
        nextTrimStyle,
        nextAccentMetal,
        nextPlinthEnabled,
        nextPlinthRadius,
        nextPlinthHeight
      );
    }

    const hasImported = this.hasImportedStage();
    this.floorGroup.visible = !hasImported && cfg.floorEnabled;
    this.plinthGroup.visible = !hasImported && cfg.floorEnabled && nextPlinthEnabled;
    this.wallsGroup.visible = !hasImported && cfg.wallEnabled;
    this.ceilingGroup.visible = !hasImported && cfg.ceilingEnabled;
    this.variantDecorGroup.visible = !hasImported && (cfg.floorEnabled || cfg.wallEnabled || cfg.ceilingEnabled);

    const floorMat = this.floorMesh.material as THREE.MeshStandardMaterial;
    _tmpFloorColor.set(floorHex);
    if (cfg.floorType === 'white' || cfg.floorType === 'marble' || cfg.floorType === 'pearl') {
      floorMat.color.set(0xffffff).lerp(_tmpFloorColor, 0.25);
    } else {
      floorMat.color.copy(_tmpFloorColor).lerp(new THREE.Color(0xffffff), 0.15);
    }

    if (this.plinthMesh) {
      const pMat = this.plinthMesh.material as THREE.MeshStandardMaterial;
      pMat.color.copy(floorMat.color).lerp(new THREE.Color(0xffffff), 0.12);
    }

    const metalSpec = getAccentMetalHex(nextAccentMetal);
    this.wallsGroup.children.forEach((ch) => {
      const mesh = ch as THREE.Mesh;
      if (!mesh.isMesh) return;
      const m = mesh.material as THREE.MeshStandardMaterial;
      if (m.metalness > 0.5) {
        m.color.setHex(metalSpec.hex);
        return;
      }
      m.opacity = nextWallStyle === 'frosted_glass' ? Math.min(0.65, cfg.wallOpacity * 0.72) : cfg.wallOpacity;
      m.transparent = m.opacity < 0.99;
      m.depthWrite = m.opacity >= 0.99;
      m.color.set(wallHex);
    });
    this.ceilingGroup.children.forEach((ch) => {
      const mesh = ch as THREE.Mesh;
      if (!mesh.isMesh) return;
      const m = mesh.material as THREE.MeshStandardMaterial;
      if (m.isMeshStandardMaterial && m.metalness < 0.5) {
        m.opacity = cfg.ceilingOpacity;
        m.transparent = cfg.ceilingOpacity < 0.99;
        m.depthWrite = cfg.ceilingOpacity >= 0.99;
        m.color.set(wallHex).multiplyScalar(0.75);
      }
    });

    _tmpColorA.set(primaryHex);
    _tmpColorB.set(secondaryHex);
    this.variantBodyMats.forEach((m) => {
      m.color.set(wallHex).multiplyScalar(0.88);
    });
    this.variantMetalMats.forEach((m) => {
      m.color.setHex(metalSpec.hex);
    });
    this.variantPrimaryMats.forEach((m) => {
      m.color.copy(_tmpColorA);
    });
    this.variantSecondaryMats.forEach((m) => {
      m.color.copy(_tmpColorB);
    });

    // Clean modern look: subtle architectural floor rim only when neonOutlines toggled & trim not off
    const showOutlines = cfg.neonOutlines && nextTrimStyle !== 'off';
    this.outlineLines.forEach((l) => {
      l.visible = showOutlines;
    });
    this.haloLines.forEach((l) => {
      l.visible = showOutlines && nextTrimStyle === 'luminous_glow';
    });

    // Subtle atmospheric floor mist
    this.grooveFogMesh.visible = cfg.grooveFog && cfg.floorEnabled;
    this.grooveFogUniforms.uDensity.value = cfg.fogDensity;
    this.grooveFogUniforms.uColorA.value.set(fogHex);
    this.grooveFogUniforms.uColorB.value.set(secondaryHex);

    // Smooth optical atmospheric particle sprites (zero jagged low-res shapes!)
    const pType = cfg.particleTypeOverride === 'auto' ? theme.particleType : cfg.particleTypeOverride;
    const pSize = cfg.particleSize * theme.particleSize * (helioPerfMode ? 0.14 : 0.18);
    const pGlow = cfg.particleGlow * theme.particleGlow;
    const requestedCount = THREE.MathUtils.clamp(Math.round(cfg.particleCount), 8, 240);
    const mobileCap = this.isMobileDevice && modelCount >= 3 ? 42 : 64;
    this.activeParticleCount =
      helioPerfMode || (this.isMobileDevice && modelCount >= 2)
        ? Math.min(requestedCount, mobileCap)
        : requestedCount;
    this.particleGeometry.setDrawRange(0, this.activeParticleCount);
    this.particleMaterial.map = this.getParticleTexture(pType);
    this.particleMaterial.size = Math.max(0.08, pSize);
    this.particleMaterial.opacity = THREE.MathUtils.clamp(0.46 + pGlow * 0.30, 0.25, 0.94);
    this.particleMaterial.needsUpdate = true;

    _tmpColorA.set(primaryHex);
    _tmpColorB.set(secondaryHex);
    for (let i = 0; i < 240; i++) {
      const mix = (i % 5) / 4;
      this.particleColors[i * 3] = THREE.MathUtils.lerp(_tmpColorA.r, _tmpColorB.r, mix);
      this.particleColors[i * 3 + 1] = THREE.MathUtils.lerp(_tmpColorA.g, _tmpColorB.g, mix);
      this.particleColors[i * 3 + 2] = THREE.MathUtils.lerp(_tmpColorA.b, _tmpColorB.b, mix);
    }
    this.particleGeometry.getAttribute('color').needsUpdate = true;
  }

  updateFrame(
    dt: number,
    nowSec: number,
    cfg: StageAdvancedConfig,
    _crowd: CrowdSilhouetteConfig,
    audioEnergy: { bass: number; mid: number },
    isPlaying: boolean,
    helioPerfMode = false,
    modelCount = 1
  ) {
    if (!isPlaying) return;
    const theme = ALL_STAGE_THEMES[THREE.MathUtils.clamp(cfg.themeIndex, 0, ALL_STAGE_THEMES.length - 1)];
    const primaryHex = cfg.customColorsEnabled ? cfg.primaryColor : theme.primaryColor;
    const secondaryHex = cfg.customColorsEnabled ? cfg.secondaryColor : theme.secondaryColor;
    this.frameParity = (this.frameParity + 1) & 1;

    this.grooveFogUniforms.uTime.value = nowSec;

    _tmpColorA.set(primaryHex);
    _tmpColorB.set(secondaryHex);

    const halfSpan = Math.max(2.2, this.currentSize * 0.45);
    const maxY = Math.max(3.2, this.currentCeilingHeight - 0.25);
    const motion: ModularParticleMotion = cfg.particleMotion ?? 'float';
    const speed = cfg.particleSpeed * theme.particleSpeed * (motion === 'float' ? 0.32 : 0.65);
    let twinkleAccum = 0;
    const isHeavyMobile = helioPerfMode || (this.isMobileDevice && modelCount >= 2);
    const updateParticlesThisFrame = !isHeavyMobile || this.frameParity === 0;
    const particleDt = isHeavyMobile ? dt * 2.0 : dt;
    const bassBoost = 1 + audioEnergy.bass * 0.22;
    const glowScale = 0.58 + cfg.particleGlow * 0.32;

    if (updateParticlesThisFrame) {
      for (let i = 0; i < this.activeParticleCount; i++) {
        const idx = i * 3;
        let y = this.particlePositions[idx + 1];
        if (motion === 'fall') {
          y -= this.particleSpeeds[i] * speed * particleDt;
          if (y < 0.06) {
            y = maxY;
            this.particlePositions[idx] = (Math.random() - 0.5) * halfSpan * 2;
            this.particlePositions[idx + 2] = (Math.random() - 0.5) * halfSpan * 2;
          }
        } else if (motion === 'rise') {
          y += this.particleSpeeds[i] * speed * particleDt;
          if (y > maxY) {
            y = 0.04;
            this.particlePositions[idx] = (Math.random() - 0.5) * halfSpan * 2;
            this.particlePositions[idx + 2] = (Math.random() - 0.5) * halfSpan * 2;
          }
        } else {
          // Gentle suspended gallery dust/bokeh drift
          y += Math.sin(nowSec * 0.65 + this.particlePhases[i]) * 0.08 * particleDt;
          if (y < 0.12) y = 0.12;
          if (y > maxY) y = maxY;
        }
        const phase = this.particlePhases[i] + nowSec * 1.6;
        this.particlePositions[idx] += Math.sin(phase * 0.55) * 0.11 * particleDt;
        this.particlePositions[idx + 1] = y;
        this.particlePositions[idx + 2] += Math.cos(phase * 0.45) * 0.11 * particleDt;

        const twinkle = 0.5 + 0.5 * Math.sin(nowSec * 3.8 + this.particlePhases[i] * 2.1);
        twinkleAccum += twinkle;
        const baseMix = (i % 5) * 0.25;
        const gain = (0.45 + twinkle * glowScale) * bassBoost;
        this.particleColors[idx] = Math.min(2.2, (_tmpColorA.r + (_tmpColorB.r - _tmpColorA.r) * baseMix) * gain);
        this.particleColors[idx + 1] = Math.min(2.2, (_tmpColorA.g + (_tmpColorB.g - _tmpColorA.g) * baseMix) * gain);
        this.particleColors[idx + 2] = Math.min(2.2, (_tmpColorA.b + (_tmpColorB.b - _tmpColorA.b) * baseMix) * gain);
      }
      this.particleGeometry.getAttribute('position').needsUpdate = true;
      this.particleGeometry.getAttribute('color').needsUpdate = true;
    }

    // Pulse neon outlines & additive floor halo stronger as particles brighten/twinkle
    if (cfg.neonOutlines) {
      const avgTwinkle = twinkleAccum / Math.max(1, this.activeParticleCount);
      const pulseRatio = 0.5 + 0.5 * Math.sin(nowSec * 2.6);
      const boost = (0.72 + avgTwinkle * 0.78 + pulseRatio * 0.28 + audioEnergy.bass * 0.35) * cfg.outlineIntensity;
      this.outlineMaterial.color.copy(_tmpColorA).lerp(_tmpColorB, pulseRatio * 0.45).multiplyScalar(Math.max(0.65, boost));
      this.outlineMaterial.opacity = THREE.MathUtils.clamp(0.55 + avgTwinkle * 0.42, 0.35, 1.0);
      this.haloMaterial.color.copy(this.outlineMaterial.color);
      this.haloMaterial.opacity = THREE.MathUtils.clamp(0.24 + avgTwinkle * 0.32 + audioEnergy.bass * 0.15, 0.15, 0.72);
    }

    // Animate modular stage alternative architectures (halos, floating crystals, audio-reactive glow)
    if (this.variantAnimatedItems.length > 0) {
      const audioPulse = 1 + audioEnergy.bass * 0.12;
      for (let i = 0; i < this.variantAnimatedItems.length; i++) {
        const item = this.variantAnimatedItems[i];
        if (item.kind === 'halo_a') {
          item.obj.rotation.z = nowSec * 0.45;
          item.obj.rotation.y = Math.sin(nowSec * 0.65) * 0.22;
          item.obj.position.y = item.baseY + Math.sin(nowSec * 1.4) * 0.08;
          item.obj.scale.setScalar(audioPulse);
        } else if (item.kind === 'halo_b') {
          item.obj.rotation.z = -nowSec * 0.62;
          item.obj.rotation.y = Math.cos(nowSec * 0.55) * 0.24;
          item.obj.position.y = item.baseY + Math.cos(nowSec * 1.6) * 0.08;
        } else if (item.kind === 'crystal') {
          item.obj.rotation.y = nowSec * 0.85 + item.phase;
          item.obj.position.y = item.baseY + Math.sin(nowSec * 1.9 + item.phase) * 0.16;
        } else {
          item.obj.rotation.y = nowSec * 1.15 + item.phase;
        }
      }
    }
  }

  hasImportedStage(): boolean {
    return this.importedStageGroup.children.length > 0;
  }

  hasAutoLuminousStage(fallbackNeonDetect = false, objectLuminousEnabled = false): boolean {
    return (
      this.hasImportedStage() &&
      (this.importedHasALMaterials ||
        (fallbackNeonDetect && this.importedHasNeonHintMaterials) ||
        objectLuminousEnabled)
    );
  }

  getImportedStageVMD(): ParsedVMD | null {
    return this.importedStageVMD;
  }

  private rebuildStageVmdCaches() {
    this.compiledStageBoneTracks = [];
    this.compiledStageExtraBoneTracks = [];
    this.compiledStageMorphTracks = [];
    const vmd = this.importedStageVMD;
    if (!vmd) return;

    const stageModel = this.importedStageModel;
    if (stageModel) {
      for (let b = 0; b < stageModel.bones.length; b++) {
        const kfs = vmd.boneFrames.get(stageModel.bones[b].name);
        if (kfs && kfs.length > 0) {
          this.compiledStageBoneTracks.push({ boneIndex: b, kfs });
        }
      }
      const pmxMorphs = stageModel.pmxMorphs ?? [];
      for (let i = 0; i < pmxMorphs.length; i++) {
        const mkfs = vmd.morphFrames.get(pmxMorphs[i].name);
        if (mkfs && mkfs.length > 0) {
          this.compiledStageMorphTracks.push({ morphIndex: i, kfs: mkfs });
        }
      }
    }

    for (let eIdx = 0; eIdx < this.importedStageExtraModels.length; eIdx++) {
      const em = this.importedStageExtraModels[eIdx];
      const tracks: { modelIndex: number; boneIndex: number; kfs: VMDBoneKeyframe[] }[] = [];
      for (let b = 0; b < em.bones.length; b++) {
        const kfs = vmd.boneFrames.get(em.bones[b].name);
        if (kfs && kfs.length > 0) {
          tracks.push({ modelIndex: eIdx, boneIndex: b, kfs });
        }
      }
      this.compiledStageExtraBoneTracks.push(tracks);
    }
  }

  setImportedStageVMD(vmd: ParsedVMD | null) {
    this.importedStageVMD = vmd;
    this.importedStageNeedsAnimReset = true;
    this.rebuildStageVmdCaches();
  }

  setReflectorThrottle(strict: boolean, frameSkip: number) {
    this.reflStrictThrottle = strict;
    this.reflFrameSkip = Math.max(1, Math.min(8, Math.round(frameSkip)));
  }

  isReflectorActive(): boolean {
    return this.reflActive;
  }

  setSmartFrustumCulling(enabled: boolean) {
    this.smartFrustumCulling = enabled;
    const applyOnRoot = (root: THREE.Object3D | null) => {
      if (!root) return;
      root.traverse((child) => {
        const mesh = child as THREE.Mesh;
        if (!mesh.isMesh) return;
        const skinned = child as THREE.SkinnedMesh;
        if (skinned.isSkinnedMesh && (skinned.skeleton?.bones.length ?? 0) > 2) {
          mesh.frustumCulled = false;
          return;
        }
        if (enabled && mesh.geometry && !mesh.geometry.boundingSphere) {
          mesh.geometry.computeBoundingSphere();
        }
        mesh.frustumCulled = enabled;
      });
    };
    applyOnRoot(this.importedStageGroup);
    applyOnRoot(this.variantDecorGroup);
    if (this.floorMesh) {
      if (enabled && this.floorMesh.geometry && !this.floorMesh.geometry.boundingSphere) {
        this.floorMesh.geometry.computeBoundingSphere();
      }
      this.floorMesh.frustumCulled = enabled;
    }
  }

  setImportedStageMorphWeight(name: string, weight: number) {
    const w = THREE.MathUtils.clamp(weight, 0, 1.5);
    if (Math.abs(w) < 0.001) {
      this.importedStageMorphOverrides.delete(name);
    } else {
      this.importedStageMorphOverrides.set(name, w);
    }
    this.importedStageNeedsAnimReset = true;
  }

  clearImportedStageMorphOverrides() {
    this.importedStageMorphOverrides.clear();
    this.importedStageNeedsAnimReset = true;
  }

  getImportedStageMorphInfo(): { name: string; typeLabel: string; weight: number }[] {
    if (!this.importedStageModel) return [];
    const pmxMorphs = this.importedStageModel.pmxMorphs;
    const out: { name: string; typeLabel: string; weight: number }[] = [];
    const typeLabelMap: Record<number, string> = {
      0: 'Group',
      1: 'Vertex',
      2: 'Bone',
      3: 'UV',
      4: 'UV',
      5: 'UV',
      6: 'UV',
      7: 'UV',
      8: 'Mat/Light',
    };
    if (pmxMorphs && pmxMorphs.length > 0) {
      for (let i = 0; i < pmxMorphs.length; i++) {
        const pm = pmxMorphs[i];
        if (pm.type === 1 && pm.vertexMorphIndex === undefined) continue;
        const w = this.importedStageMorphOverrides.get(pm.name) ?? 0;
        out.push({
          name: pm.name,
          typeLabel: typeLabelMap[pm.type] ?? 'Morph',
          weight: w,
        });
      }
      return out;
    }
    for (let i = 0; i < this.importedStageModel.morphNames.length; i++) {
      const n = this.importedStageModel.morphNames[i];
      out.push({
        name: n,
        typeLabel: 'Vertex',
        weight: this.importedStageMorphOverrides.get(n) ?? 0,
      });
    }
    return out;
  }

  getImportedStageObject(): THREE.Object3D | null {
    return this.importedStageObj;
  }

  getImportedStageWorldBounds(): StageWorldBounds | null {
    if (!this.importedStageObj || this.importedStageLocalBox.isEmpty()) return null;
    const totalScale = this.importedStageBaseScale * this.lastAppliedStageScale;
    const pos = this.importedStageObj.position;
    const lMin = this.importedStageLocalBox.min;
    const lMax = this.importedStageLocalBox.max;
    const wb = this.importedStageWorldBounds;
    wb.min.set(
      lMin.x * totalScale + pos.x,
      lMin.y * totalScale + pos.y,
      lMin.z * totalScale + pos.z
    );
    wb.max.set(
      lMax.x * totalScale + pos.x,
      lMax.y * totalScale + pos.y,
      lMax.z * totalScale + pos.z
    );
    wb.center.addVectors(wb.min, wb.max).multiplyScalar(0.5);
    wb.horizRadius = Math.max(0.75, 0.5 * Math.max(wb.max.x - wb.min.x, wb.max.z - wb.min.z));
    wb.hasEnclosedWalls = this.importedStageHasEnclosedWalls;
    wb.hasEnclosedCeiling = this.importedStageHasEnclosedCeiling;
    return wb;
  }

  getImportedStageMaterialStats(): {
    total: number;
    autoLuminousCount: number;
    morphCount: number;
    source: string;
  } {
    let total = 0;
    let al = 0;
    const allModels: LoadedMMDModel[] = [];
    if (this.importedStageModel) allModels.push(this.importedStageModel);
    for (let i = 0; i < this.importedStageExtraModels.length; i++) {
      allModels.push(this.importedStageExtraModels[i]);
    }
    if (allModels.length > 0) {
      for (const sm of allModels) {
        const metas = sm.materialMetas ?? [];
        total += metas.length;
        for (let i = 0; i < metas.length; i++) {
          if (metas[i].isAutoLuminous || metas[i].hasNeonHint) al++;
        }
      }
    } else {
      total = this.importedStageMaterialList.length;
    }
    return {
      total,
      autoLuminousCount: al,
      morphCount: this.getImportedStageMorphInfo().length,
      source: this.importedStageKind
        ? this.importedPartCount > 1
          ? `${this.importedStageKind.toUpperCase()} x${this.importedPartCount}`
          : this.importedStageKind.toUpperCase()
        : 'NONE',
    };
  }

  async loadImportedStage(
    asset: ImportedStageAsset,
    _pmxStageParser?: (asset: ImportedStageAsset) => THREE.Object3D,
    mode: 'replace' | 'add' = 'replace'
  ): Promise<string> {
    const isAdd = mode === 'add' && Boolean(this.importedStageObj);
    if (!isAdd) {
      this.clearImportedStage();
    }

    const rawParts: { name: string; kind: 'glb' | 'obj' | 'pmx' | 'x'; buffer: ArrayBuffer }[] = [
      { name: asset.name, kind: asset.kind, buffer: asset.buffer },
      ...(asset.extraParts ?? []),
    ];

    let detectedMirrorProxy = Boolean(asset.hasWorkingFloorProxy);
    const filteredParts =
      rawParts.length > 1
        ? rawParts.filter((p) => {
            const stem = stripStem(p.name);
            if (STAGE_PROXY_MIRROR_FILE_RE.test(stem)) {
              detectedMirrorProxy = true;
              return false;
            }
            if (STAGE_PROXY_MME_FILE_RE.test(stem)) {
              return false;
            }
            return true;
          })
        : rawParts;
    const partsToLoad = filteredParts.length > 0 ? filteredParts : rawParts;

    const gltfLoader = new GLTFLoader();
    const objLoader = new OBJLoader();
    let totalAlCount = 0;
    let anyAL = false;
    let anyNeonHint = false;
    let loadedPartCount = 0;
    let primaryRigModel: LoadedMMDModel | null = null;
    const extraRigModels: LoadedMMDModel[] = [];

    const rootContainer = new THREE.Group();
    rootContainer.name = asset.name.replace(/\.(pmx|pmd|x|glb|gltf|obj)$/i, '') || 'CustomStage';

    const loadedPartEntries: {
      part: (typeof partsToLoad)[number];
      obj: THREE.Object3D;
      model: LoadedMMDModel | null;
      isSkydome: boolean;
    }[] = [];

    for (let pIdx = 0; pIdx < partsToLoad.length; pIdx++) {
      const part = partsToLoad[pIdx];
      let partObj: THREE.Object3D | null = null;
      let partModel: LoadedMMDModel | null = null;

      if (part.kind === 'glb') {
        const gltf = await gltfLoader.parseAsync(part.buffer, '');
        const glbObj = gltf.scene;
        partObj = glbObj;
        const metas = upgradeObjectForStageAutoLuminous(glbObj, this.stageUniforms);
        const alHits = metas.filter((m) => m.isAutoLuminous).length;
        const neonHits = metas.filter((m) => m.hasNeonHint).length;
        totalAlCount += alHits;
        if (alHits > 0) anyAL = true;
        if (neonHits > 0) anyNeonHint = true;
      } else if (part.kind === 'obj') {
        const text = new TextDecoder('utf-8').decode(part.buffer);
        const objRoot = objLoader.parse(text);
        partObj = objRoot;
        const metas = upgradeObjectForStageAutoLuminous(objRoot, this.stageUniforms);
        const alHits = metas.filter((m) => m.isAutoLuminous).length;
        const neonHits = metas.filter((m) => m.hasNeonHint).length;
        totalAlCount += alHits;
        if (alHits > 0) anyAL = true;
        if (neonHits > 0) anyNeonHint = true;
      } else if (part.kind === 'x') {
        partModel = parseDirectXStage(part.buffer, part.name, asset.textures, this.stageUniforms);
        partObj = partModel.root;
        const metas = partModel.materialMetas ?? [];
        const alHits = metas.filter((m) => m.isAutoLuminous).length;
        const neonHits = metas.filter((m) => m.hasNeonHint).length;
        totalAlCount += alHits;
        if (alHits > 0) anyAL = true;
        if (neonHits > 0) anyNeonHint = true;
      } else {
        const u = createGlobalShaderUniforms();
        partModel = parsePMXOrPMD(part.buffer, part.name, asset.textures, u, {
          isStage: true,
          stageUniforms: this.stageUniforms,
        });
        partModel.root.position.y = 0;
        partObj = partModel.root;
        const metas = partModel.materialMetas ?? [];
        const alHits = metas.filter((m) => m.isAutoLuminous).length;
        const neonHits = metas.filter((m) => m.hasNeonHint).length;
        totalAlCount += alHits;
        if (alHits > 0) anyAL = true;
        if (neonHits > 0) anyNeonHint = true;
      }

      if (partObj) {
        const isNamedSky = STAGE_SKYDOME_FILE_RE.test(part.name);
        loadedPartEntries.push({ part, obj: partObj, model: partModel, isSkydome: isNamedSky });
        rootContainer.add(partObj);
        loadedPartCount++;
        if (partModel) {
          if (!primaryRigModel) {
            primaryRigModel = partModel;
          } else {
            extraRigModels.push(partModel);
          }
        }
      }
    }

    if (loadedPartCount === 0) {
      throw new Error('Stage file contained no renderable geometry.');
    }

    // Restore PC MMD Si=10.0 scale for tiny DirectX .x rooms (even when companion parts exist)
    // and miniature companion .x accessories (PMXEditor exports .x at 1/10 of PMX scale so MMD Si=1.0 displays at 10x).
    let primaryAutoScaled = false;
    if (loadedPartEntries.length > 0 && loadedPartEntries[0].part.kind === 'x' && !loadedPartEntries[0].isSkydome) {
      _propBoxTmp.setFromObject(loadedPartEntries[0].obj);
      if (!_propBoxTmp.isEmpty()) {
        _propBoxTmp.getSize(_propSizeTmp);
        const horiz = Math.max(_propSizeTmp.x, _propSizeTmp.z);
        if (horiz < 3.0 && _propBoxTmp.max.y < 2.6 && _propBoxTmp.min.y > -0.6) {
          loadedPartEntries[0].obj.scale.multiplyScalar(10.0);
          loadedPartEntries[0].obj.updateMatrixWorld(true);
          primaryAutoScaled = true;
        }
      }
    }
    if (loadedPartEntries.length > 1) {
      const primaryBox = new THREE.Box3().setFromObject(loadedPartEntries[0].obj);
      const primaryMaxY = primaryBox.isEmpty() ? 0 : primaryBox.max.y;
      const primaryHoriz = primaryBox.isEmpty()
        ? 0
        : Math.max(primaryBox.max.x - primaryBox.min.x, primaryBox.max.z - primaryBox.min.z);
      const HANGING_PROP_NAME_RE =
        /(?:billboard|screen|monitor|miku|display|panel|sign|board|banner|poster|pic|img|photo|hang|ceiling|kanban|看板|スクリーン|モニタ|パネル|画像|ディスプレイ|吊|天井)/i;
      for (let i = 1; i < loadedPartEntries.length; i++) {
        const entry = loadedPartEntries[i];
        if (!entry.isSkydome) {
          _propBoxTmp.setFromObject(entry.obj);
          if (!_propBoxTmp.isEmpty()) {
            _propBoxTmp.getSize(_propSizeTmp);
            const entryHoriz = Math.max(_propSizeTmp.x, _propSizeTmp.z);
            if (entryHoriz > Math.max(85, primaryHoriz * 1.45)) {
              entry.isSkydome = true;
            }
          }
        }
        if (entry.isSkydome || entry.part.kind !== 'x' || primaryMaxY < 1.8) continue;
        _propBoxTmp.setFromObject(entry.obj);
        if (_propBoxTmp.isEmpty()) continue;
        _propBoxTmp.getSize(_propSizeTmp);
        const maxDim = Math.max(_propSizeTmp.x, _propSizeTmp.y, _propSizeTmp.z);
        const fitsStageHeight = _propBoxTmp.max.y * 10.0 <= primaryMaxY * 1.65;
        const isFloatingMiniX =
          _propBoxTmp.min.y > 0.015 &&
          _propBoxTmp.max.y < 1.65 &&
          maxDim < 1.8 &&
          fitsStageHeight;
        const isHangingNamedMiniX =
          HANGING_PROP_NAME_RE.test(entry.part.name) &&
          _propBoxTmp.min.y >= -0.05 &&
          _propBoxTmp.max.y > 0.08 &&
          _propBoxTmp.max.y < Math.min(1.2, primaryMaxY * 0.28) &&
          maxDim < 1.4 &&
          fitsStageHeight;
        const matchesPrimaryXScale =
          primaryAutoScaled &&
          _propBoxTmp.max.y < 1.65 &&
          maxDim < 1.8 &&
          fitsStageHeight;
        if (isFloatingMiniX || isHangingNamedMiniX || matchesPrimaryXScale) {
          entry.obj.scale.multiplyScalar(10.0);
          entry.obj.userData.autoSi10Scaled = true;
          entry.obj.updateMatrixWorld(true);
        }
      }
    }
    for (let ei = 0; ei < loadedPartEntries.length; ei++) {
      const entry = loadedPartEntries[ei];
      if (!entry.isSkydome) continue;
      entry.obj.traverse((child) => {
        if ((child as THREE.Mesh).isMesh) {
          child.userData.isSkydome = true;
        }
      });
    }

    if (!isAdd) {
      this.importedStageKind = asset.kind;
      this.importedStageModel = primaryRigModel;
      this.importedStageExtraModels = extraRigModels;
      this.importedStageObj = rootContainer;
      this.importedHasALMaterials = anyAL;
      this.importedHasNeonHintMaterials = anyNeonHint;
      this.importedPartCount = loadedPartCount;
      this.importedDetectedMirrorProxy = detectedMirrorProxy;
      this.importedMirrorLocalY = null;
      this.importedDetectedFloorY = null;
      this.importedExtraBoneRestPos = extraRigModels.map((em) => em.bones.map((b) => b.position.clone()));
      this.importedExtraBoneRestQuat = extraRigModels.map((em) => em.bones.map((b) => b.quaternion.clone()));
    } else {
      if (primaryRigModel) {
        if (!this.importedStageModel) this.importedStageModel = primaryRigModel;
        else this.importedStageExtraModels.push(primaryRigModel);
      }
      if (extraRigModels.length > 0) {
        this.importedStageExtraModels.push(...extraRigModels);
        for (const em of extraRigModels) {
          this.importedExtraBoneRestPos.push(em.bones.map((b) => b.position.clone()));
          this.importedExtraBoneRestQuat.push(em.bones.map((b) => b.quaternion.clone()));
        }
      }
      this.importedHasALMaterials = this.importedHasALMaterials || anyAL;
      this.importedHasNeonHintMaterials = this.importedHasNeonHintMaterials || anyNeonHint;
      this.importedPartCount += loadedPartCount;
      this.importedDetectedMirrorProxy = this.importedDetectedMirrorProxy || detectedMirrorProxy;
    }
    this.lastStageDoubleSided = null;
    this.lastHideMirrorProxyQuads = null;
    this.lastOLTargetSig = '';
    this.lastReflState = null;

    // Collect materials across all loaded stage parts & suppress WorkingFloor / Mirror / Dummy white proxy quads
    const matList: THREE.Material[] = isAdd ? [...this.importedStageMaterialList] : [];
    const wallMirrorCandidates: {
      center: THREE.Vector3;
      normal: THREE.Vector3;
      tangent: THREE.Vector3;
      width: number;
      height: number;
      area: number;
    }[] = [];
    const rootInvMat = new THREE.Matrix4().copy(rootContainer.matrixWorld).invert();
    const meshToRootMat = new THREE.Matrix4();
    const normMat3 = new THREE.Matrix3();
    const vA = new THREE.Vector3();
    const vB = new THREE.Vector3();
    const vC = new THREE.Vector3();
    const e1 = new THREE.Vector3();
    const e2 = new THREE.Vector3();
    const triN = new THREE.Vector3();
    const normAccum = new THREE.Vector3();
    rootContainer.updateMatrixWorld(true);
    rootInvMat.copy(rootContainer.matrixWorld).invert();

    rootContainer.traverse((child) => {
      const mesh = child as THREE.Mesh;
      if (!mesh.isMesh) return;
      const isSkydomeMesh = Boolean(mesh.userData?.isSkydome);
      mesh.castShadow = false;
      mesh.receiveShadow = !isSkydomeMesh;
      if (!mesh.material) return;

      meshToRootMat.multiplyMatrices(rootInvMat, mesh.matrixWorld);
      normMat3.getNormalMatrix(meshToRootMat);

      const arr = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      const posAttr = mesh.geometry?.getAttribute('position') as THREE.BufferAttribute | undefined;
      const normAttr = mesh.geometry?.getAttribute('normal') as THREE.BufferAttribute | undefined;
      const indexAttr = mesh.geometry?.getIndex() ?? null;
      const groups = mesh.geometry?.groups ?? [];

      for (let i = 0; i < arr.length; i++) {
        const mat = arr[i];
        if (!matList.includes(mat)) matList.push(mat);

        const meta = mat.userData?.baseMaterialMeta as PMXMaterialMeta | undefined;
        const matName = (meta?.name || mat.name || mesh.name || '').normalize('NFKC').trim();
        const isMirrorName =
          STAGE_MIRROR_MAT_NAME_RE.test(matName) && !STAGE_MIRROR_BALL_EXCLUDE_RE.test(matName);
        const isDummyName = STAGE_DUMMY_MAT_NAME_RE.test(matName);
        const isZeroAlpha = meta ? meta.diffuse[3] <= 0.015 : (mat.transparent && mat.opacity <= 0.015);
        if (isSkydomeMesh) {
          mat.userData.isSkydome = true;
          if ('fog' in mat) (mat as { fog: boolean }).fog = false;
          const luSky = mat.userData?.stageMatUniforms as StageMaterialLocalUniforms | undefined;
          if (luSky?.uMatSkydome) luSky.uMatSkydome.value = 1.0;
        }

        // Compute bounding box & average surface normal in rootContainer space
        let gVertCount = 0;
        _proxyBoxTmp.makeEmpty();
        normAccum.set(0, 0, 0);
        if (posAttr) {
          if (groups.length > 0 && arr.length > 1) {
            for (let g = 0; g < groups.length; g++) {
              if ((groups[g].materialIndex ?? 0) !== i) continue;
              const end = groups[g].start + groups[g].count;
              gVertCount += groups[g].count;
              for (let k = groups[g].start; k < end; k++) {
                const vi = indexAttr ? indexAttr.getX(k) : k;
                if (vi < posAttr.count) {
                  _proxyPosTmp.fromBufferAttribute(posAttr, vi).applyMatrix4(meshToRootMat);
                  _proxyBoxTmp.expandByPoint(_proxyPosTmp);
                  if (normAttr && vi < normAttr.count) {
                    triN.fromBufferAttribute(normAttr, vi).applyMatrix3(normMat3);
                    normAccum.add(triN);
                  }
                }
              }
              if (normAccum.lengthSq() < 1e-6) {
                for (let k = groups[g].start; k + 2 < end; k += 3) {
                  const i0 = indexAttr ? indexAttr.getX(k) : k;
                  const i1 = indexAttr ? indexAttr.getX(k + 1) : k + 1;
                  const i2 = indexAttr ? indexAttr.getX(k + 2) : k + 2;
                  if (i0 < posAttr.count && i1 < posAttr.count && i2 < posAttr.count) {
                    vA.fromBufferAttribute(posAttr, i0).applyMatrix4(meshToRootMat);
                    vB.fromBufferAttribute(posAttr, i1).applyMatrix4(meshToRootMat);
                    vC.fromBufferAttribute(posAttr, i2).applyMatrix4(meshToRootMat);
                    e1.subVectors(vB, vA);
                    e2.subVectors(vC, vA);
                    triN.crossVectors(e1, e2);
                    normAccum.add(triN);
                  }
                }
              }
            }
          } else {
            gVertCount = indexAttr ? indexAttr.count : posAttr.count;
            for (let k = 0; k < posAttr.count; k++) {
              _proxyPosTmp.fromBufferAttribute(posAttr, k).applyMatrix4(meshToRootMat);
              _proxyBoxTmp.expandByPoint(_proxyPosTmp);
              if (normAttr && k < normAttr.count) {
                triN.fromBufferAttribute(normAttr, k).applyMatrix3(normMat3);
                normAccum.add(triN);
              }
            }
            if (normAccum.lengthSq() < 1e-6) {
              const lim = indexAttr ? indexAttr.count : posAttr.count;
              for (let k = 0; k + 2 < lim; k += 3) {
                const i0 = indexAttr ? indexAttr.getX(k) : k;
                const i1 = indexAttr ? indexAttr.getX(k + 1) : k + 1;
                const i2 = indexAttr ? indexAttr.getX(k + 2) : k + 2;
                if (i0 < posAttr.count && i1 < posAttr.count && i2 < posAttr.count) {
                  vA.fromBufferAttribute(posAttr, i0).applyMatrix4(meshToRootMat);
                  vB.fromBufferAttribute(posAttr, i1).applyMatrix4(meshToRootMat);
                  vC.fromBufferAttribute(posAttr, i2).applyMatrix4(meshToRootMat);
                  e1.subVectors(vB, vA);
                  e2.subVectors(vC, vA);
                  triN.crossVectors(e1, e2);
                  normAccum.add(triN);
                }
              }
            }
          }
        }

        const triCount = Math.floor(gVertCount / 3);
        const xSpan = _proxyBoxTmp.isEmpty() ? 0 : _proxyBoxTmp.max.x - _proxyBoxTmp.min.x;
        const ySpan = _proxyBoxTmp.isEmpty() ? 0 : _proxyBoxTmp.max.y - _proxyBoxTmp.min.y;
        const zSpan = _proxyBoxTmp.isEmpty() ? 0 : _proxyBoxTmp.max.z - _proxyBoxTmp.min.z;
        if (
          !mat.userData?.isSkydome &&
          STAGE_SKYDOME_MAT_RE.test(matName) &&
          Math.max(xSpan, zSpan) > 45
        ) {
          mat.userData.isSkydome = true;
          if ('fog' in mat) (mat as { fog: boolean }).fog = false;
          mesh.userData.isSkydome = true;
          mesh.receiveShadow = false;
          const luSky = mat.userData?.stageMatUniforms as StageMaterialLocalUniforms | undefined;
          if (luSky?.uMatSkydome) luSky.uMatSkydome.value = 1.0;
        }
        const midX = _proxyBoxTmp.isEmpty() ? 0 : (_proxyBoxTmp.min.x + _proxyBoxTmp.max.x) * 0.5;
        const midY = _proxyBoxTmp.isEmpty() ? 0 : (_proxyBoxTmp.min.y + _proxyBoxTmp.max.y) * 0.5;
        const midZ = _proxyBoxTmp.isEmpty() ? 0 : (_proxyBoxTmp.min.z + _proxyBoxTmp.max.z) * 0.5;
        const isUntexturedWhiteSmallQuad =
          arr.length > 1 &&
          meta &&
          !meta.hasTexture &&
          !meta.hasNeonHint &&
          !meta.isAutoLuminous &&
          !STAGE_KEEP_FLOOR_MAT_RE.test(matName) &&
          triCount > 0 &&
          triCount <= 6 &&
          ySpan < 0.015 &&
          Math.abs(midY) < 0.08 &&
          xSpan > 0.3 &&
          zSpan > 0.3 &&
          Math.max(xSpan, zSpan) < 5.0 &&
          meta.diffuse[0] > 0.92 &&
          meta.diffuse[1] > 0.92 &&
          meta.diffuse[2] > 0.92;

        if (isMirrorName) {
          if (normAccum.lengthSq() > 1e-6) {
            normAccum.normalize();
          } else {
            normAccum.set(-midX, 0, -midZ);
            if (normAccum.lengthSq() > 1e-6) normAccum.normalize();
            else normAccum.set(0, 1, 0);
          }
          const isVerticalWallMirror =
            !_proxyBoxTmp.isEmpty() &&
            ySpan > 0.35 &&
            Math.abs(normAccum.y) < 0.65 &&
            (xSpan > 0.35 || zSpan > 0.35);

          if (isVerticalWallMirror) {
            const mirrorN = normAccum.clone().normalize();
            if (midX * midX + midZ * midZ > 0.64) {
              const dotInward = mirrorN.x * -midX + mirrorN.z * -midZ;
              if (dotInward < -0.1) mirrorN.negate();
            }
            const upRef = Math.abs(mirrorN.y) < 0.95 ? _propUp : new THREE.Vector3(1, 0, 0);
            const tangent = new THREE.Vector3().crossVectors(upRef, mirrorN).normalize();
            const bitangent = new THREE.Vector3().crossVectors(mirrorN, tangent).normalize();

            let minT = Infinity;
            let maxT = -Infinity;
            let minB = Infinity;
            let maxB = -Infinity;
            let minN = Infinity;
            let maxN = -Infinity;
            const centerV = new THREE.Vector3(midX, midY, midZ);
            if (posAttr) {
              if (groups.length > 0 && arr.length > 1) {
                for (let g = 0; g < groups.length; g++) {
                  if ((groups[g].materialIndex ?? 0) !== i) continue;
                  const end = groups[g].start + groups[g].count;
                  for (let k = groups[g].start; k < end; k++) {
                    const vi = indexAttr ? indexAttr.getX(k) : k;
                    if (vi < posAttr.count) {
                      vA.fromBufferAttribute(posAttr, vi).applyMatrix4(meshToRootMat).sub(centerV);
                      const pt = vA.dot(tangent);
                      const pb = vA.dot(bitangent);
                      const pn = vA.dot(mirrorN);
                      if (pt < minT) minT = pt;
                      if (pt > maxT) maxT = pt;
                      if (pb < minB) minB = pb;
                      if (pb > maxB) maxB = pb;
                      if (pn < minN) minN = pn;
                      if (pn > maxN) maxN = pn;
                    }
                  }
                }
              } else {
                for (let k = 0; k < posAttr.count; k++) {
                  vA.fromBufferAttribute(posAttr, k).applyMatrix4(meshToRootMat).sub(centerV);
                  const pt = vA.dot(tangent);
                  const pb = vA.dot(bitangent);
                  const pn = vA.dot(mirrorN);
                  if (pt < minT) minT = pt;
                  if (pt > maxT) maxT = pt;
                  if (pb < minB) minB = pb;
                  if (pb > maxB) maxB = pb;
                  if (pn < minN) minN = pn;
                  if (pn > maxN) maxN = pn;
                }
              }
            }
            const wM = Number.isFinite(minT) && maxT > minT ? Math.max(0.25, maxT - minT) : Math.max(xSpan, zSpan);
            const hM = Number.isFinite(minB) && maxB > minB ? Math.max(0.25, maxB - minB) : ySpan;
            const depthN = Number.isFinite(minN) && maxN > minN ? maxN - minN : 0;
            const isFlatMirrorPlane = depthN < Math.max(0.28, Math.max(wM, hM) * 0.22);
            if (isFlatMirrorPlane) {
              mat.userData.isProxyQuad = true;
              mat.userData.proxyKind = 'wall_mirror';
              mat.visible = false;
              wallMirrorCandidates.push({
                center: centerV,
                normal: mirrorN,
                tangent,
                width: wM,
                height: hM,
                area: wM * hM,
              });
            }
          } else {
            mat.userData.isProxyQuad = true;
            mat.userData.proxyKind = 'mirror';
            this.importedDetectedMirrorProxy = true;
            if (!_proxyBoxTmp.isEmpty() && this.importedMirrorLocalY === null) {
              this.importedMirrorLocalY = midY;
            }
          }
        } else if (isDummyName || isZeroAlpha || isUntexturedWhiteSmallQuad) {
          mat.userData.isProxyQuad = true;
          mat.userData.proxyKind = 'dummy';
        }
        if (mat.userData?.isProxyQuad && mat.userData?.proxyKind !== 'wall_mirror') {
          mat.visible = !this.hideMirrorProxyQuads;
        }
      }
    });

    if (!this.isSoftwareGl && wallMirrorCandidates.length > 0) {
      wallMirrorCandidates.sort((a, b) => b.area - a.area);
      const maxMirrors = this.isMobileDevice ? 1 : Math.min(2, wallMirrorCandidates.length);
      for (let wi = 0; wi < maxMirrors; wi++) {
        const spec = wallMirrorCandidates[wi];
        const texDim = this.isMobileDevice ? 192 : 512;
        const mirrorFrustumTol = Math.max(1.5, spec.width * 0.65);
        const geo = new THREE.PlaneGeometry(spec.width, spec.height, 1, 1);
        const wallRefl = new Reflector(geo, {
          clipBias: 0.004,
          textureWidth: texDim,
          textureHeight: texDim,
          color: 0xdde8f8,
          multisample: 0,
          shader: WALL_MIRROR_REFLECTOR_SHADER,
        });
        const rt = wallRefl.getRenderTarget();
        rt.stencilBuffer = false;
        rt.depthBuffer = true;
        rt.samples = 0;
        rt.texture.type = THREE.UnsignedByteType;
        rt.texture.generateMipmaps = false;
        rt.texture.minFilter = THREE.LinearFilter;
        rt.texture.magFilter = THREE.LinearFilter;
        rt.texture.needsUpdate = true;

        const wMat = wallRefl.material as THREE.ShaderMaterial;
        wMat.uniforms.uTexelSize.value.set(1 / texDim, 1 / texDim);
        wMat.polygonOffset = true;
        wMat.polygonOffsetFactor = -2;
        wMat.polygonOffsetUnits = -2;

        wallRefl.position.copy(spec.center).addScaledVector(spec.normal, 0.012);
        const bitan = new THREE.Vector3().crossVectors(spec.normal, spec.tangent).normalize();
        const basis = new THREE.Matrix4().makeBasis(spec.tangent, bitan, spec.normal);
        wallRefl.quaternion.setFromRotationMatrix(basis);
        wallRefl.renderOrder = 2;

        const origWallBefore = wallRefl.onBeforeRender;
        wallRefl.onBeforeRender = (renderer, scene, camera, geometry, material, group) => {
          // Stagger wall mirror updates on ODD frames (floor mirror runs on EVEN frames) to eliminate mobile frame spikes
          if (!this.reflForceNext) {
            if (this.reflStrictThrottle) {
              const step = Math.max(2, this.reflFrameSkip);
              if (((this.reflFrameCounter + wi + 1) % step) !== 0) return;
            } else if (this.isMobileDevice && this.reflHalfRate && ((this.reflFrameCounter + wi + 1) & 1) !== 0) {
              return;
            }
          }
          // Skip off-screen mirror render if camera is behind the mirror plane or facing completely away
          wallRefl.getWorldPosition(this._wallPosTmp);
          wallRefl.getWorldDirection(this._wallNormTmp);
          this._wallCamDeltaTmp.subVectors(camera.position, this._wallPosTmp);
          if (this._wallCamDeltaTmp.dot(this._wallNormTmp) <= 0.02) {
            return;
          }
          this._wallCamFwdTmp.set(0, 0, -1).applyQuaternion(camera.quaternion);
          if (-this._wallCamDeltaTmp.dot(this._wallCamFwdTmp) < -mirrorFrustumTol) {
            return;
          }
          const savedParticleVis = this.particlePoints.visible;
          const savedFogVis = this.grooveFogMesh.visible;
          if (this.mirrorHideParticlesAndFx) {
            this.particlePoints.visible = false;
            this.grooveFogMesh.visible = false;
          }
          this.reflBeforeRenderHook?.();
          try {
            origWallBefore.call(wallRefl, renderer, scene, camera, geometry, material, group);
          } finally {
            this.reflAfterRenderHook?.();
            if (this.mirrorHideParticlesAndFx) {
              this.particlePoints.visible = savedParticleVis;
              this.grooveFogMesh.visible = savedFogVis;
            }
          }
        };

        rootContainer.add(wallRefl);
        this.wallReflectors.push(wallRefl);
      }
    }
    this.importedStageMaterialList = matList;
    this.rebuildStageVmdCaches();
    this.reflForceNext = true;
    if (this.smartFrustumCulling) {
      this.setSmartFrustumCulling(true);
    }

    if (primaryRigModel) {
      this.importedStageBoneRestPos = primaryRigModel.bones.map((b) => b.position.clone());
      this.importedStageBoneRestQuat = primaryRigModel.bones.map((b) => b.quaternion.clone());
      const nMorphs = Math.max(256, primaryRigModel.pmxMorphs?.length ?? primaryRigModel.morphNames.length);
      if (this.importedStageMorphWeights.length < nMorphs) {
        this.importedStageMorphWeights = new Float32Array(nMorphs);
      }
      const sm = primaryRigModel.skinnedMeshes[0];
      const uvAttr = sm?.geometry?.getAttribute('uv') as THREE.BufferAttribute | undefined;
      const hasUvMorph = primaryRigModel.pmxMorphs?.some((pm) => pm.uvOffsets && pm.uvOffsets.length > 0);
      if (uvAttr && hasUvMorph) {
        this.importedStageBaseUV = new Float32Array(uvAttr.array as ArrayLike<number>);
      }
    }

    // Faithful PC MMD stage grounding, scale & local bounding box capture (exclude enclosing Skydomes)
    const nonSkydomeBox = new THREE.Box3();
    for (let ei = 0; ei < loadedPartEntries.length; ei++) {
      if (!loadedPartEntries[ei].isSkydome) {
        _propBoxTmp.setFromObject(loadedPartEntries[ei].obj);
        if (!_propBoxTmp.isEmpty()) nonSkydomeBox.union(_propBoxTmp);
      }
    }
    const allEntriesAreSkydome = nonSkydomeBox.isEmpty();
    const box = allEntriesAreSkydome
      ? new THREE.Box3().setFromObject(rootContainer)
      : nonSkydomeBox.clone();
    if (!isAdd) {
      this.importedStageLocalBox.copy(box);

      const size = new THREE.Vector3();
      const center = new THREE.Vector3();
      box.getSize(size);
      box.getCenter(center);

      const maxHoriz = Math.max(size.x, size.z, 1);
      let baseScale = 1.0;
      const isMmdNativeStage = asset.kind === 'pmx' || asset.kind === 'x';
      if (!allEntriesAreSkydome) {
        if (!isMmdNativeStage && maxHoriz > 32) {
          baseScale = 22 / maxHoriz;
        } else if (isMmdNativeStage && maxHoriz > 160) {
          baseScale = 64 / maxHoriz;
        }
      }
      if (Math.abs(baseScale - 1.0) > 1e-4) {
        rootContainer.scale.multiplyScalar(baseScale);
        box.setFromObject(rootContainer);
        box.getCenter(center);
      }
      this.importedStageBaseScale = baseScale;
      this.lastAppliedStageScale = 1.0;

      if (!isMmdNativeStage && !allEntriesAreSkydome) {
        rootContainer.position.x -= center.x;
        rootContainer.position.z -= center.z;
        rootContainer.position.y -= box.min.y;
      }
      // Preserve authored (0,0,0) origin on native PMX/.x stages so asymmetrical dome/hall stages align with dancer spawn
      this.importedStageBasePos.copy(rootContainer.position);
      this.importedStageGroup.add(rootContainer);
    } else if (this.importedStageObj) {
      this.importedStageObj.add(rootContainer);
      if (!allEntriesAreSkydome) {
        this.importedStageLocalBox.union(box);
      }
    }

    // Discover & wrap companion props + extract small stuck-floor billboard submeshes so they can be
    // automatically lifted/scaled to the ceiling (matching PC MMD preview) and tuned via 15 properties.
    // Update parent world matrices before measuring/wrapping props so worldToLocal & pivot.attach preserve exact author coordinates
    this.importedStageGroup.updateMatrixWorld(true);
    const stageRefBox = this.importedStageLocalBox.isEmpty()
      ? new THREE.Box3().setFromObject(rootContainer)
      : this.importedStageLocalBox.clone();
    const stageRefSize = new THREE.Vector3();
    stageRefBox.getSize(stageRefSize);
    const stageHorizSpan = Math.max(stageRefSize.x, stageRefSize.z, 1);
    const stageMaxY = stageRefBox.max.y;
    const discoveredProps = this.discoverAndWrapStageProps(
      rootContainer,
      loadedPartEntries,
      stageHorizSpan,
      stageMaxY,
      isAdd ? this.importedStageProps.length : 0
    );
    if (!isAdd) {
      this.importedStageProps = discoveredProps;
    } else {
      this.importedStageProps.push(...discoveredProps);
    }
    const autoRepairedProp = this.importedStageProps.find((p) => p.autoRepairedCeiling);
    const billboardNamedProp = this.importedStageProps.find((p) =>
      /(?:billboard|screen|monitor|miku|display|panel|sign|看板|スクリーン|モニタ|パネル|画像)/i.test(p.name)
    );
    this.activeStagePropId =
      autoRepairedProp?.id ?? billboardNamedProp?.id ?? this.importedStageProps[0]?.id ?? null;

    // Hide default procedural stage floor/walls/ceiling so imported custom stage is cleanly framed
    this.floorGroup.visible = false;
    this.wallsGroup.visible = false;
    this.ceilingGroup.visible = false;
    this.variantDecorGroup.visible = false;

    this.lastAppliedStageOffsetY = NaN;
    this.lastAppliedStageScaleCheck = NaN;
    this.lastStageReceiveShadow = null;
    this.importedStageNeedsAnimReset = true;
    this.applyStagePropTransforms(DEFAULT_STAGE_PROP_CONFIG, undefined);
    this.rebuildImportedStageSpatialIndex();

    const partsTag = loadedPartCount > 1 ? ` (${loadedPartCount} parts)` : '';
    const autoFixedTag = autoRepairedProp ? ` · Fixed Ceiling Billboard` : '';
    return `${isAdd ? 'Added' : 'Imported'} 3D stage "${asset.name}"${partsTag}${autoFixedTag}${totalAlCount > 0 ? ` · AutoLuminous (${totalAlCount} neon mats)` : ''}`;
  }

  private collectObjectMaterials(obj: THREE.Object3D): {
    materials: THREE.Material[];
    baseOpacities: number[];
    baseTransparents: boolean[];
    baseSides: THREE.Side[];
  } {
    const materials: THREE.Material[] = [];
    const baseOpacities: number[] = [];
    const baseTransparents: boolean[] = [];
    const baseSides: THREE.Side[] = [];
    obj.traverse((c) => {
      const msh = c as THREE.Mesh;
      if (!msh.isMesh || !msh.material) return;
      const arr = Array.isArray(msh.material) ? msh.material : [msh.material];
      for (const m of arr) {
        if (!materials.includes(m)) {
          materials.push(m);
          const meta = m.userData?.baseMaterialMeta as PMXMaterialMeta | undefined;
          baseOpacities.push(meta ? meta.diffuse[3] : (m.opacity ?? 1.0));
          baseTransparents.push(Boolean(m.transparent));
          baseSides.push((m.userData?.defaultSide as THREE.Side | undefined) ?? m.side);
        }
      }
    });
    return { materials, baseOpacities, baseTransparents, baseSides };
  }

  private registerStagePropRuntime(
    id: string,
    name: string,
    kind: 'companion' | 'billboard_submesh',
    pivot: THREE.Group,
    propWorldBox: THREE.Box3,
    stageHorizSpan: number,
    stageMaxY: number,
    sourceKind?: string,
    autoRepairedCeiling = false
  ): StagePropRuntime {
    propWorldBox.getSize(_propSizeTmp);
    propWorldBox.getCenter(_propCenterTmp);
    const maxDim = Math.max(_propSizeTmp.x, _propSizeTmp.y, _propSizeTmp.z, 0.01);

    const matBundle = this.collectObjectMaterials(pivot);
    return {
      id,
      name,
      kind,
      sourceKind,
      pivot,
      basePos: pivot.position.clone(),
      baseQuat: pivot.quaternion.clone(),
      baseScale: pivot.scale.clone(),
      appliedDirty: false,
      autoElevY: 0,
      autoScale: 1.0,
      autoRepairedCeiling,
      originalMaxDim: maxDim,
      originalCenterY: _propCenterTmp.y,
      originalMinY: propWorldBox.min.y,
      originalMaxY: propWorldBox.max.y,
      stageMaxY,
      stageHorizSpan,
      ...matBundle,
    };
  }

  private discoverAndWrapStageProps(
    rootContainer: THREE.Group,
    entries: { part: { name: string; kind: string }; obj: THREE.Object3D; model: LoadedMMDModel | null; isSkydome?: boolean }[],
    stageHorizSpan: number,
    stageMaxY: number,
    idOffset: number
  ): StagePropRuntime[] {
    const props: StagePropRuntime[] = [];
    let propCounter = idOffset;

    // 1. Wrap all non-skydome companion parts (pIdx > 0) in centered pivots
    for (let idx = 1; idx < entries.length; idx++) {
      const entry = entries[idx];
      if (entry.isSkydome) continue;
      _propBoxTmp.setFromObject(entry.obj);
      if (_propBoxTmp.isEmpty()) continue;
      _propBoxTmp.getCenter(_propCenterTmp);
      const localCenter = rootContainer.worldToLocal(_propCenterTmp.clone());

      const pivot = new THREE.Group();
      pivot.name = `StagePropPivot_${entry.part.name}`;
      pivot.position.copy(localCenter);
      rootContainer.add(pivot);
      pivot.updateMatrixWorld(true);
      pivot.attach(entry.obj);

      const propId = `prop_${++propCounter}`;
      const cleanName = entry.part.name.replace(/\.(pmx|pmd|x|glb|gltf|obj)$/i, '') || `Prop ${propCounter}`;
      props.push(
        this.registerStagePropRuntime(
          propId,
          cleanName,
          'companion',
          pivot,
          _propBoxTmp,
          stageHorizSpan,
          stageMaxY,
          entry.part.kind,
          Boolean(entry.obj.userData?.autoSi10Scaled)
        )
      );
    }

    const hasCompanionLiveScreen = entries.slice(1).some((e) => {
      if (/(?:screen|monitor|tv|スクリーン|モニタ)/i.test(e.part.name)) return true;
      let found = false;
      e.obj.traverse((c) => {
        const m = (c as THREE.Mesh).material;
        const arr = Array.isArray(m) ? m : m ? [m] : [];
        if (arr.some((x) => Boolean(x?.userData?.isLiveScreenBmp))) found = true;
      });
      return found;
    });

    // 2. Extract any small stuck-floor or tagged billboard sub-meshes inside primary stage entry
    if (entries.length > 0 && !entries[0].isSkydome) {
      const primaryObj = entries[0].obj;
      const toVisit: THREE.Mesh[] = [];
      primaryObj.traverse((child) => {
        const msh = child as THREE.Mesh;
        if (msh.isMesh && msh.geometry && msh.material) {
          toVisit.push(msh);
        }
      });

      for (const mesh of toVisit) {
        // Never rip triangles out of SkinnedMeshes (would strip bone weights & break stage animation)
        if ((mesh as THREE.SkinnedMesh).isSkinnedMesh) continue;

        const arr = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        const groups = mesh.geometry.groups;
        const posAttr = mesh.geometry.getAttribute('position') as THREE.BufferAttribute | undefined;
        if (!posAttr) continue;

        if (arr.length <= 1 || !groups || groups.length <= 1) {
          // Handle separate single-material child Mesh inside multi-mesh stages (.glb/.obj)
          if (toVisit.length <= 1 || arr.length === 0) continue;
          const singleMat = arr[0];
          if (!singleMat || singleMat.userData?.isProxyQuad) continue;
          const meta = singleMat.userData?.baseMaterialMeta as PMXMaterialMeta | undefined;
          const matName = (meta?.name || singleMat.name || mesh.name || '').normalize('NFKC').trim();
          if (STAGE_STRUCTURAL_IGNORE_RE.test(matName)) continue;

          mesh.updateWorldMatrix(true, false);
          _propBoxTmp.setFromObject(mesh);
          if (_propBoxTmp.isEmpty()) continue;
          _propBoxTmp.getSize(_propSizeTmp);
          _propBoxTmp.getCenter(_propCenterTmp);
          const maxDim = Math.max(_propSizeTmp.x, _propSizeTmp.y, _propSizeTmp.z);
          const isTaggedBillboard = Boolean(singleMat.userData?.isBillboard);
          const isNamedBbMat = /(?:billboard|screen|monitor|miku|display|sign|kanban|看板|スクリーン|モニタ|ディスプレイ)/i.test(matName);
          if ((!isTaggedBillboard && !isNamedBbMat) || maxDim <= 0.02 || maxDim >= 8.0) continue;

          const parentNode = mesh.parent ?? primaryObj;
          const localCenter = parentNode.worldToLocal(_propCenterTmp.clone());
          const pivot = new THREE.Group();
          pivot.name = `StagePropPivot_${matName || 'mesh'}`;
          pivot.position.copy(localCenter);
          parentNode.add(pivot);
          pivot.updateWorldMatrix(true, false);
          pivot.attach(mesh);

          const propId = `prop_${++propCounter}`;
          const displayName = matName || `Billboard Prop ${propCounter}`;
          props.push(
            this.registerStagePropRuntime(
              propId,
              displayName,
              'billboard_submesh',
              pivot,
              _propBoxTmp,
              stageHorizSpan,
              stageMaxY
            )
          );
          continue;
        }

        const normAttr = mesh.geometry.getAttribute('normal') as THREE.BufferAttribute | undefined;
        const uvAttr = mesh.geometry.getAttribute('uv') as THREE.BufferAttribute | undefined;
        const indexAttr = mesh.geometry.getIndex() ?? null;
        const extractedMatIndices = new Set<number>();

        mesh.updateWorldMatrix(true, false);

        for (let i = 0; i < arr.length; i++) {
          const mat = arr[i];
          if (mat.userData?.isProxyQuad) continue;
          const meta = mat.userData?.baseMaterialMeta as PMXMaterialMeta | undefined;
          const matName = (meta?.name || mat.name || '').normalize('NFKC').trim();
          if (STAGE_STRUCTURAL_IGNORE_RE.test(matName)) continue;

          // Count vertices & bounds in world space
          let gVertCount = 0;
          _propBoxTmp.makeEmpty();
          for (let g = 0; g < groups.length; g++) {
            if ((groups[g].materialIndex ?? 0) !== i) continue;
            gVertCount += groups[g].count;
            const end = groups[g].start + groups[g].count;
            for (let k = groups[g].start; k < end; k++) {
              const vi = indexAttr ? indexAttr.getX(k) : k;
              if (vi < posAttr.count) {
                _propTmpA.fromBufferAttribute(posAttr, vi).applyMatrix4(mesh.matrixWorld);
                _propBoxTmp.expandByPoint(_propTmpA);
              }
            }
          }
          if (gVertCount < 3 || _propBoxTmp.isEmpty()) continue;

          _propBoxTmp.getSize(_propSizeTmp);
          _propBoxTmp.getCenter(_propCenterTmp);
          const maxDim = Math.max(_propSizeTmp.x, _propSizeTmp.y, _propSizeTmp.z);
          if (hasCompanionLiveScreen && /(?:screen|monitor|tv|スクリーン|モニタ)/i.test(matName)) continue;
          const isTaggedBillboard = Boolean(mat.userData?.isBillboard);
          const isNamedBbMat = /(?:billboard|screen|monitor|miku|display|sign|kanban|看板|スクリーン|モニタ|ディスプレイ)/i.test(matName);
          if ((!isTaggedBillboard && !isNamedBbMat) || maxDim <= 0.02 || maxDim >= 8.0) continue;

          // Ensure extracting this slot leaves at least 1 group on the main mesh
          const remainingCount = groups.filter(
            (g) => (g.materialIndex ?? 0) !== i && !extractedMatIndices.has(g.materialIndex ?? 0)
          ).length;
          if (remainingCount === 0) continue;

          // Extract triangles in mesh-local space centered around local bounding-box center
          const localBox = new THREE.Box3();
          for (let g = 0; g < groups.length; g++) {
            if ((groups[g].materialIndex ?? 0) !== i) continue;
            const end = groups[g].start + groups[g].count;
            for (let k = groups[g].start; k < end; k++) {
              const vi = indexAttr ? indexAttr.getX(k) : k;
              if (vi < posAttr.count) {
                _propTmpA.fromBufferAttribute(posAttr, vi);
                localBox.expandByPoint(_propTmpA);
              }
            }
          }
          const localCenter = new THREE.Vector3();
          localBox.getCenter(localCenter);

          const triVertCount = Math.floor(gVertCount / 3) * 3;
          const extPos = new Float32Array(triVertCount * 3);
          const extNorm = new Float32Array(triVertCount * 3);
          const extUv = new Float32Array(triVertCount * 2);
          let writeIdx = 0;

          for (let g = 0; g < groups.length; g++) {
            if ((groups[g].materialIndex ?? 0) !== i) continue;
            const end = groups[g].start + groups[g].count;
            for (let k = groups[g].start; k + 2 < end; k += 3) {
              if (writeIdx + 3 > triVertCount) break;
              const i0 = indexAttr ? indexAttr.getX(k) : k;
              const i1 = indexAttr ? indexAttr.getX(k + 1) : k + 1;
              const i2 = indexAttr ? indexAttr.getX(k + 2) : k + 2;
              if (i0 >= posAttr.count || i1 >= posAttr.count || i2 >= posAttr.count) continue;

              _propTmpA.fromBufferAttribute(posAttr, i0);
              _propTmpB.fromBufferAttribute(posAttr, i1);
              _propTmpC.fromBufferAttribute(posAttr, i2);
              _propEdge1.subVectors(_propTmpB, _propTmpA);
              _propEdge2.subVectors(_propTmpC, _propTmpA);
              _propFaceNorm.crossVectors(_propEdge1, _propEdge2).normalize();
              if (_propFaceNorm.lengthSq() < 1e-6) _propFaceNorm.set(0, 1, 0);

              const triVerts = [i0, i1, i2];
              const triPts = [_propTmpA, _propTmpB, _propTmpC];
              for (let c = 0; c < 3; c++) {
                const vi = triVerts[c];
                const pt = triPts[c];
                const vOut = writeIdx + c;
                extPos[vOut * 3] = pt.x - localCenter.x;
                extPos[vOut * 3 + 1] = pt.y - localCenter.y;
                extPos[vOut * 3 + 2] = pt.z - localCenter.z;
                if (normAttr && vi < normAttr.count) {
                  extNorm[vOut * 3] = normAttr.getX(vi);
                  extNorm[vOut * 3 + 1] = normAttr.getY(vi);
                  extNorm[vOut * 3 + 2] = normAttr.getZ(vi);
                } else {
                  extNorm[vOut * 3] = _propFaceNorm.x;
                  extNorm[vOut * 3 + 1] = _propFaceNorm.y;
                  extNorm[vOut * 3 + 2] = _propFaceNorm.z;
                }
                if (uvAttr && vi < uvAttr.count) {
                  extUv[vOut * 2] = uvAttr.getX(vi);
                  extUv[vOut * 2 + 1] = uvAttr.getY(vi);
                }
              }
              writeIdx += 3;
            }
          }

          if (writeIdx < 3) continue;

          const subGeom = new THREE.BufferGeometry();
          subGeom.setAttribute('position', new THREE.BufferAttribute(extPos.subarray(0, writeIdx * 3), 3));
          subGeom.setAttribute('normal', new THREE.BufferAttribute(extNorm.subarray(0, writeIdx * 3), 3));
          subGeom.setAttribute('uv', new THREE.BufferAttribute(extUv.subarray(0, writeIdx * 2), 2));
          subGeom.computeBoundingBox();
          subGeom.computeBoundingSphere();

          const subMesh = new THREE.Mesh(subGeom, mat);
          subMesh.name = `BillboardProp_${matName || i}`;
          subMesh.castShadow = false;
          subMesh.receiveShadow = true;

          const pivot = new THREE.Group();
          pivot.name = `StagePropPivot_${matName || i}`;
          mesh.updateMatrix();
          _propTmpA.copy(localCenter).applyMatrix4(mesh.matrix);
          pivot.position.copy(_propTmpA);
          pivot.quaternion.copy(mesh.quaternion);
          pivot.scale.copy(mesh.scale);
          pivot.add(subMesh);

          const parentNode = mesh.parent ?? primaryObj;
          parentNode.add(pivot);
          extractedMatIndices.add(i);

          const propId = `prop_${++propCounter}`;
          const displayName = matName || `Billboard Prop ${propCounter}`;
          props.push(
            this.registerStagePropRuntime(
              propId,
              displayName,
              'billboard_submesh',
              pivot,
              _propBoxTmp,
              stageHorizSpan,
              stageMaxY
            )
          );
        }

        if (extractedMatIndices.size > 0) {
          mesh.geometry.groups = mesh.geometry.groups.filter(
            (g) => !extractedMatIndices.has(g.materialIndex ?? 0)
          );
        }
      }
    }

    return props;
  }

  getImportedStageMaterials(): readonly THREE.Material[] {
    return this.importedStageMaterialList;
  }

  getImportedStagePropsInfo(): StagePropInfo[] {
    return this.importedStageProps.map((p) => ({
      id: p.id,
      name: p.name,
      kind: p.kind,
      sourceKind: p.sourceKind,
      autoRepairedCeiling: p.autoRepairedCeiling,
      originalMaxDim: p.originalMaxDim,
      originalCenterY: p.originalCenterY,
      originalMinY: p.originalMinY,
      originalMaxY: p.originalMaxY,
      autoElevY: p.autoElevY,
      autoScale: p.autoScale,
      stageMaxY: p.stageMaxY,
      stageHorizSpan: p.stageHorizSpan,
    }));
  }

  getActiveStagePropId(): string | null {
    return this.activeStagePropId;
  }

  setActiveStagePropId(id: string | null) {
    this.activeStagePropId = id;
  }

  private isNeutralPropConfig(propCfg: StagePropTransformConfig): boolean {
    return (
      Math.abs(propCfg.elevationY) < 1e-4 &&
      Math.abs(propCfg.offsetX) < 1e-4 &&
      Math.abs(propCfg.offsetZ) < 1e-4 &&
      Math.abs(propCfg.scale - 1.0) < 1e-4 &&
      Math.abs(propCfg.scaleX - 1.0) < 1e-4 &&
      Math.abs(propCfg.scaleY - 1.0) < 1e-4 &&
      Math.abs(propCfg.scaleZ - 1.0) < 1e-4 &&
      Math.abs(propCfg.rotationX) < 1e-4 &&
      Math.abs(propCfg.rotationY) < 1e-4 &&
      Math.abs(propCfg.rotationZ) < 1e-4 &&
      propCfg.billboardMode === 'fixed' &&
      Math.abs(propCfg.emissiveBoost - 1.0) < 1e-4 &&
      Math.abs(propCfg.opacity - 1.0) < 1e-4
    );
  }

  private restoreStagePropAuthoredState(p: StagePropRuntime) {
    p.pivot.position.copy(p.basePos);
    p.pivot.quaternion.copy(p.baseQuat);
    p.pivot.scale.copy(p.baseScale);
    p.pivot.updateMatrix();
    for (let mi = 0; mi < p.materials.length; mi++) {
      const mat = p.materials[mi];
      if (mat.userData?.isProxyQuad) continue;
      if (mat.side !== p.baseSides[mi]) {
        mat.side = p.baseSides[mi];
        mat.needsUpdate = true;
      }
      if (mat.transparent !== p.baseTransparents[mi]) {
        mat.transparent = p.baseTransparents[mi];
        mat.depthWrite = !p.baseTransparents[mi];
        mat.needsUpdate = true;
      }
      mat.opacity = p.baseOpacities[mi];
      const lu = mat.userData?.stageMatUniforms as StageMaterialLocalUniforms | undefined;
      const base = mat.userData?.baseMaterialMeta as PMXMaterialMeta | undefined;
      if (lu) {
        lu.uMatDiffuse.value.w = p.baseOpacities[mi];
        lu.uMatTexCoef.value.set(1, 1, 1, 1);
        if (base) {
          if (this.stageUniforms.uStageCpuLinearized.value > 0.5) {
            lu.uMatEmissive.value.set(
              srgbToLinearChannel(base.emissive[0]),
              srgbToLinearChannel(base.emissive[1]),
              srgbToLinearChannel(base.emissive[2])
            );
          } else {
            lu.uMatEmissive.value.set(base.emissive[0], base.emissive[1], base.emissive[2]);
          }
        }
      }
    }
    p.appliedDirty = false;
  }

  private applyStagePropTransforms(
    propCfg: StagePropTransformConfig,
    cameraPosWorld?: THREE.Vector3
  ) {
    if (this.importedStageProps.length === 0) return;
    const isNeutral = this.isNeutralPropConfig(propCfg);
    const deg2rad = Math.PI / 180;
    const targetId = this.activeStagePropId;

    for (let i = 0; i < this.importedStageProps.length; i++) {
      const p = this.importedStageProps[i];
      const isSelected = targetId === 'all' || targetId === p.id || (!targetId && i === 0);

      if (isNeutral || !isSelected) {
        if (p.appliedDirty) {
          this.restoreStagePropAuthoredState(p);
        }
        continue;
      }

      const elevY = p.autoElevY + propCfg.elevationY;
      const offX = propCfg.offsetX;
      const offZ = propCfg.offsetZ;
      const scU = p.autoScale * propCfg.scale;
      const scX = p.baseScale.x * scU * propCfg.scaleX;
      const scY = p.baseScale.y * scU * propCfg.scaleY;
      const scZ = p.baseScale.z * scU * propCfg.scaleZ;

      p.pivot.position.set(p.basePos.x + offX, p.basePos.y + elevY, p.basePos.z + offZ);
      p.pivot.scale.set(scX, scY, scZ);

      const rx = propCfg.rotationX * deg2rad;
      const ry = propCfg.rotationY * deg2rad;
      const rz = propCfg.rotationZ * deg2rad;

      if (propCfg.billboardMode !== 'fixed' && cameraPosWorld) {
        p.pivot.updateWorldMatrix(true, false);
        p.pivot.getWorldPosition(_propWorldPos);
        if (propCfg.billboardMode === 'cylinder_yaw') {
          const dx = cameraPosWorld.x - _propWorldPos.x;
          const dz = cameraPosWorld.z - _propWorldPos.z;
          const camYaw = Math.atan2(dx, dz);
          _propEuler.set(rx, camYaw + ry, rz, 'YXZ');
          p.pivot.quaternion.setFromEuler(_propEuler);
        } else {
          _propCamPos.copy(cameraPosWorld);
          _propLookMat.lookAt(_propCamPos, _propWorldPos, _propUp);
          _propQuat.setFromRotationMatrix(_propLookMat);
          _propEuler.set(rx, ry, rz, 'YXZ');
          _propQuatOffset.setFromEuler(_propEuler);
          _propQuat.multiply(_propQuatOffset);
          p.pivot.quaternion.copy(_propQuat);
        }
      } else {
        _propEuler.set(rx, ry, rz, 'YXZ');
        _propQuatOffset.setFromEuler(_propEuler);
        p.pivot.quaternion.copy(p.baseQuat).multiply(_propQuatOffset);
      }

      // Apply doubleSided, opacity, and emissiveBoost to prop materials
      for (let mi = 0; mi < p.materials.length; mi++) {
        const mat = p.materials[mi];
        if (mat.userData?.isProxyQuad) continue;

        const nextSide = propCfg.doubleSided ? THREE.DoubleSide : p.baseSides[mi];
        if (mat.side !== nextSide) {
          mat.side = nextSide;
          mat.needsUpdate = true;
        }

        const effAlpha = THREE.MathUtils.clamp(p.baseOpacities[mi] * propCfg.opacity, 0.01, 1.0);
        const wantTrans = p.baseTransparents[mi] || propCfg.opacity < 0.99;
        if (mat.transparent !== wantTrans) {
          mat.transparent = wantTrans;
          mat.depthWrite = !wantTrans;
          mat.needsUpdate = true;
        }
        mat.opacity = effAlpha;

        const lu = mat.userData?.stageMatUniforms as StageMaterialLocalUniforms | undefined;
        const base = mat.userData?.baseMaterialMeta as PMXMaterialMeta | undefined;
        if (lu) {
          lu.uMatDiffuse.value.w = effAlpha;
          lu.uMatTexCoef.value.set(propCfg.emissiveBoost, propCfg.emissiveBoost, propCfg.emissiveBoost, 1);
          const boostExtra = Math.max(0, propCfg.emissiveBoost - 1.0) * 0.25;
          if (base) {
            if (this.stageUniforms.uStageCpuLinearized.value > 0.5) {
              lu.uMatEmissive.value.set(
                srgbToLinearChannel(base.emissive[0] + boostExtra),
                srgbToLinearChannel(base.emissive[1] + boostExtra),
                srgbToLinearChannel(base.emissive[2] + boostExtra)
              );
            } else {
              lu.uMatEmissive.value.set(
                base.emissive[0] + boostExtra,
                base.emissive[1] + boostExtra,
                base.emissive[2] + boostExtra
              );
            }
          }
        }
      }
      p.appliedDirty = true;
      p.pivot.updateMatrix();
    }
  }

  private applyStageBoneGrants(
    model: LoadedMMDModel,
    restPos: THREE.Vector3[],
    restQuat: THREE.Quaternion[]
  ) {
    const grants = model.grants;
    const bones = model.bones;
    if (!grants || grants.length === 0 || bones.length === 0) return;

    while (_stgPreGrantQuats.length < grants.length) {
      _stgPreGrantQuats.push(new THREE.Quaternion());
    }
    for (let i = 0; i < grants.length; i++) {
      const g = grants[i];
      if (g.localGrant && g.parentIndex >= 0 && g.parentIndex < bones.length) {
        _stgPreGrantQuats[i].copy(bones[g.parentIndex].quaternion);
      }
    }

    for (let i = 0; i < grants.length; i++) {
      const g = grants[i];
      if (g.boneIndex < 0 || g.boneIndex >= bones.length || g.parentIndex < 0 || g.parentIndex >= bones.length) {
        continue;
      }
      const bone = bones[g.boneIndex];
      const parent = bones[g.parentIndex];

      if (g.grantRotation) {
        const srcQuat = g.localGrant ? _stgPreGrantQuats[i] : parent.quaternion;
        const pRestQ = restQuat[g.parentIndex];
        if (pRestQ) {
          _stgGrantDeltaQ.copy(pRestQ).invert().multiply(srcQuat);
        } else {
          _stgGrantDeltaQ.copy(srcQuat);
        }
        if (g.ratio < 0) _stgGrantDeltaQ.invert();
        if (_stgGrantDeltaQ.w < 0) {
          _stgGrantDeltaQ.set(-_stgGrantDeltaQ.x, -_stgGrantDeltaQ.y, -_stgGrantDeltaQ.z, -_stgGrantDeltaQ.w);
        }
        const absRatio = Math.abs(g.ratio);
        if (absRatio <= 1.0) {
          _stgGrantLerpQ.identity().slerp(_stgGrantDeltaQ, absRatio);
        } else {
          const halfAngle = Math.acos(THREE.MathUtils.clamp(_stgGrantDeltaQ.w, -1, 1));
          const sinHalf = Math.sqrt(Math.max(0, 1 - _stgGrantDeltaQ.w * _stgGrantDeltaQ.w));
          if (sinHalf > 1e-5) {
            _stgGrantAxis.set(_stgGrantDeltaQ.x / sinHalf, _stgGrantDeltaQ.y / sinHalf, _stgGrantDeltaQ.z / sinHalf);
            _stgGrantLerpQ.setFromAxisAngle(_stgGrantAxis, halfAngle * 2 * absRatio);
          } else {
            _stgGrantLerpQ.identity();
          }
        }
        bone.quaternion.multiply(_stgGrantLerpQ);
      }

      if (g.grantTranslation && restPos[g.parentIndex]) {
        _stgPosB.copy(parent.position).sub(restPos[g.parentIndex]).multiplyScalar(g.ratio);
        bone.position.add(_stgPosB);
      }
    }
  }

  updateImportedStageFrame(
    timeSec: number,
    alCfg: StageAutoLuminousConfig | undefined,
    lightDirView: THREE.Vector3,
    lightColor: THREE.Color,
    propCfg?: StagePropTransformConfig,
    cameraPosWorld?: THREE.Vector3,
    hemiSky?: THREE.Color,
    hemiGround?: THREE.Color
  ) {
    const cfg = alCfg ?? DEFAULT_STAGE_AUTO_LUMINOUS_CONFIG;
    syncStageShaderUniforms(this.stageUniforms, cfg, lightDirView, lightColor, hemiSky, hemiGround);

    if (!this.importedStageObj) return;
    this.lastAppliedStageScale = cfg.stageScale;
    const xformChanged =
      !Number.isFinite(this.lastAppliedStageScaleCheck) ||
      Math.abs(cfg.stageScale - this.lastAppliedStageScaleCheck) > 1e-5 ||
      Math.abs(cfg.stageOffsetY - this.lastAppliedStageOffsetY) > 1e-5;
    if (xformChanged) {
      this.importedStageObj.scale.setScalar(this.importedStageBaseScale * cfg.stageScale);
      this.importedStageObj.position.y = this.importedStageBasePos.y + cfg.stageOffsetY;
      this.lastAppliedStageScaleCheck = cfg.stageScale;
      this.lastAppliedStageOffsetY = cfg.stageOffsetY;
    }

    const wantDouble = Boolean(cfg.doubleSidedStage);
    const sideChanged = this.lastStageDoubleSided !== wantDouble;
    this.lastStageDoubleSided = wantDouble;

    const receiveShadow = Boolean(cfg.stageShadowReceive);
    const shadowChanged = this.lastStageReceiveShadow !== receiveShadow;
    this.lastStageReceiveShadow = receiveShadow;

    const olEnabled = Boolean(cfg.objectLuminousEnabled);
    const olTarget = cfg.objectLuminousTarget === 'selected_prop' ? 'selected_prop' : 'stage';
    const olActiveProp = this.activeStagePropId ?? this.importedStageProps[0]?.id ?? '';
    const olSig = `${olEnabled ? 1 : 0}|${olTarget}|${olTarget === 'selected_prop' ? olActiveProp : 'all'}`;
    if (olSig !== this.lastOLTargetSig) {
      this.lastOLTargetSig = olSig;
      if (!olEnabled || olTarget === 'stage' || olActiveProp === 'all' || this.importedStageProps.length === 0) {
        const val = olEnabled ? 1.0 : 0.0;
        for (let i = 0; i < this.importedStageMaterialList.length; i++) {
          const lu = this.importedStageMaterialList[i].userData?.stageMatUniforms as StageMaterialLocalUniforms | undefined;
          if (lu?.uMatObjectLuminous) lu.uMatObjectLuminous.value = val;
        }
      } else {
        for (let i = 0; i < this.importedStageMaterialList.length; i++) {
          const lu = this.importedStageMaterialList[i].userData?.stageMatUniforms as StageMaterialLocalUniforms | undefined;
          if (lu?.uMatObjectLuminous) lu.uMatObjectLuminous.value = 0.0;
        }
        for (let pi = 0; pi < this.importedStageProps.length; pi++) {
          const p = this.importedStageProps[pi];
          if (p.id !== olActiveProp) continue;
          for (let mi = 0; mi < p.materials.length; mi++) {
            const lu = p.materials[mi].userData?.stageMatUniforms as StageMaterialLocalUniforms | undefined;
            if (lu?.uMatObjectLuminous) lu.uMatObjectLuminous.value = 1.0;
          }
        }
      }
    }

    const stageModel = this.importedStageModel;
    const hasStageVmd = Boolean(this.importedStageVMD);
    const hasMorphOverrides = this.importedStageMorphOverrides.size > 0;
    const needsAnimPass = hasStageVmd || hasMorphOverrides || this.importedStageNeedsAnimReset;

    if (sideChanged || needsAnimPass) {
      for (let i = 0; i < this.importedStageMaterialList.length; i++) {
        const m = this.importedStageMaterialList[i];
        if (sideChanged) {
          const nextSide = wantDouble
            ? THREE.DoubleSide
            : ((m.userData?.defaultSide as THREE.Side | undefined) ?? THREE.FrontSide);
          if (m.side !== nextSide) {
            m.side = nextSide;
            m.needsUpdate = true;
          }
        }
        if (needsAnimPass && m.userData?.stageMatUniforms) {
          const lu = m.userData.stageMatUniforms as StageMaterialLocalUniforms;
          const base = m.userData.baseMaterialMeta as PMXMaterialMeta | undefined;
          if (base) {
            // Reset in sRGB so applyMaterialMorphPass composes identically to PMX, then convert below if CPU-linearized
            lu.uMatDiffuse.value.set(base.diffuse[0], base.diffuse[1], base.diffuse[2], base.diffuse[3]);
            lu.uMatAmbient.value.set(base.ambient[0], base.ambient[1], base.ambient[2]);
            lu.uMatSpecular.value.set(base.specular[0], base.specular[1], base.specular[2]);
            lu.uMatSpecPower.value = base.specularPower;
            lu.uMatEmissive.value.set(base.emissive[0], base.emissive[1], base.emissive[2]);
            lu.uMatTexCoef.value.set(1, 1, 1, 1);
            lu.uMatSphereCoef.value.set(1, 1, 1, 1);
          }
        }
      }
    }

    if (shadowChanged && stageModel) {
      for (let smi = 0; smi < stageModel.skinnedMeshes.length; smi++) {
        stageModel.skinnedMeshes[smi].receiveShadow = receiveShadow;
      }
    }

    const activePropCfg = propCfg ?? DEFAULT_STAGE_PROP_CONFIG;
    if (!stageModel || !needsAnimPass) {
      if (this.importedStageProps.length > 0) {
        this.applyStagePropTransforms(activePropCfg, cameraPosWorld);
      }
      if (xformChanged) {
        this.importedStageObj.updateMatrixWorld(true);
      }
      return;
    }

    this.importedStageNeedsAnimReset = hasStageVmd || hasMorphOverrides;

    const mesh = stageModel.skinnedMeshes[0];
    if (mesh) mesh.receiveShadow = receiveShadow;

    // 1. Reset stage bones to rest pose
    const bones = stageModel.bones;
    for (let i = 0; i < bones.length; i++) {
      if (this.importedStageBoneRestPos[i]) bones[i].position.copy(this.importedStageBoneRestPos[i]);
      if (this.importedStageBoneRestQuat[i]) bones[i].quaternion.copy(this.importedStageBoneRestQuat[i]);
    }

    // 2. Reset vertex morph influences
    if (mesh?.morphTargetInfluences) {
      mesh.morphTargetInfluences.fill(0);
    }

    // 3. Reset UV buffer if previously modified by UV morph
    if (this.importedStageUVDirty && this.importedStageBaseUV && mesh) {
      const uvAttr = mesh.geometry.getAttribute('uv') as THREE.BufferAttribute | undefined;
      if (uvAttr) {
        (uvAttr.array as Float32Array).set(this.importedStageBaseUV);
        uvAttr.needsUpdate = true;
      }
      this.importedStageUVDirty = false;
    }

    // 4. Evaluate Stage VMD (bones + morphs) & manual morph overrides
    const pmxMorphs = stageModel.pmxMorphs ?? [];
    const totalMorphs = pmxMorphs.length;
    const weights = this.importedStageMorphWeights;
    weights.fill(0, 0, Math.min(weights.length, totalMorphs));

    const vmd = this.importedStageVMD;
    const vmdFrame = vmd ? ((timeSec * cfg.stageMorphSpeed) % Math.max(0.04, vmd.duration)) * 30 : 0;

    if (vmd && bones.length > 0) {
      for (let t = 0; t < this.compiledStageBoneTracks.length; t++) {
        const track = this.compiledStageBoneTracks[t];
        const bone = bones[track.boneIndex];
        const kfs = track.kfs;
        if (vmdFrame <= kfs[0].frame || kfs.length === 1) {
          _stgPosA.set(kfs[0].position[0], kfs[0].position[1], kfs[0].position[2]);
          _stgQuatA.set(kfs[0].quaternion[0], kfs[0].quaternion[1], kfs[0].quaternion[2], kfs[0].quaternion[3]);
        } else if (vmdFrame >= kfs[kfs.length - 1].frame) {
          const last = kfs[kfs.length - 1];
          _stgPosA.set(last.position[0], last.position[1], last.position[2]);
          _stgQuatA.set(last.quaternion[0], last.quaternion[1], last.quaternion[2], last.quaternion[3]);
        } else {
          let lo = 0;
          let hi = kfs.length - 1;
          while (lo <= hi) {
            const mid = (lo + hi) >> 1;
            if (kfs[mid].frame <= vmdFrame) lo = mid + 1;
            else hi = mid - 1;
          }
          const k0 = kfs[Math.max(0, lo - 1)];
          const k1 = kfs[Math.min(kfs.length - 1, lo)];
          const span = Math.max(1e-5, k1.frame - k0.frame);
          const rawT = THREE.MathUtils.clamp((vmdFrame - k0.frame) / span, 0, 1);
          const ip = k1.interp;
          const tx = ip ? evalMmdBezier(ip[0], ip[4], ip[8], ip[12], rawT) : rawT;
          const ty = ip ? evalMmdBezier(ip[1], ip[5], ip[9], ip[13], rawT) : rawT;
          const tz = ip ? evalMmdBezier(ip[2], ip[6], ip[10], ip[14], rawT) : rawT;
          const tr = ip ? evalMmdBezier(ip[3], ip[7], ip[11], ip[15], rawT) : rawT;
          _stgPosA.set(
            THREE.MathUtils.lerp(k0.position[0], k1.position[0], tx),
            THREE.MathUtils.lerp(k0.position[1], k1.position[1], ty),
            THREE.MathUtils.lerp(k0.position[2], k1.position[2], tz)
          );
          _stgQuatA.set(k0.quaternion[0], k0.quaternion[1], k0.quaternion[2], k0.quaternion[3]);
          _stgQuatB.set(k1.quaternion[0], k1.quaternion[1], k1.quaternion[2], k1.quaternion[3]);
          if (_stgQuatA.dot(_stgQuatB) < 0) _stgQuatB.set(-_stgQuatB.x, -_stgQuatB.y, -_stgQuatB.z, -_stgQuatB.w);
          _stgQuatA.slerp(_stgQuatB, tr);
        }
        bone.position.add(_stgPosA);
        bone.quaternion.multiply(_stgQuatA);
      }
    }

    // Collect morph weights from precompiled VMD tracks + manual overrides
    if (vmd) {
      for (let t = 0; t < this.compiledStageMorphTracks.length; t++) {
        const track = this.compiledStageMorphTracks[t];
        const mkfs = track.kfs;
        let w = 0;
        if (vmdFrame <= mkfs[0].frame || mkfs.length === 1) {
          w = mkfs[0].weight;
        } else if (vmdFrame >= mkfs[mkfs.length - 1].frame) {
          w = mkfs[mkfs.length - 1].weight;
        } else {
          let lo = 0;
          let hi = mkfs.length - 1;
          while (lo <= hi) {
            const mid = (lo + hi) >> 1;
            if (mkfs[mid].frame <= vmdFrame) lo = mid + 1;
            else hi = mid - 1;
          }
          const k0 = mkfs[Math.max(0, lo - 1)];
          const k1 = mkfs[Math.min(mkfs.length - 1, lo)];
          const tFrac = THREE.MathUtils.clamp((vmdFrame - k0.frame) / Math.max(1e-5, k1.frame - k0.frame), 0, 1);
          w = THREE.MathUtils.lerp(k0.weight, k1.weight, tFrac);
        }
        weights[track.morphIndex] = w;
      }
    }
    if (this.importedStageMorphOverrides.size > 0) {
      for (let i = 0; i < totalMorphs; i++) {
        const ov = this.importedStageMorphOverrides.get(pmxMorphs[i].name);
        if (ov !== undefined) weights[i] = ov;
      }
    }

    // Expand Group morphs (type 0) -> accumulate child weights
    for (let i = 0; i < totalMorphs; i++) {
      const pm = pmxMorphs[i];
      const w = weights[i];
      if (pm.type !== 0 || Math.abs(w) < 1e-4 || !pm.groupOffsets) continue;
      for (let k = 0; k < pm.groupOffsets.length; k++) {
        const g = pm.groupOffsets[k];
        if (g.morphIndex >= 0 && g.morphIndex < totalMorphs && g.morphIndex !== i) {
          weights[g.morphIndex] += w * g.ratio;
        }
      }
    }

    // Apply Vertex, Bone, UV morphs + Material Multiply pass, then Material Additive pass
    let uvModified = false;
    for (let pass = 0; pass < 2; pass++) {
      for (let i = 0; i < totalMorphs; i++) {
        const w = weights[i];
        if (Math.abs(w) < 1e-4) continue;
        const pm = pmxMorphs[i];

        if (pass === 0) {
          if (pm.type === 1 && pm.vertexMorphIndex !== undefined && mesh?.morphTargetInfluences) {
            mesh.morphTargetInfluences[pm.vertexMorphIndex] = THREE.MathUtils.clamp(w, 0, 1.5);
          } else if (pm.type === 2 && pm.boneOffsets) {
            for (let k = 0; k < pm.boneOffsets.length; k++) {
              const bo = pm.boneOffsets[k];
              if (bo.boneIndex < 0 || bo.boneIndex >= bones.length) continue;
              const bone = bones[bo.boneIndex];
              bone.position.x += bo.translation[0] * w;
              bone.position.y += bo.translation[1] * w;
              bone.position.z += bo.translation[2] * w;
              _stgMorphQuat.set(bo.rotation[0], bo.rotation[1], bo.rotation[2], bo.rotation[3]);
              _stgQuatB.set(0, 0, 0, 1).slerp(_stgMorphQuat, THREE.MathUtils.clamp(w, 0, 1.5));
              bone.quaternion.multiply(_stgQuatB);
            }
          } else if (pm.type === 3 && pm.uvOffsets && this.importedStageBaseUV && mesh) {
            const uvAttr = mesh.geometry.getAttribute('uv') as THREE.BufferAttribute | undefined;
            const uvOffsets: PMXUVMorphOffset[] = pm.uvOffsets;
            if (uvAttr) {
              const arr = uvAttr.array as Float32Array;
              for (let k = 0; k < uvOffsets.length; k++) {
                const uo: PMXUVMorphOffset = uvOffsets[k];
                const idx = uo.vertexIndex * 2;
                if (idx + 1 < arr.length) {
                  arr[idx] += uo.uvDelta[0] * w;
                  arr[idx + 1] += uo.uvDelta[1] * w;
                  uvModified = true;
                }
              }
            }
          } else if (pm.type === 8 && pm.materialOffsets) {
            this.applyMaterialMorphPass(pm, w, 0);
          }
        } else if (pm.type === 8 && pm.materialOffsets) {
          this.applyMaterialMorphPass(pm, w, 1);
        }
      }
    }

    if (this.stageUniforms.uStageCpuLinearized.value > 0.5) {
      for (let i = 0; i < this.importedStageMaterialList.length; i++) {
        const lu = this.importedStageMaterialList[i].userData?.stageMatUniforms as
          | StageMaterialLocalUniforms
          | undefined;
        if (!lu) continue;
        lu.uMatDiffuse.value.set(
          srgbToLinearChannel(lu.uMatDiffuse.value.x),
          srgbToLinearChannel(lu.uMatDiffuse.value.y),
          srgbToLinearChannel(lu.uMatDiffuse.value.z),
          lu.uMatDiffuse.value.w
        );
        lu.uMatAmbient.value.set(
          srgbToLinearChannel(lu.uMatAmbient.value.x),
          srgbToLinearChannel(lu.uMatAmbient.value.y),
          srgbToLinearChannel(lu.uMatAmbient.value.z)
        );
        lu.uMatSpecular.value.set(
          srgbToLinearChannel(lu.uMatSpecular.value.x),
          srgbToLinearChannel(lu.uMatSpecular.value.y),
          srgbToLinearChannel(lu.uMatSpecular.value.z)
        );
        lu.uMatEmissive.value.set(
          srgbToLinearChannel(lu.uMatEmissive.value.x),
          srgbToLinearChannel(lu.uMatEmissive.value.y),
          srgbToLinearChannel(lu.uMatEmissive.value.z)
        );
      }
    }

    if (uvModified && mesh) {
      const uvAttr = mesh.geometry.getAttribute('uv') as THREE.BufferAttribute | undefined;
      if (uvAttr) uvAttr.needsUpdate = true;
      this.importedStageUVDirty = true;
    }

    if (bones.length > 0) {
      this.applyStageBoneGrants(stageModel, this.importedStageBoneRestPos, this.importedStageBoneRestQuat);
      for (let i = 0; i < bones.length; i++) bones[i].updateMatrix();
      stageModel.root.updateMatrixWorld(true);
    }

    // Animate companion PMX stage models if Stage VMD or PMX bone grants target their bones
    if (this.importedStageExtraModels.length > 0) {
      for (let eIdx = 0; eIdx < this.importedStageExtraModels.length; eIdx++) {
        const em = this.importedStageExtraModels[eIdx];
        const eBones = em.bones;
        const restPos = this.importedExtraBoneRestPos[eIdx];
        const restQuat = this.importedExtraBoneRestQuat[eIdx];
        const hasExtraGrants = em.grants && em.grants.length > 0;
        if ((vmd || hasExtraGrants) && eBones.length > 0 && restPos && restQuat) {
          for (let b = 0; b < eBones.length; b++) {
            if (restPos[b]) eBones[b].position.copy(restPos[b]);
            if (restQuat[b]) eBones[b].quaternion.copy(restQuat[b]);
          }
          if (vmd) {
            const extraTracks = this.compiledStageExtraBoneTracks[eIdx] ?? [];
            for (let t = 0; t < extraTracks.length; t++) {
              const trk = extraTracks[t];
              const bone = eBones[trk.boneIndex];
              const kfs = trk.kfs;
              if (vmdFrame <= kfs[0].frame || kfs.length === 1) {
                _stgPosA.set(kfs[0].position[0], kfs[0].position[1], kfs[0].position[2]);
                _stgQuatA.set(kfs[0].quaternion[0], kfs[0].quaternion[1], kfs[0].quaternion[2], kfs[0].quaternion[3]);
              } else if (vmdFrame >= kfs[kfs.length - 1].frame) {
                const last = kfs[kfs.length - 1];
                _stgPosA.set(last.position[0], last.position[1], last.position[2]);
                _stgQuatA.set(last.quaternion[0], last.quaternion[1], last.quaternion[2], last.quaternion[3]);
              } else {
                let lo = 0;
                let hi = kfs.length - 1;
                while (lo <= hi) {
                  const mid = (lo + hi) >> 1;
                  if (kfs[mid].frame <= vmdFrame) lo = mid + 1;
                  else hi = mid - 1;
                }
                const k0 = kfs[Math.max(0, lo - 1)];
                const k1 = kfs[Math.min(kfs.length - 1, lo)];
                const span = Math.max(1e-5, k1.frame - k0.frame);
                const rawT = THREE.MathUtils.clamp((vmdFrame - k0.frame) / span, 0, 1);
                _stgPosA.set(
                  THREE.MathUtils.lerp(k0.position[0], k1.position[0], rawT),
                  THREE.MathUtils.lerp(k0.position[1], k1.position[1], rawT),
                  THREE.MathUtils.lerp(k0.position[2], k1.position[2], rawT)
                );
                _stgQuatA.set(k0.quaternion[0], k0.quaternion[1], k0.quaternion[2], k0.quaternion[3]);
                _stgQuatB.set(k1.quaternion[0], k1.quaternion[1], k1.quaternion[2], k1.quaternion[3]);
                if (_stgQuatA.dot(_stgQuatB) < 0) _stgQuatB.set(-_stgQuatB.x, -_stgQuatB.y, -_stgQuatB.z, -_stgQuatB.w);
                _stgQuatA.slerp(_stgQuatB, rawT);
              }
              bone.position.add(_stgPosA);
              bone.quaternion.multiply(_stgQuatA);
            }
          }
          if (hasExtraGrants) {
            this.applyStageBoneGrants(em, restPos, restQuat);
          }
          for (let b = 0; b < eBones.length; b++) eBones[b].updateMatrix();
          em.root.updateMatrixWorld(true);
        }
      }
    }

    // Apply Stage Props & Billboard transforms AFTER material morphs & CPU linearization so emissive/opacity compose cleanly
    if (this.importedStageProps.length > 0) {
      this.applyStagePropTransforms(activePropCfg, cameraPosWorld);
    }
  }

  private applyMaterialMorphPass(pm: PMXMorphDef, w: number, targetOp: 0 | 1) {
    if (!pm.materialOffsets) return;
    const mats = this.importedStageMaterialList;
    for (let k = 0; k < pm.materialOffsets.length; k++) {
      const mo = pm.materialOffsets[k];
      if (mo.op !== targetOp) continue;
      const start = mo.materialIndex === -1 ? 0 : mo.materialIndex;
      const end = mo.materialIndex === -1 ? mats.length : mo.materialIndex + 1;
      for (let mIdx = start; mIdx < end && mIdx < mats.length; mIdx++) {
        if (mIdx < 0) continue;
        const lu = mats[mIdx].userData?.stageMatUniforms as StageMaterialLocalUniforms | undefined;
        if (!lu) continue;
        if (targetOp === 0) {
          lu.uMatDiffuse.value.x *= THREE.MathUtils.lerp(1, mo.diffuse[0], w);
          lu.uMatDiffuse.value.y *= THREE.MathUtils.lerp(1, mo.diffuse[1], w);
          lu.uMatDiffuse.value.z *= THREE.MathUtils.lerp(1, mo.diffuse[2], w);
          lu.uMatDiffuse.value.w *= THREE.MathUtils.lerp(1, mo.diffuse[3], w);
          lu.uMatSpecular.value.x *= THREE.MathUtils.lerp(1, mo.specular[0], w);
          lu.uMatSpecular.value.y *= THREE.MathUtils.lerp(1, mo.specular[1], w);
          lu.uMatSpecular.value.z *= THREE.MathUtils.lerp(1, mo.specular[2], w);
          lu.uMatSpecPower.value *= THREE.MathUtils.lerp(1, mo.specularPower, w);
          lu.uMatAmbient.value.x *= THREE.MathUtils.lerp(1, mo.ambient[0], w);
          lu.uMatAmbient.value.y *= THREE.MathUtils.lerp(1, mo.ambient[1], w);
          lu.uMatAmbient.value.z *= THREE.MathUtils.lerp(1, mo.ambient[2], w);
          lu.uMatTexCoef.value.x *= THREE.MathUtils.lerp(1, mo.texCoef[0], w);
          lu.uMatTexCoef.value.y *= THREE.MathUtils.lerp(1, mo.texCoef[1], w);
          lu.uMatTexCoef.value.z *= THREE.MathUtils.lerp(1, mo.texCoef[2], w);
          lu.uMatTexCoef.value.w *= THREE.MathUtils.lerp(1, mo.texCoef[3], w);
          lu.uMatSphereCoef.value.x *= THREE.MathUtils.lerp(1, mo.sphereCoef[0], w);
          lu.uMatSphereCoef.value.y *= THREE.MathUtils.lerp(1, mo.sphereCoef[1], w);
          lu.uMatSphereCoef.value.z *= THREE.MathUtils.lerp(1, mo.sphereCoef[2], w);
          lu.uMatSphereCoef.value.w *= THREE.MathUtils.lerp(1, mo.sphereCoef[3], w);
        } else {
          lu.uMatDiffuse.value.x = Math.max(0, lu.uMatDiffuse.value.x + mo.diffuse[0] * w);
          lu.uMatDiffuse.value.y = Math.max(0, lu.uMatDiffuse.value.y + mo.diffuse[1] * w);
          lu.uMatDiffuse.value.z = Math.max(0, lu.uMatDiffuse.value.z + mo.diffuse[2] * w);
          lu.uMatDiffuse.value.w = THREE.MathUtils.clamp(lu.uMatDiffuse.value.w + mo.diffuse[3] * w, 0, 1);
          lu.uMatSpecular.value.x = Math.max(0, lu.uMatSpecular.value.x + mo.specular[0] * w);
          lu.uMatSpecular.value.y = Math.max(0, lu.uMatSpecular.value.y + mo.specular[1] * w);
          lu.uMatSpecular.value.z = Math.max(0, lu.uMatSpecular.value.z + mo.specular[2] * w);
          lu.uMatSpecPower.value = Math.max(0, lu.uMatSpecPower.value + mo.specularPower * w);
          lu.uMatAmbient.value.x = Math.max(0, lu.uMatAmbient.value.x + mo.ambient[0] * w);
          lu.uMatAmbient.value.y = Math.max(0, lu.uMatAmbient.value.y + mo.ambient[1] * w);
          lu.uMatAmbient.value.z = Math.max(0, lu.uMatAmbient.value.z + mo.ambient[2] * w);
          lu.uMatTexCoef.value.x = Math.max(0, lu.uMatTexCoef.value.x + mo.texCoef[0] * w);
          lu.uMatTexCoef.value.y = Math.max(0, lu.uMatTexCoef.value.y + mo.texCoef[1] * w);
          lu.uMatTexCoef.value.z = Math.max(0, lu.uMatTexCoef.value.z + mo.texCoef[2] * w);
          lu.uMatTexCoef.value.w = THREE.MathUtils.clamp(lu.uMatTexCoef.value.w + mo.texCoef[3] * w, 0, 1);
          lu.uMatSphereCoef.value.x = Math.max(0, lu.uMatSphereCoef.value.x + mo.sphereCoef[0] * w);
          lu.uMatSphereCoef.value.y = Math.max(0, lu.uMatSphereCoef.value.y + mo.sphereCoef[1] * w);
          lu.uMatSphereCoef.value.z = Math.max(0, lu.uMatSphereCoef.value.z + mo.sphereCoef[2] * w);
          lu.uMatSphereCoef.value.w = THREE.MathUtils.clamp(lu.uMatSphereCoef.value.w + mo.sphereCoef[3] * w, 0, 1);
        }
      }
    }
  }

  clearImportedStage() {
    const texToDispose = new Set<THREE.Texture>();
    const collectTex = (t: unknown) => {
      if (t && (t as THREE.Texture).isTexture && !(t as THREE.Texture).userData?.isSharedDummy) {
        texToDispose.add(t as THREE.Texture);
      }
    };
    while (this.importedStageGroup.children.length > 0) {
      const obj = this.importedStageGroup.children[0];
      this.importedStageGroup.remove(obj);
      obj.traverse((child) => {
        const mesh = child as THREE.Mesh;
        if (mesh.geometry) mesh.geometry.dispose();
        if ((mesh as THREE.SkinnedMesh).isSkinnedMesh) {
          (mesh as THREE.SkinnedMesh).skeleton?.dispose();
        }
        if (mesh.material) {
          const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
          mats.forEach((m) => {
            const anyM = m as unknown as Record<string, unknown>;
            collectTex(anyM.map);
            collectTex(anyM.emissiveMap);
            collectTex(anyM.alphaMap);
            collectTex(anyM.normalMap);
            collectTex(anyM.roughnessMap);
            collectTex(anyM.metalnessMap);
            collectTex(anyM.aoMap);
            collectTex(anyM.bumpMap);
            collectTex(anyM.lightMap);
            collectTex((m.userData?.stageMatUniforms as StageMaterialLocalUniforms | undefined)?.uMatSphereMap?.value);
            m.dispose();
          });
        }
      });
    }
    texToDispose.forEach((t) => t.dispose());
    for (let wi = 0; wi < this.wallReflectors.length; wi++) {
      const wr = this.wallReflectors[wi];
      wr.parent?.remove(wr);
      wr.geometry.dispose();
      wr.dispose();
    }
    this.wallReflectors = [];
    if (this.stageReflector) {
      this.stageReflectorGroup.remove(this.stageReflector);
      this.stageReflector.geometry.dispose();
      this.stageReflector.dispose();
      this.stageReflector = null;
      this.stageReflectorUniforms = null;
      this.lastReflTexW = 0;
      this.lastReflTexH = 0;
    }
    this.lastReflState = null;
    this.reflActive = false;
    this.importedStageObj = null;
    this.importedStageModel = null;
    this.importedStageExtraModels = [];
    this.importedStageVMD = null;
    this.compiledStageBoneTracks = [];
    this.compiledStageExtraBoneTracks = [];
    this.compiledStageMorphTracks = [];
    this.importedStageKind = null;
    this.importedStageBaseScale = 1.0;
    this.lastAppliedStageScale = 1.0;
    this.importedStageBasePos.set(0, 0, 0);
    this.importedStageLocalBox.makeEmpty();
    this.importedStageMorphOverrides.clear();
    this.importedStageBoneRestPos = [];
    this.importedStageBoneRestQuat = [];
    this.importedStageMaterialList = [];
    this.importedStageBaseUV = null;
    this.importedStageUVDirty = false;
    this.importedHasALMaterials = false;
    this.importedHasNeonHintMaterials = false;
    this.importedDetectedMirrorProxy = false;
    this.importedMirrorLocalY = null;
    this.importedDetectedFloorY = null;
    this.reflHasCamMat = false;
    this.lastStageDoubleSided = null;
    this.lastHideMirrorProxyQuads = null;
    this.importedPartCount = 0;
    this.lastAppliedStageOffsetY = NaN;
    this.lastAppliedStageScaleCheck = NaN;
    this.lastStageReceiveShadow = null;
    this.importedStageNeedsAnimReset = false;
    this.importedStageProps = [];
    this.activeStagePropId = null;
    this.lastOLTargetSig = '';
    this.importedExtraBoneRestPos = [];
    this.importedExtraBoneRestQuat = [];
    this.stageBVH = null;
  }

  private isStageTriMaterialValid(
    matIdx: number,
    minAlpha: number,
    excludeEmissiveFloorDecals = false
  ): boolean {
    if (matIdx < 0 || matIdx >= this.importedStageMaterialList.length) return true;
    const hitMat = this.importedStageMaterialList[matIdx];
    if (!hitMat) return true;
    if (!hitMat.visible || hitMat.userData?.isProxyQuad || hitMat.userData?.isSkydome) return false;
    if (excludeEmissiveFloorDecals) {
      const meta = hitMat.userData?.baseMaterialMeta as PMXMaterialMeta | undefined;
      if (meta?.isAutoLuminous || hitMat.userData?.isLiveScreenBmp) return false;
    }
    if (hitMat.transparent) {
      const lu = hitMat.userData?.stageMatUniforms as StageMaterialLocalUniforms | undefined;
      const matAlpha = lu ? lu.uMatDiffuse.value.w : hitMat.opacity;
      if (matAlpha < minAlpha) return false;
    }
    return true;
  }

  private rebuildImportedStageSpatialIndex() {
    this.stageBVH = null;
    this.importedStageHasEnclosedWalls = false;
    this.importedStageHasEnclosedCeiling = false;
    const rootObj = this.importedStageObj;
    if (!rootObj) return;

    rootObj.updateMatrixWorld(true);
    const invObj = new THREE.Matrix4().copy(rootObj.matrixWorld).invert();
    const meshToObj = new THREE.Matrix4();
    const va = new THREE.Vector3();
    const vb = new THREE.Vector3();
    const vc = new THREE.Vector3();
    const e1 = new THREE.Vector3();
    const e2 = new THREE.Vector3();
    const norm = new THREE.Vector3();

    const matIndexLookup = new Map<THREE.Material, number>();
    for (let i = 0; i < this.importedStageMaterialList.length; i++) {
      matIndexLookup.set(this.importedStageMaterialList[i], i);
    }

    // First pass: count upper-bound valid triangles (ignore enclosing Skydomes)
    let maxTris = 0;
    const meshes: THREE.Mesh[] = [];
    rootObj.traverse((child) => {
      const mesh = child as THREE.Mesh;
      if (!mesh.isMesh || !mesh.geometry || mesh.userData?.isSkydome) return;
      const posAttr = mesh.geometry.getAttribute('position') as THREE.BufferAttribute | undefined;
      if (!posAttr || posAttr.count < 3) return;
      const indexAttr = mesh.geometry.getIndex();
      const idxCount = indexAttr ? indexAttr.count : posAttr.count;
      if (idxCount < 3) return;
      meshes.push(mesh);
      maxTris += Math.floor(idxCount / 3);
    });
    if (maxTris === 0) return;

    const verts = new Float32Array(maxTris * 9);
    const normalY = new Float32Array(maxTris);
    const triMatIdx = new Int32Array(maxTris);
    const triCentroids = new Float32Array(maxTris * 3);
    const triBounds = new Float32Array(maxTris * 6);
    let triCount = 0;

    for (let mi = 0; mi < meshes.length; mi++) {
      const mesh = meshes[mi];
      meshToObj.multiplyMatrices(invObj, mesh.matrixWorld);
      const posAttr = mesh.geometry.getAttribute('position') as THREE.BufferAttribute;
      const indexAttr = mesh.geometry.getIndex();
      const totalIndices = indexAttr ? indexAttr.count : posAttr.count;
      const arr = Array.isArray(mesh.material) ? mesh.material : mesh.material ? [mesh.material] : [];
      const groups = mesh.geometry.groups;

      const emitGroup = (start: number, count: number, localMatIdx: number) => {
        const mat = arr[localMatIdx] ?? arr[0];
        if (mat?.userData?.proxyKind === 'dummy' || mat?.userData?.isSkydome) return;
        const gMatIdx = mat ? (matIndexLookup.get(mat) ?? -1) : -1;
        const end = Math.min(totalIndices, start + count);
        for (let k = start; k + 2 < end; k += 3) {
          const i0 = indexAttr ? indexAttr.getX(k) : k;
          const i1 = indexAttr ? indexAttr.getX(k + 1) : k + 1;
          const i2 = indexAttr ? indexAttr.getX(k + 2) : k + 2;
          if (i0 >= posAttr.count || i1 >= posAttr.count || i2 >= posAttr.count) continue;

          va.fromBufferAttribute(posAttr, i0).applyMatrix4(meshToObj);
          vb.fromBufferAttribute(posAttr, i1).applyMatrix4(meshToObj);
          vc.fromBufferAttribute(posAttr, i2).applyMatrix4(meshToObj);
          e1.subVectors(vb, va);
          e2.subVectors(vc, va);
          norm.crossVectors(e1, e2);
          const areaSq = norm.lengthSq();
          if (areaSq <= 1e-12) continue;
          const nyVal = norm.y / Math.sqrt(areaSq);

          const vBase = triCount * 9;
          verts[vBase] = va.x;
          verts[vBase + 1] = va.y;
          verts[vBase + 2] = va.z;
          verts[vBase + 3] = vb.x;
          verts[vBase + 4] = vb.y;
          verts[vBase + 5] = vb.z;
          verts[vBase + 6] = vc.x;
          verts[vBase + 7] = vc.y;
          verts[vBase + 8] = vc.z;

          normalY[triCount] = nyVal;
          triMatIdx[triCount] = gMatIdx;

          const cBase = triCount * 3;
          triCentroids[cBase] = (va.x + vb.x + vc.x) * (1 / 3);
          triCentroids[cBase + 1] = (va.y + vb.y + vc.y) * (1 / 3);
          triCentroids[cBase + 2] = (va.z + vb.z + vc.z) * (1 / 3);

          const bBase = triCount * 6;
          triBounds[bBase] = Math.min(va.x, vb.x, vc.x);
          triBounds[bBase + 1] = Math.min(va.y, vb.y, vc.y);
          triBounds[bBase + 2] = Math.min(va.z, vb.z, vc.z);
          triBounds[bBase + 3] = Math.max(va.x, vb.x, vc.x);
          triBounds[bBase + 4] = Math.max(va.y, vb.y, vc.y);
          triBounds[bBase + 5] = Math.max(va.z, vb.z, vc.z);

          triCount++;
        }
      };

      if (groups.length > 0) {
        for (let g = 0; g < groups.length; g++) {
          emitGroup(groups[g].start, groups[g].count, groups[g].materialIndex ?? 0);
        }
      } else {
        emitGroup(0, totalIndices, 0);
      }
    }

    if (triCount === 0) return;

    const triOrder = new Int32Array(triCount);
    for (let i = 0; i < triCount; i++) triOrder[i] = i;

    let cap = Math.max(64, Math.ceil(triCount * 0.55) + 64);
    let nodeBounds = new Float32Array(cap * 6);
    let nodeLeftOrFirst = new Int32Array(cap);
    let nodeRight = new Int32Array(cap);
    let nodeTriCount = new Int32Array(cap);
    let nodeCount = 0;

    const growNodes = () => {
      const nextCap = cap * 2;
      const nb = new Float32Array(nextCap * 6);
      nb.set(nodeBounds);
      nodeBounds = nb;
      const nl = new Int32Array(nextCap);
      nl.set(nodeLeftOrFirst);
      nodeLeftOrFirst = nl;
      const nr = new Int32Array(nextCap);
      nr.set(nodeRight);
      nodeRight = nr;
      const nt = new Int32Array(nextCap);
      nt.set(nodeTriCount);
      nodeTriCount = nt;
      cap = nextCap;
    };

    const allocNode = (): number => {
      if (nodeCount >= cap) growNodes();
      return nodeCount++;
    };

    const buildNode = (start: number, end: number, depth: number): number => {
      const nIdx = allocNode();
      let minX = Infinity;
      let minY = Infinity;
      let minZ = Infinity;
      let maxX = -Infinity;
      let maxY = -Infinity;
      let maxZ = -Infinity;
      let cMinX = Infinity;
      let cMinY = Infinity;
      let cMinZ = Infinity;
      let cMaxX = -Infinity;
      let cMaxY = -Infinity;
      let cMaxZ = -Infinity;

      for (let i = start; i < end; i++) {
        const ti = triOrder[i];
        const b = ti * 6;
        if (triBounds[b] < minX) minX = triBounds[b];
        if (triBounds[b + 1] < minY) minY = triBounds[b + 1];
        if (triBounds[b + 2] < minZ) minZ = triBounds[b + 2];
        if (triBounds[b + 3] > maxX) maxX = triBounds[b + 3];
        if (triBounds[b + 4] > maxY) maxY = triBounds[b + 4];
        if (triBounds[b + 5] > maxZ) maxZ = triBounds[b + 5];

        const c = ti * 3;
        const cx = triCentroids[c];
        const cy = triCentroids[c + 1];
        const cz = triCentroids[c + 2];
        if (cx < cMinX) cMinX = cx;
        if (cy < cMinY) cMinY = cy;
        if (cz < cMinZ) cMinZ = cz;
        if (cx > cMaxX) cMaxX = cx;
        if (cy > cMaxY) cMaxY = cy;
        if (cz > cMaxZ) cMaxZ = cz;
      }

      const nb = nIdx * 6;
      nodeBounds[nb] = minX;
      nodeBounds[nb + 1] = minY;
      nodeBounds[nb + 2] = minZ;
      nodeBounds[nb + 3] = maxX;
      nodeBounds[nb + 4] = maxY;
      nodeBounds[nb + 5] = maxZ;

      const count = end - start;
      const sx = cMaxX - cMinX;
      const sy = cMaxY - cMinY;
      const sz = cMaxZ - cMinZ;
      const maxSpan = Math.max(sx, sy, sz);

      if (count <= 8 || depth >= 26 || maxSpan <= 1e-6) {
        nodeLeftOrFirst[nIdx] = start;
        nodeRight[nIdx] = 0;
        nodeTriCount[nIdx] = count;
        return nIdx;
      }

      const axis = sx >= sy && sx >= sz ? 0 : sy >= sz ? 1 : 2;
      const splitVal =
        axis === 0 ? (cMinX + cMaxX) * 0.5 : axis === 1 ? (cMinY + cMaxY) * 0.5 : (cMinZ + cMaxZ) * 0.5;

      let l = start;
      let r = end - 1;
      while (l <= r) {
        const cv = triCentroids[triOrder[l] * 3 + axis];
        if (cv < splitVal) {
          l++;
        } else {
          const tmp = triOrder[l];
          triOrder[l] = triOrder[r];
          triOrder[r] = tmp;
          r--;
        }
      }

      let mid = l;
      if (mid <= start || mid >= end) {
        mid = (start + end) >> 1;
      }

      nodeTriCount[nIdx] = 0;
      const leftChild = buildNode(start, mid, depth + 1);
      const rightChild = buildNode(mid, end, depth + 1);
      nodeLeftOrFirst[nIdx] = leftChild;
      nodeRight[nIdx] = rightChild;
      return nIdx;
    };

    buildNode(0, triCount, 0);

    this.stageBVH = {
      triCount,
      verts: triCount === maxTris ? verts : verts.slice(0, triCount * 9),
      normalY: triCount === maxTris ? normalY : normalY.slice(0, triCount),
      triMatIdx: triCount === maxTris ? triMatIdx : triMatIdx.slice(0, triCount),
      triOrder,
      nodeBounds: nodeBounds.slice(0, nodeCount * 6),
      nodeLeftOrFirst: nodeLeftOrFirst.slice(0, nodeCount),
      nodeRight: nodeRight.slice(0, nodeCount),
      nodeTriCount: nodeTriCount.slice(0, nodeCount),
      nodeCount,
    };

    // One-time probe to classify enclosed room stages vs open-air staircases / platforms
    const lMin = this.importedStageLocalBox.min;
    const lMax = this.importedStageLocalBox.max;
    const spanY = Math.max(0.2, lMax.y - lMin.y);
    const localCx = (lMin.x + lMax.x) * 0.5;
    const localCz = (lMin.z + lMax.z) * 0.5;
    const horizLocalR = Math.max(0.5, 0.5 * Math.max(lMax.x - lMin.x, lMax.z - lMin.z));
    const eyeLocalOffset = Math.min(1.4 / Math.max(1e-4, this.importedStageBaseScale), spanY * 0.45);
    const probeY = lMin.y + eyeLocalOffset;

    let wallHits = 0;
    const minWallDist = horizLocalR * 0.35;
    const maxWallDist = horizLocalR * 1.25;
    for (let k = 0; k < 8; k++) {
      const a = (k * Math.PI) / 4;
      const tHit = this.raycastStageBVH(
        localCx,
        probeY,
        localCz,
        Math.cos(a),
        0,
        Math.sin(a),
        minWallDist,
        maxWallDist,
        0,
        0.45
      );
      if (tHit >= 0) wallHits++;
    }
    this.importedStageHasEnclosedWalls = wallHits >= 5;

    let ceilHits = 0;
    const minCeilDist = Math.max(0.2, spanY * 0.22);
    const maxCeilDist = spanY * 1.08;
    const ceilDirs: [number, number, number][] = [
      [0, 1, 0],
      [0.2, 0.9798, 0],
      [-0.2, 0.9798, 0],
    ];
    for (let c = 0; c < ceilDirs.length; c++) {
      const [dx, dy, dz] = ceilDirs[c];
      const tCeil = this.raycastStageBVH(
        localCx,
        probeY,
        localCz,
        dx,
        dy,
        dz,
        minCeilDist,
        maxCeilDist,
        0.35,
        0.45
      );
      if (tCeil >= 0) ceilHits++;
    }
    this.importedStageHasEnclosedCeiling = ceilHits >= 2;

    // Auto-probe real opaque stage floor height across a 5x5 grid, ignoring transparent/AutoLuminous decals
    let detectedFloorY: number | null = null;
    const probeTopLocal = Math.min(lMax.y, lMin.y + spanY * 0.65);
    const maxDownDist = Math.max(0.5, probeTopLocal - lMin.y + 0.5);
    let bestFloorScore = -Infinity;
    const gridOffsets = [-1.6, -0.8, 0, 0.8, 1.6];
    for (let gx = 0; gx < gridOffsets.length; gx++) {
      for (let gz = 0; gz < gridOffsets.length; gz++) {
        const sx = gridOffsets[gx];
        const sz = gridOffsets[gz];
        let tFloor = this.raycastStageBVH(sx, probeTopLocal, sz, 0, -1, 0, 0.05, maxDownDist, 0.85, 0.85, true);
        if (tFloor < 0) {
          tFloor = this.raycastStageBVH(sx, probeTopLocal, sz, 0, -1, 0, 0.05, maxDownDist, 0.85, 0.5, false);
        }
        if (tFloor >= 0) {
          const hitY = probeTopLocal - tFloor;
          const score =
            hitY >= -0.08 && hitY <= 0.08
              ? 10.0 - Math.abs(hitY) * 2.0 + hitY * 5.0
              : -Math.abs(hitY) * 0.25;
          if (score > bestFloorScore) {
            bestFloorScore = score;
            detectedFloorY = hitY;
          }
        }
      }
    }
    this.importedDetectedFloorY = detectedFloorY;
  }

  private raycastStageBVH(
    ox: number,
    oy: number,
    oz: number,
    dx: number,
    dy: number,
    dz: number,
    tMin: number,
    tMax: number,
    minAbsNormalY: number,
    minAlpha: number,
    excludeEmissiveFloorDecals = false
  ): number {
    const bvh = this.stageBVH;
    if (!bvh || bvh.nodeCount === 0) return -1;

    const invX = Math.abs(dx) > 1e-12 ? 1 / dx : 1e12;
    const invY = Math.abs(dy) > 1e-12 ? 1 / dy : 1e12;
    const invZ = Math.abs(dz) > 1e-12 ? 1 / dz : 1e12;

    const nb = bvh.nodeBounds;
    const nLeft = bvh.nodeLeftOrFirst;
    const nRight = bvh.nodeRight;
    const nCount = bvh.nodeTriCount;
    const verts = bvh.verts;
    const normY = bvh.normalY;
    const triMat = bvh.triMatIdx;
    const triOrder = bvh.triOrder;
    const stack = this.bvhStack;

    let sp = 0;
    let bestT = tMax;
    let hit = false;

    const hitBox = (nIdx: number, limitT: number): number => {
      const bi = nIdx * 6;
      const x1 = (nb[bi] - ox) * invX;
      const x2 = (nb[bi + 3] - ox) * invX;
      let t0 = x1 < x2 ? x1 : x2;
      let t1 = x1 > x2 ? x1 : x2;
      if (tMin > t0) t0 = tMin;
      if (limitT < t1) t1 = limitT;
      if (t1 < t0) return Infinity;

      const y1 = (nb[bi + 1] - oy) * invY;
      const y2 = (nb[bi + 4] - oy) * invY;
      const ty0 = y1 < y2 ? y1 : y2;
      const ty1 = y1 > y2 ? y1 : y2;
      if (ty0 > t0) t0 = ty0;
      if (ty1 < t1) t1 = ty1;
      if (t1 < t0) return Infinity;

      const z1 = (nb[bi + 2] - oz) * invZ;
      const z2 = (nb[bi + 5] - oz) * invZ;
      const tz0 = z1 < z2 ? z1 : z2;
      const tz1 = z1 > z2 ? z1 : z2;
      if (tz0 > t0) t0 = tz0;
      if (tz1 < t1) t1 = tz1;
      return t1 >= t0 ? t0 : Infinity;
    };

    if (hitBox(0, bestT) === Infinity) return -1;
    stack[sp++] = 0;

    while (sp > 0) {
      const nodeIdx = stack[--sp];
      const count = nCount[nodeIdx];
      if (count > 0) {
        const start = nLeft[nodeIdx];
        const end = start + count;
        for (let i = start; i < end; i++) {
          const ti = triOrder[i];
          if (minAbsNormalY > 0 && Math.abs(normY[ti]) < minAbsNormalY) continue;
          if (!this.isStageTriMaterialValid(triMat[ti], minAlpha, excludeEmissiveFloorDecals)) continue;

          const vb = ti * 9;
          const ax = verts[vb];
          const ay = verts[vb + 1];
          const az = verts[vb + 2];
          const e1x = verts[vb + 3] - ax;
          const e1y = verts[vb + 4] - ay;
          const e1z = verts[vb + 5] - az;
          const e2x = verts[vb + 6] - ax;
          const e2y = verts[vb + 7] - ay;
          const e2z = verts[vb + 8] - az;

          const px = dy * e2z - dz * e2y;
          const py = dz * e2x - dx * e2z;
          const pz = dx * e2y - dy * e2x;
          const det = e1x * px + e1y * py + e1z * pz;
          if (det > -1e-8 && det < 1e-8) continue;

          const invDet = 1 / det;
          const tx = ox - ax;
          const ty = oy - ay;
          const tz = oz - az;
          const u = (tx * px + ty * py + tz * pz) * invDet;
          if (u < 0 || u > 1) continue;

          const qx = ty * e1z - tz * e1y;
          const qy = tz * e1x - tx * e1z;
          const qz = tx * e1y - ty * e1x;
          const v = (dx * qx + dy * qy + dz * qz) * invDet;
          if (v < 0 || u + v > 1) continue;

          const t = (e2x * qx + e2y * qy + e2z * qz) * invDet;
          if (t >= tMin && t <= bestT) {
            bestT = t;
            hit = true;
          }
        }
      } else {
        const cL = nLeft[nodeIdx];
        const cR = nRight[nodeIdx];
        const tL = hitBox(cL, bestT);
        const tR = hitBox(cR, bestT);
        if (tL !== Infinity && tR !== Infinity) {
          if (tL <= tR) {
            stack[sp++] = cR;
            stack[sp++] = cL;
          } else {
            stack[sp++] = cL;
            stack[sp++] = cR;
          }
        } else if (tL !== Infinity) {
          stack[sp++] = cL;
        } else if (tR !== Infinity) {
          stack[sp++] = cR;
        }
      }
    }

    return hit ? bestT : -1;
  }

  /**
   * Fast O(log N) VMD camera occlusion query against imported custom stage BVH.
   * Returns hit distance in world meters, or -1 if unobstructed. Zero per-frame allocations.
   */
  sampleStageRayOcclusion(
    originWorld: THREE.Vector3,
    dirWorld: THREE.Vector3,
    maxDist: number,
    minDist = 0.22
  ): number {
    if (!this.hasImportedStage() || !this.importedStageObj || !this.stageBVH) {
      return -1;
    }
    const objScale = Math.max(1e-4, this.importedStageBaseScale * this.lastAppliedStageScale);
    const invScale = 1 / objScale;
    const pos = this.importedStageObj.position;
    const ox = (originWorld.x - pos.x) * invScale;
    const oy = (originWorld.y - pos.y) * invScale;
    const oz = (originWorld.z - pos.z) * invScale;
    const tLocal = this.raycastStageBVH(
      ox,
      oy,
      oz,
      dirWorld.x,
      dirWorld.y,
      dirWorld.z,
      minDist * invScale,
      Math.max(minDist * invScale + 1e-4, (maxDist - 0.05) * invScale),
      0.0,
      0.45
    );
    return tLocal >= 0 ? tLocal * objScale : -1;
  }

  /**
   * Sample the highest walkable stair/ramp/platform surface Y at (worldX, worldZ)
   * via fast O(log N) BVH lookup without per-frame heap allocations.
   */
  sampleStageSurfaceHeightAt(
    worldX: number,
    worldZ: number,
    refFootY = 0,
    maxClimbHeight = 1.65,
    footprintRadius = 0.09
  ): number | null {
    if (!this.hasImportedStage() || this.importedStageGroup.children.length === 0) {
      return null;
    }
    const maxYLimit = refFootY + Math.max(0.2, maxClimbHeight);
    const minYLimit = refFootY - 2.4;
    const r = Math.max(0.02, footprintRadius);

    if (this.stageBVH && this.importedStageObj) {
      const objScale = Math.max(1e-4, this.importedStageBaseScale * this.lastAppliedStageScale);
      const invScale = 1 / objScale;
      const pos = this.importedStageObj.position;
      const maxLocalY = (maxYLimit - pos.y) * invScale;
      const minLocalY = (minYLimit - pos.y) * invScale;
      const tMaxLocal = Math.max(0.05, maxLocalY - minLocalY);
      const localX = (worldX - pos.x) * invScale;
      const localZ = (worldZ - pos.z) * invScale;
      const localR = r * invScale;

      let bestLocalY = -Infinity;
      let found = false;
      for (let s = 0; s < 5; s++) {
        const ox = localX + (s === 1 ? localR : s === 2 ? -localR : 0);
        const oz = localZ + (s === 3 ? localR : s === 4 ? -localR : 0);
        const tLocal = this.raycastStageBVH(ox, maxLocalY, oz, 0, -1, 0, 0, tMaxLocal, 0.48, 0.25);
        if (tLocal >= 0) {
          const hitLocalY = maxLocalY - tLocal;
          if (hitLocalY > bestLocalY) {
            bestLocalY = hitLocalY;
            found = true;
          }
        }
      }
      return found ? bestLocalY * objScale + pos.y : null;
    }

    this.stairRaycaster.far = Math.max(0.2, maxClimbHeight) + 2.6;
    let bestY = -Infinity;
    let found = false;

    for (let s = 0; s < 5; s++) {
      const ox = s === 1 ? r : s === 2 ? -r : 0;
      const oz = s === 3 ? r : s === 4 ? -r : 0;
      this.stairRayOrigin.set(worldX + ox, maxYLimit, worldZ + oz);
      this.stairRaycaster.set(this.stairRayOrigin, this.stairRayDown);
      this.stairRayHits.length = 0;
      this.stairRaycaster.intersectObjects(this.importedStageGroup.children, true, this.stairRayHits);

      for (let i = 0; i < this.stairRayHits.length; i++) {
        const hit = this.stairRayHits[i];
        const ptY = hit.point.y;
        if (ptY > maxYLimit || ptY < minYLimit) break;
        const obj = hit.object as THREE.Mesh;
        if (!obj.visible) continue;
        const hitMat = Array.isArray(obj.material)
          ? obj.material[hit.face?.materialIndex ?? 0] ?? obj.material[0]
          : obj.material;
        if (hitMat) {
          if (!hitMat.visible) continue;
          if (hitMat.userData?.isProxyQuad) continue;
          const lu = hitMat.userData?.stageMatUniforms as StageMaterialLocalUniforms | undefined;
          const matAlpha = lu ? lu.uMatDiffuse.value.w : hitMat.opacity;
          if (hitMat.transparent && matAlpha < 0.25) continue;
        }
        if (hit.face) {
          this.stairNormalMat.getNormalMatrix(obj.matrixWorld);
          this.stairWorldNormal.copy(hit.face.normal).applyMatrix3(this.stairNormalMat).normalize();
          if (Math.abs(this.stairWorldNormal.y) < 0.48) continue;
        }
        if (ptY > bestY) {
          bestY = ptY;
          found = true;
        }
        break;
      }
    }

    return found ? bestY : null;
  }

  private ensureStageReflector(texW: number, texH: number): Reflector {
    if (this.stageReflector && this.lastReflTexW === texW && this.lastReflTexH === texH) {
      return this.stageReflector;
    }
    if (this.stageReflector) {
      this.stageReflectorGroup.remove(this.stageReflector);
      this.stageReflector.geometry.dispose();
      this.stageReflector.dispose();
      this.stageReflector = null;
      this.stageReflectorUniforms = null;
    }

    // 2-triangle quad instead of 48-triangle circle — fragment shader already clips via circular edgeMask
    const geo = new THREE.PlaneGeometry(2.0, 2.0, 1, 1);
    const reflector = new Reflector(geo, {
      clipBias: 0.003,
      textureWidth: texW,
      textureHeight: texH,
      color: 0xffffff,
      multisample: 0,
      shader: WORKING_FLOOR_REFLECTOR_SHADER,
    });
    // Configure internal renderTarget BEFORE first GPU allocation:
    // RGBA8 (half VRAM/bandwidth vs HalfFloatType), no stencil, hardware trilinear mipmaps for smooth anti-pixelation
    const rt = reflector.getRenderTarget();
    rt.stencilBuffer = false;
    rt.depthBuffer = true;
    rt.samples = 0;
    rt.texture.type = THREE.UnsignedByteType;
    rt.texture.generateMipmaps = true;
    rt.texture.minFilter = THREE.LinearMipmapLinearFilter;
    rt.texture.magFilter = THREE.LinearFilter;
    rt.texture.needsUpdate = true;

    reflector.rotation.x = -Math.PI / 2;
    reflector.renderOrder = 2;

    const mat = reflector.material as THREE.ShaderMaterial;
    mat.transparent = true;
    mat.depthWrite = false;
    mat.depthTest = true;
    mat.polygonOffset = true;
    mat.polygonOffsetFactor = -2;
    mat.polygonOffsetUnits = -2;
    mat.blending = THREE.CustomBlending;
    mat.blendEquation = THREE.AddEquation;
    mat.blendSrc = THREE.SrcAlphaFactor;
    mat.blendDst = THREE.OneMinusSrcAlphaFactor;
    mat.blendSrcAlpha = THREE.ZeroFactor;
    mat.blendDstAlpha = THREE.OneFactor;
    mat.needsUpdate = true;

    const origBeforeRender = reflector.onBeforeRender;
    reflector.onBeforeRender = (renderer, scene, camera, geometry, material, group) => {
      // Skip expensive mirror scene pass when reflection is virtually invisible
      if (this.stageReflectorUniforms && this.stageReflectorUniforms.uOpacity.value <= 0.01) {
        return;
      }
      let camMoved = !this.reflHasCamMat;
      if (!camMoved) {
        const cur = camera.matrixWorld.elements;
        const prev = this.reflLastCamMat.elements;
        for (let i = 0; i < 16; i++) {
          if (Math.abs(cur[i] - prev[i]) > 0.0025) {
            camMoved = true;
            break;
          }
        }
      }
      if (!this.reflForceNext) {
        if (!camMoved) {
          if (this.reflStrictThrottle && (this.reflFrameCounter % Math.max(1, this.reflFrameSkip)) !== 0) {
            return;
          }
          if (this.isMobileDevice && this.reflHalfRate && (this.reflFrameCounter & 1) !== 0) {
            return;
          }
        } else if (
          this.isMobileDevice &&
          (this.reflStrictThrottle || this.reflHalfRate) &&
          (this.reflFrameCounter & 1) !== 0
        ) {
          // Adaptive half-rate cap on mobile GPUs while camera orbits or dances (50% less mirror cost)
          return;
        }
      }
      this.reflForceNext = false;
      this.reflLastCamMat.copy(camera.matrixWorld);
      this.reflHasCamMat = true;
      const savedParticleVis = this.particlePoints.visible;
      const savedFogVis = this.grooveFogMesh.visible;
      if (this.mirrorHideParticlesAndFx) {
        this.particlePoints.visible = false;
        this.grooveFogMesh.visible = false;
      }
      this.reflBeforeRenderHook?.();
      try {
        origBeforeRender.call(reflector, renderer, scene, camera, geometry, material, group);
      } finally {
        this.reflAfterRenderHook?.();
        if (this.mirrorHideParticlesAndFx) {
          this.particlePoints.visible = savedParticleVis;
          this.grooveFogMesh.visible = savedFogVis;
        }
      }
    };

    this.stageReflector = reflector;
    this.stageReflectorUniforms = mat.uniforms as unknown as typeof WORKING_FLOOR_REFLECTOR_SHADER.uniforms;
    this.lastReflTexW = texW;
    this.lastReflTexH = texH;
    this.lastReflState = null;
    this.reflForceNext = true;
    this.stageReflectorGroup.add(reflector);
    return reflector;
  }

  setStageCpuLinearized(enabled: boolean) {
    const targetVal = enabled ? 1.0 : 0.0;
    const changed = Math.abs(this.stageUniforms.uStageCpuLinearized.value - targetVal) > 0.1;
    this.stageUniforms.uStageCpuLinearized.value = targetVal;
    if (changed) {
      for (let i = 0; i < this.importedStageMaterialList.length; i++) {
        applyStageMaterialColorState(this.importedStageMaterialList[i], enabled);
      }
    }
  }

  setStageFastLighting(enabled: boolean) {
    this.stageUniforms.uStageFastLight.value = enabled ? 1.0 : 0.0;
  }

  setMirrorFastPass(active: boolean) {
    this.stageUniforms.uStageMirrorPass.value = active ? 1.0 : 0.0;
  }

  setMirrorSingleTapBlur(enabled: boolean) {
    this.mirrorSingleTapBlur = enabled;
    if (this.stageReflectorUniforms) {
      this.stageReflectorUniforms.uSingleTapBlur.value = enabled ? 1.0 : 0.0;
    }
  }

  setMirrorHideParticlesAndFx(enabled: boolean) {
    this.mirrorHideParticlesAndFx = enabled;
  }

  hasMirrorProxyDetected(): boolean {
    return this.importedDetectedMirrorProxy;
  }

  syncStageFloorReflection(
    cfg: StageFloorReflectionConfig | undefined,
    stageCfg: StageAdvancedConfig,
    focusXZ: { x: number; z: number },
    onBeforeMirrorRender?: () => void,
    onAfterMirrorRender?: () => void,
    viewportAspect = 1.0
  ) {
    const rc = cfg ?? DEFAULT_STAGE_FLOOR_REFLECTION_CONFIG;
    this.reflBeforeRenderHook = onBeforeMirrorRender ?? null;
    this.reflAfterRenderHook = onAfterMirrorRender ?? null;
    this.reflHalfRate = rc.halfRateMobile;
    this.reflFrameCounter = (this.reflFrameCounter + 1) & 0xffff;

    // Live-sync proxy white-quad suppression visibility when toggled
    if (this.lastHideMirrorProxyQuads !== rc.hideMirrorProxyQuads) {
      this.hideMirrorProxyQuads = rc.hideMirrorProxyQuads;
      this.lastHideMirrorProxyQuads = rc.hideMirrorProxyQuads;
      for (let i = 0; i < this.importedStageMaterialList.length; i++) {
        const m = this.importedStageMaterialList[i];
        if (m.userData?.isProxyQuad && m.userData?.proxyKind !== 'wall_mirror') {
          m.visible = !rc.hideMirrorProxyQuads;
        }
      }
    }

    const hasImported = this.hasImportedStage();
    const stageMode = stageCfg.stageMode ?? 'kawaii360';
    const modularMirrorActive =
      !hasImported &&
      stageMode === 'modular' &&
      stageCfg.floorEnabled &&
      (stageCfg.reflectiveReflection > 0.03 || stageCfg.floorType === 'mirror');

    const active =
      !this.isSoftwareGl &&
      (rc.enabled || modularMirrorActive) &&
      (hasImported || stageMode !== 'modular' || stageCfg.floorEnabled);

    this.reflActive = active;
    if (!active) {
      this.stageReflectorGroup.visible = false;
      return;
    }

    // Aspect-matched, 64px tile-aligned resolution (avoids 1:1 stretching and URL-bar FBO churn)
    const safeAspect = Number.isFinite(viewportAspect)
      ? THREE.MathUtils.clamp(viewportAspect, 0.45, 2.25)
      : 1.0;
    const effScale = THREE.MathUtils.clamp(rc.resolutionScale, 0.35, 1.0);
    const longBase = this.isMobileDevice ? 896 : 1024;
    const maxLong = this.isMobileDevice ? 768 : 1024;
    const minLong = this.isMobileDevice ? 512 : 512;
    const minShort = this.isMobileDevice ? 256 : 256;
    const snappedLong = Math.min(
      maxLong,
      Math.max(minLong, Math.round((longBase * effScale) / 64) * 64)
    );
    const texW =
      safeAspect >= 1.0
        ? snappedLong
        : Math.max(minShort, Math.round((snappedLong * safeAspect) / 64) * 64);
    const texH =
      safeAspect >= 1.0
        ? Math.max(minShort, Math.round((snappedLong / safeAspect) / 64) * 64)
        : snappedLong;
    const reflector = this.ensureStageReflector(texW, texH);
    this.stageReflectorGroup.visible = true;

    const effectiveOpacity =
      !rc.enabled && modularMirrorActive
        ? THREE.MathUtils.clamp(
            stageCfg.floorType === 'mirror'
              ? Math.max(0.45, stageCfg.reflectiveReflection)
              : stageCfg.reflectiveReflection,
            0.05,
            0.92
          )
        : rc.opacity;
    const kawaiiBackdrop = stageCfg.kawaiiBackdrop ?? '';
    const kawaiiScale = stageCfg.kawaiiProperties?.stageScale ?? 1;
    const stagePosY = this.importedStageObj?.position.y ?? 0;
    const stageOffsetY = stageCfg.stageAutoLuminous?.stageOffsetY ?? 0;

    const safeOffsetY = THREE.MathUtils.clamp(rc.floorOffsetY, -0.20, 0.20);
    let targetY = safeOffsetY;
    let targetRadius = rc.reflectionRadius;
    if (hasImported) {
      const totalScale = this.importedStageBaseScale * this.lastAppliedStageScale;
      const stageOffY = stageCfg.stageAutoLuminous?.stageOffsetY ?? 0;
      const autoLocalY =
        this.importedMirrorLocalY !== null
          ? this.importedMirrorLocalY
          : this.importedDetectedFloorY;
      const autoY =
        autoLocalY !== null
          ? autoLocalY * totalScale + (this.importedStageObj?.position.y ?? 0)
          : stageOffY;
      targetY = (rc.autoMatchStageFloor ? autoY : 0) + safeOffsetY;
      const wb = this.getImportedStageWorldBounds();
      if (rc.autoMatchStageFloor && wb) {
        targetRadius = THREE.MathUtils.clamp(Math.max(rc.reflectionRadius, wb.horizRadius * 1.35), 6.0, 64.0);
      }
    } else if (rc.autoMatchStageFloor) {
      if (stageMode === 'modular') {
        targetRadius = Math.max(3.5, stageCfg.floorSize * 0.55);
      } else {
        targetRadius = 12.0 * (stageCfg.kawaiiProperties?.stageScale ?? 1.0);
        if ((stageCfg.kawaiiBackdrop ?? 'vanilla_normal') !== 'nothing_at_all') {
          targetY = 0.044 + safeOffsetY;
        }
      }
    }

    // Always keep physical transforms in sync with calculated bounds & floor height
    reflector.position.set(0, targetY, 0);
    reflector.scale.set(targetRadius, targetRadius, 1);

    const prev = this.lastReflState;
    const stateChanged =
      !prev ||
      prev.texW !== texW ||
      prev.texH !== texH ||
      prev.hasImported !== hasImported ||
      prev.stageMode !== stageMode ||
      prev.kawaiiBackdrop !== kawaiiBackdrop ||
      prev.floorSize !== stageCfg.floorSize ||
      prev.kawaiiScale !== kawaiiScale ||
      Math.abs(prev.baseScale - this.importedStageBaseScale) > 1e-4 ||
      Math.abs(prev.appliedScale - this.lastAppliedStageScale) > 1e-4 ||
      Math.abs(prev.stagePosY - stagePosY) > 1e-4 ||
      prev.stageOffsetY !== stageOffsetY ||
      prev.autoMatch !== rc.autoMatchStageFloor ||
      Math.abs(prev.floorOffsetY - rc.floorOffsetY) > 1e-4 ||
      Math.abs(prev.targetY - targetY) > 1e-4 ||
      Math.abs(prev.radius - targetRadius) > 1e-3 ||
      Math.abs(prev.opacity - effectiveOpacity) > 1e-3 ||
      Math.abs(prev.fresnelPower - rc.fresnelPower) > 1e-3 ||
      Math.abs(prev.heightFade - rc.heightFade) > 1e-3 ||
      Math.abs(prev.blurRadius - rc.blurRadius) > 1e-3 ||
      prev.tintColor !== rc.tintColor ||
      Math.abs(prev.brightness - rc.brightness) > 1e-3 ||
      Math.abs(prev.saturation - rc.saturation) > 1e-3 ||
      Math.abs(prev.edgeFeather - rc.edgeFeather) > 1e-3 ||
      prev.singleTapBlur !== this.mirrorSingleTapBlur;

    const u = this.stageReflectorUniforms;
    if (stateChanged || !u) {
      if (prev) {
        prev.texW = texW;
        prev.texH = texH;
        prev.hasImported = hasImported;
        prev.stageMode = stageMode;
        prev.kawaiiBackdrop = kawaiiBackdrop;
        prev.floorSize = stageCfg.floorSize;
        prev.kawaiiScale = kawaiiScale;
        prev.baseScale = this.importedStageBaseScale;
        prev.appliedScale = this.lastAppliedStageScale;
        prev.stagePosY = stagePosY;
        prev.stageOffsetY = stageOffsetY;
        prev.autoMatch = rc.autoMatchStageFloor;
        prev.floorOffsetY = rc.floorOffsetY;
        prev.targetY = targetY;
        prev.radius = targetRadius;
        prev.opacity = effectiveOpacity;
        prev.fresnelPower = rc.fresnelPower;
        prev.heightFade = rc.heightFade;
        prev.blurRadius = rc.blurRadius;
        prev.tintColor = rc.tintColor;
        prev.brightness = rc.brightness;
        prev.saturation = rc.saturation;
        prev.edgeFeather = rc.edgeFeather;
        prev.singleTapBlur = this.mirrorSingleTapBlur;
      } else {
        this.lastReflState = {
          texW,
          texH,
          hasImported,
          stageMode,
          kawaiiBackdrop,
          floorSize: stageCfg.floorSize,
          kawaiiScale,
          baseScale: this.importedStageBaseScale,
          appliedScale: this.lastAppliedStageScale,
          stagePosY,
          stageOffsetY,
          autoMatch: rc.autoMatchStageFloor,
          floorOffsetY: rc.floorOffsetY,
          targetY,
          radius: targetRadius,
          opacity: effectiveOpacity,
          fresnelPower: rc.fresnelPower,
          heightFade: rc.heightFade,
          blurRadius: rc.blurRadius,
          tintColor: rc.tintColor,
          brightness: rc.brightness,
          saturation: rc.saturation,
          edgeFeather: rc.edgeFeather,
          singleTapBlur: this.mirrorSingleTapBlur,
        };
      }

      const nextU = this.stageReflectorUniforms;
      if (nextU) {
        nextU.uOpacity.value = effectiveOpacity;
        nextU.uFresnelPower.value = rc.fresnelPower;
        nextU.uHeightFade.value = rc.heightFade;
        nextU.uBlurRadius.value = rc.blurRadius;
        nextU.color.value.set(rc.tintColor || '#ffffff');
        nextU.uBrightness.value = rc.brightness;
        nextU.uSaturation.value = rc.saturation;
        nextU.uRadius.value = targetRadius;
        nextU.uEdgeFeather.value = rc.edgeFeather;
        nextU.uTexelSize.value.set(1 / texW, 1 / texH);
        nextU.uSingleTapBlur.value = this.mirrorSingleTapBlur ? 1.0 : 0.0;
      }
    }

    if (this.stageReflectorUniforms) {
      this.stageReflectorUniforms.uFocusXZ.value.set(focusXZ.x, focusXZ.z);
    }
  }



  private savedOverlayVis = {
    fog: false,
    particles: false,
    reflector: false,
  };

  setDepthMaskOverlayHidden(hidden: boolean) {
    if (hidden) {
      this.savedOverlayVis.fog = this.grooveFogMesh.visible;
      this.savedOverlayVis.particles = this.particlePoints.visible;
      this.savedOverlayVis.reflector = this.stageReflectorGroup.visible;
      this.grooveFogMesh.visible = false;
      this.particlePoints.visible = false;
      this.stageReflectorGroup.visible = false;
      for (let wi = 0; wi < this.wallReflectors.length; wi++) {
        this.wallReflectors[wi].visible = false;
      }
    } else {
      this.grooveFogMesh.visible = this.savedOverlayVis.fog;
      this.particlePoints.visible = this.savedOverlayVis.particles;
      this.stageReflectorGroup.visible = this.savedOverlayVis.reflector;
      for (let wi = 0; wi < this.wallReflectors.length; wi++) {
        this.wallReflectors[wi].visible = true;
      }
    }
  }

  invalidateForContextRestore() {
    if (this.stageReflector) {
      this.stageReflectorGroup.remove(this.stageReflector);
      this.stageReflector.geometry.dispose();
      this.stageReflector.dispose();
      this.stageReflector = null;
      this.stageReflectorUniforms = null;
      this.lastReflTexW = 0;
      this.lastReflTexH = 0;
    }
    this.lastReflState = null;
    this.reflForceNext = true;
    this.reflHasCamMat = false;
    for (let i = 0; i < this.importedStageMaterialList.length; i++) {
      this.importedStageMaterialList[i].needsUpdate = true;
    }
    for (let wi = 0; wi < this.wallReflectors.length; wi++) {
      (this.wallReflectors[wi].material as THREE.Material).needsUpdate = true;
    }
    this.outlineMaterial.needsUpdate = true;
    this.haloMaterial.needsUpdate = true;
    this.particleMaterial.needsUpdate = true;
    (this.floorMesh.material as THREE.Material).needsUpdate = true;
    (this.grooveFogMesh.material as THREE.Material).needsUpdate = true;
  }

  dispose() {
    this.clearImportedStage();
    this.disposeVariantDecor();
    this.clearOutlineLines();
    if (this.stageReflector) {
      this.stageReflectorGroup.remove(this.stageReflector);
      this.stageReflector.geometry.dispose();
      this.stageReflector.dispose();
      this.stageReflector = null;
      this.stageReflectorUniforms = null;
    }
    this.floorMesh.geometry.dispose();
    (this.floorMesh.material as THREE.Material).dispose();
    this.grooveFogMesh.geometry.dispose();
    (this.grooveFogMesh.material as THREE.Material).dispose();
    this.particleGeometry.dispose();
    this.particleMaterial.dispose();
    this.outlineMaterial.dispose();
    this.haloMaterial.dispose();
    this.floorTextures.forEach((t) => t.dispose());
    this.particleTextures.forEach((t) => t.dispose());
  }
}
