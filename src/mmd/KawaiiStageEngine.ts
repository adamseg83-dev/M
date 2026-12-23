import * as THREE from 'three';
import loveNeonImgUrl from '../assets/images/love_neon_outline_1796182713274.jpg';
import sakuraNeonImgUrl from '../assets/images/sakura_neon_outline_1796183022130.jpg';
import butterflyNeonImgUrl from '../assets/images/butterfly_neon_outline_1796183023208.jpg';
import crystalBowImgUrl from '../assets/images/crystal_bow_outline_1796183024434.jpg';
import celestialNeonImgUrl from '../assets/images/celestial_neon_outline_1796183024606.jpg';
import girlySparkleImgUrl from '../assets/images/girly_sparkle_glint_1796182713800.jpg';
import neonFireOrbImgUrl from '../assets/images/neon_fire_orb_1796354251223.jpg';
import neonFlameRibbonImgUrl from '../assets/images/neon_flame_ribbon_1796354250958.jpg';
import {
  buildNeonBenchGeometries,
  buildRoadLampGeometries,
  OutlineOrbPath,
  ROAD_LAMP_HEAD_Z,
} from './StageDecorGeometry';
import {
  createOpticalBokehTexture,
  getSharedRealisticFloorPBR,
  createSilkPetalTexture,
  createSoftStarGlintTexture,
  createStudioPMREMEnvMap,
  ProceduralPBRSet,
  RealisticFloorFinishId,
} from './RealisticStagePBR';
import { DEFAULT_STAGE_PROPERTIES, KawaiiFloorFinish, StageBackdrop, StageProperties } from '../types';

export interface StageEngineOptions {
  keyLight?: THREE.DirectionalLight;
  rimLight?: THREE.DirectionalLight;
  hemiLight?: THREE.HemisphereLight;
  isMobileDevice?: boolean;
  isSoftwareGl?: boolean;
  active?: boolean;
  helioPerfMode?: boolean;
}

export interface StageUpdateOptions {
  focusX?: number;
  focusZ?: number;
  impulseX?: number;
  impulseZ?: number;
  isPlaying?: boolean;
}

export class KawaiiStageEngine {
  private scene: THREE.Scene;
  private renderer: THREE.WebGLRenderer;
  private keyLight: THREE.DirectionalLight;
  private rimLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private ownsLights = false;
  private isMobileDevice: boolean;
  private isSoftwareGl: boolean;
  private isActive: boolean;
  private helioPerfMode: boolean;
  private modelLoadTier = 1;
  private sceneFogEnabled = true;
  private outlineFrameParity = 0;
  private disposed = false;
  private elapsedSec = 0;
  currentBackdrop: StageBackdrop = 'vanilla_normal';
  stageNeonColor = '#ff2e74';
  stageProperties: StageProperties = { ...DEFAULT_STAGE_PROPERTIES };
  private vanillaStageGroup: THREE.Group;
  private vanillaFloorAndPropsGroup: THREE.Group;
  private vanillaPropsGroup: THREE.Group;
  private vanillaSkyDomeGeo: THREE.BufferGeometry;
  private vanillaSkyDomeMat: THREE.ShaderMaterial;
  private vanillaSkyDomeMesh: THREE.Mesh;
  private vanillaFloorMat: THREE.MeshStandardMaterial;
  private vanillaBorderMat: THREE.MeshStandardMaterial;
  private vanillaNeonRingMat: THREE.MeshBasicMaterial;
  private vanillaHaloMat: THREE.MeshBasicMaterial;
  private loveOuterRing!: THREE.Mesh;
  private loveInnerRing!: THREE.Mesh;
  private borderRing!: THREE.Mesh;
  private haloRing!: THREE.Mesh;
  private daisMesh!: THREE.Mesh;
  private daisTrimMesh!: THREE.Mesh;
  private daisGeo!: THREE.BufferGeometry;
  private daisTrimGeo!: THREE.BufferGeometry;
  private daisMat!: THREE.MeshStandardMaterial;
  private daisTrimMat!: THREE.MeshStandardMaterial;
  private studioEnvRT: THREE.WebGLRenderTarget | null = null;
  private floorPBRCache = new Map<RealisticFloorFinishId, ProceduralPBRSet>();
  private currentFloorFinish: KawaiiFloorFinish = 'pearl';
  private maxAniso = 2;
  private opticalBokehTex!: THREE.CanvasTexture;
  private opticalStarTex!: THREE.CanvasTexture;
  private opticalPetalTex!: THREE.CanvasTexture;
  private vanillaHeartMat: THREE.ShaderMaterial;
  private vanillaSparkleMat: THREE.ShaderMaterial;
  private vanillaHeartGeo: THREE.BufferGeometry;
  private vanillaSparkleGeo: THREE.BufferGeometry;
  private vanillaHeartPoints!: THREE.Points;
  private vanillaSparklePoints!: THREE.Points;
  private customOverlayOnly = false;
  private overlayShowSky = false;
  private overlayShowParticles = false;
  private overlayShowFloorFog = false;
  private overlayFloorY = 0;
  private baseParticleHeartCount = 64;
  private baseParticleSparkleCount = 136;
  private particlePhaseTime = 0;
  private fogPhaseTime = 0;
  private groovePhaseTime = 0;
  private skyRotAngle = 0;
  private lastAppliedPixelRatio = -1;
  private vanillaHeartTex: THREE.CanvasTexture;
  private vanillaSakuraTex: THREE.CanvasTexture;
  private vanillaButterflyTex: THREE.CanvasTexture;
  private vanillaCrystalTex: THREE.CanvasTexture;
  private vanillaCelestialTex: THREE.CanvasTexture;
  private vanillaSparkleTex: THREE.CanvasTexture;
  private vanillaHaloTex: THREE.CanvasTexture;
  private vanillaFlameRibbonTex: THREE.CanvasTexture;
  private vanillaFireOrbTex: THREE.CanvasTexture;
  private outlineGrooveUniforms = {
    uGrooveTime: { value: 0 },
    uThemeColor: { value: new THREE.Color(0xf472b6) },
    uFireColor: { value: new THREE.Color(0xc4b5fd) },
    uBloomBoost: { value: DEFAULT_STAGE_PROPERTIES.outlineGrooveBloom },
    uFireMix: { value: DEFAULT_STAGE_PROPERTIES.outlineGrooveFireMix },
  };
  private vanillaRingFireOverlayGeoOuter: THREE.BufferGeometry;
  private vanillaRingFireOverlayGeoInner: THREE.BufferGeometry;
  private vanillaRingFireOverlayMat: THREE.ShaderMaterial;
  private vanillaRingFireBloomGeoOuter: THREE.BufferGeometry;
  private vanillaRingFireBloomGeoInner: THREE.BufferGeometry;
  private vanillaRingFireBloomMat: THREE.ShaderMaterial;
  private ringFireBloomMeshes: THREE.Mesh[] = [];
  private vanillaRingFireGroup: THREE.Group;
  private vanillaLampPostGeo: THREE.BufferGeometry;
  private vanillaLampOutlineGeo: THREE.BufferGeometry;
  private vanillaLampOutlineBloomGeo: THREE.BufferGeometry;
  private vanillaLampBulbGeo: THREE.BufferGeometry;
  private vanillaLampBeamGeo: THREE.BufferGeometry;
  private vanillaLampPostMat: THREE.MeshStandardMaterial;
  private vanillaLampOutlineMat: THREE.MeshBasicMaterial;
  private vanillaLampOutlineBloomMat: THREE.ShaderMaterial;
  private vanillaLampBulbMat: THREE.MeshStandardMaterial;
  private vanillaLampBeamMat: THREE.ShaderMaterial;
  private lampPostInst: THREE.InstancedMesh;
  private lampOutlineInst: THREE.InstancedMesh;
  private lampOutlineBloomInst: THREE.InstancedMesh;
  private lampBulbInst: THREE.InstancedMesh;
  private lampBeamInst: THREE.InstancedMesh;
  private vanillaBenchFrameGeo: THREE.BufferGeometry;
  private vanillaBenchCushionGeo: THREE.BufferGeometry;
  private vanillaBenchNeonGeo: THREE.BufferGeometry;
  private vanillaBenchNeonBloomGeo: THREE.BufferGeometry;
  private vanillaBenchFrameMat: THREE.MeshStandardMaterial;
  private vanillaBenchCushionMat: THREE.MeshStandardMaterial;
  private vanillaBenchNeonMat: THREE.MeshBasicMaterial;
  private vanillaBenchNeonBloomMat: THREE.ShaderMaterial;
  private benchFrameInst: THREE.InstancedMesh;
  private benchCushionInst: THREE.InstancedMesh;
  private benchNeonInst: THREE.InstancedMesh;
  private benchNeonBloomInst: THREE.InstancedMesh;
  private smartFrustumCulling = true;
  private overdrawReduction = false;
  private savedMirrorFxVis = {
    hearts: true,
    sparkles: true,
    fog: true,
    ringFire: true,
    ringOrbs: true,
    propOrbs: true,
  };
  private outlineRingOrbsGeo: THREE.BufferGeometry;
  private outlineRingOrbsMat: THREE.ShaderMaterial;
  private outlineRingOrbsPoints: THREE.Points;
  private ringOrbCount = 0;
  private outlinePropOrbsGeo: THREE.BufferGeometry;
  private outlinePropOrbsMat: THREE.ShaderMaterial;
  private outlinePropOrbsPoints: THREE.Points;
  private propOrbTracks: {
    pts: Float32Array;
    ptCount: number;
    closed: boolean;
    phase0: number;
    speedMul: number;
    bobPhase: number;
  }[] = [];
  private propOrbCount = 0;
  private activePropOrbCount = 0;
  private baseLampPools: THREE.Vector2[] = [];
  private floorSpotUniforms = {
    uSpotCenterXZ: { value: new THREE.Vector2(0, 0) },
    uSpotGlowColor: { value: new THREE.Color(0xf472b6) },
    uSecondaryColor: { value: new THREE.Color(0xc4b5fd) },
    uFloorAmbient: { value: DEFAULT_STAGE_PROPERTIES.floorAmbient },
    uSpotMult: { value: DEFAULT_STAGE_PROPERTIES.spotlightIntensity },
    uFloorPattern: { value: 0 },
    uStageTime: { value: 0 },
    uLampPools: {
      value: [
        new THREE.Vector2(),
        new THREE.Vector2(),
        new THREE.Vector2(),
        new THREE.Vector2(),
        new THREE.Vector2(),
        new THREE.Vector2(),
      ],
    },
  };
  private stageBasePalette = {
    ringHex: 0xff0a5c,
    haloHex: 0xff0858,
    lampOutlineHex: 0xff0a5c,
    lampBulbHex: 0xffcfe0,
    beamHex: 0xff146c,
    spotGlowHex: 0xff146c,
    benchNeonHex: 0xff0a5c,
    fogAHex: 0xff0055,
    fogBHex: 0xff429e,
    heartGlowBoost: 2.2,
    tintAHex: 0xff004c,
    tintBHex: 0xff1e78,
    tintCHex: 0xff4da6,
    sparkleAHex: 0xfff0f6,
    sparkleBHex: 0xff4295,
    sparkleCHex: 0xff0858,
    skyMode: 0,
    skyTopHex: 0x07030c,
    skyHorizonHex: 0x3b0c28,
    skyAccentHex: 0xff2277,
  };
  private lampSwayUniforms = {
    uLampTime: { value: 0 },
    uLampSway: { value: new THREE.Vector2(0, 0) },
  };
  private lampSway = { x: 0, z: 0, vx: 0, vz: 0 };
  private prevActiveChestY = 0;
  private activeChestYInit = false;
  private vanillaFloorFogGeo: THREE.BufferGeometry;
  private vanillaFloorFogMat: THREE.ShaderMaterial;
  private vanillaFloorFogMesh: THREE.Mesh;
  private fogNoiseTex: THREE.DataTexture;
  private lampFloorLutTex: THREE.DataTexture;
  private lampFloorLutData = new Uint8Array(128 * 128 * 4);
  private lastLutScale = -1;
  stageFloorFog = true;

  constructor(scene: THREE.Scene, renderer: THREE.WebGLRenderer, options: StageEngineOptions = {}) {
    this.scene = scene;
    this.renderer = renderer;
    this.isMobileDevice = Boolean(options.isMobileDevice);
    this.isSoftwareGl = Boolean(options.isSoftwareGl);
    this.isActive = options.active ?? true;
    this.helioPerfMode = Boolean(options.helioPerfMode);

    if (options.keyLight && options.rimLight && options.hemiLight) {
      this.keyLight = options.keyLight;
      this.rimLight = options.rimLight;
      this.hemiLight = options.hemiLight;
    } else {
      this.ownsLights = true;
      this.keyLight = options.keyLight ?? new THREE.DirectionalLight(0xfff2f4, 1.34);
      this.keyLight.position.set(2.8, 4.5, 3.2);
      this.rimLight = options.rimLight ?? new THREE.DirectionalLight(0xff2e7a, 0.98);
      this.rimLight.position.set(-2.5, 2.4, -3.5);
      this.hemiLight = options.hemiLight ?? new THREE.HemisphereLight(0xffe6ef, 0x2e1020, 0.48);
      if (!options.keyLight) this.scene.add(this.keyLight);
      if (!options.rimLight) this.scene.add(this.rimLight);
      if (!options.hemiLight) this.scene.add(this.hemiLight);
    }

    this.vanillaStageGroup = new THREE.Group();
    this.vanillaStageGroup.visible = true;

    this.vanillaFloorAndPropsGroup = new THREE.Group();
    this.vanillaPropsGroup = new THREE.Group();
    this.vanillaFloorAndPropsGroup.add(this.vanillaPropsGroup);
    this.vanillaStageGroup.add(this.vanillaFloorAndPropsGroup);

    // Shared lightweight PMREM studio reflections + TBDR-fast anisotropy (1 on mobile = 4x-8x faster Mali-G57 throughput, 4 on desktop)
    this.maxAniso = this.isMobileDevice ? 1 : 4;
    this.studioEnvRT = this.isSoftwareGl ? null : createStudioPMREMEnvMap(this.renderer);

    // 360° Nebula Rift Sky Dome (Single dedicated high-craft cosmic rift shader — zero dead branches, Mali-G57 fast!)
    this.vanillaSkyDomeGeo = new THREE.SphereGeometry(46, this.isMobileDevice ? 40 : 56, this.isMobileDevice ? 24 : 32);
    this.vanillaSkyDomeMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uRotAngle: { value: 0 },
        uSkyMode: { value: 4 },
        uSkyBrightness: { value: 1.05 },
        uShowMoon: { value: 1.0 },
        uSkyTopColor: { value: new THREE.Color(0x04030d) },
        uSkyHorizonColor: { value: new THREE.Color(0x1b1140) },
        uSkyAccentColor: { value: new THREE.Color(0x8b6eff) },
      },
      vertexShader: `
        varying vec3 vLocalDir;
        void main() {
          vLocalDir = position;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        precision mediump float;
        uniform float uTime;
        uniform float uRotAngle;
        uniform float uSkyBrightness;
        uniform float uShowMoon;
        uniform vec3 uSkyTopColor;
        uniform vec3 uSkyHorizonColor;
        uniform vec3 uSkyAccentColor;
        varying vec3 vLocalDir;

        const vec3 RIFT_NORM = vec3(0.36, 0.78, 0.51);
        const vec3 RIFT_MOON_DIR = vec3(0.42, 0.30, -0.855);

        float skyHash(vec2 p) {
          vec3 p3 = fract(vec3(p.xyx) * 0.1031);
          p3 += dot(p3, p3.yzx + 33.33);
          return fract((p3.x + p3.y) * p3.z);
        }

        float skyNoise(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          vec2 u = f * f * (3.0 - 2.0 * f);
          return mix(
            mix(skyHash(i), skyHash(i + vec2(1.0, 0.0)), u.x),
            mix(skyHash(i + vec2(0.0, 1.0)), skyHash(i + vec2(1.0, 1.0)), u.x),
            u.y
          );
        }

        void main() {
          vec3 dir = normalize(vLocalDir);
          float cR = cos(uRotAngle);
          float sR = sin(uRotAngle);
          vec2 rxz = vec2(dir.x * cR - dir.z * sR, dir.x * sR + dir.z * cR);
          vec3 rdir = vec3(rxz.x, dir.y, rxz.y);
          float y = dir.y;
          float angNorm = atan(rxz.y, rxz.x) * 0.15915494 + 0.5;

          // Deep cosmic obsidian -> midnight indigo horizon gradient
          float hFade = smoothstep(-0.18, 0.72, y);
          vec3 col = mix(uSkyHorizonColor * 0.85, uSkyTopColor, hFade);
          float horizonBand = exp2(-abs(y) * 5.6);
          col += uSkyAccentColor * horizonBand * 0.24;

          // Signature NEBULA RIFT 360° diagonal plasma tear + silky layered dust clouds (only 2 noise taps!)
          float riftPlane = dot(rdir, normalize(RIFT_NORM));
          float riftDist = abs(riftPlane);
          float n1 = skyNoise(vec2(angNorm * 7.5 + uTime * 0.008, riftPlane * 5.0 + y * 2.2));
          float n2 = skyNoise(vec2(angNorm * 16.0 - uTime * 0.006, riftPlane * 11.0 - n1 * 0.85));
          float warp = (n1 - 0.5) * 0.18 + (n2 - 0.5) * 0.08;
          float dWarp = abs(riftPlane + warp);

          float outerCloud = exp2(-dWarp * 4.4) * (0.42 + 0.58 * n1);
          float innerGlow = exp2(-dWarp * 14.5) * (0.55 + 0.45 * n2);
          float coreSeam = exp2(-dWarp * 42.0) * smoothstep(0.28, 0.86, n2);
          float maskRift = smoothstep(-0.16, 0.12, y + 0.14);

          vec3 nebOuterCol = mix(uSkyAccentColor * 0.72, vec3(0.48, 0.16, 0.68), n1);
          vec3 nebMidCol = mix(vec3(0.18, 0.78, 1.0), vec3(0.95, 0.34, 0.88), smoothstep(0.25, 0.75, n2));
          vec3 nebCoreCol = vec3(0.88, 0.96, 1.0);
          col += (nebOuterCol * outerCloud * 0.65 + nebMidCol * innerGlow * 0.82 + nebCoreCol * coreSeam * 0.95) * maskRift;

          // Subtle dark cosmic dust lane near rift edges for cinematic depth
          float dustCut = exp2(-abs(riftDist - 0.11) * 24.0) * n2 * 0.38 * maskRift;
          col *= (1.0 - dustCut);

          // Crisp dual-temperature 360° starfield
          if (y > -0.04) {
            vec2 starUv = vec2(angNorm * 150.0, (y + 0.08) * 68.0);
            vec2 cell = floor(starUv);
            vec2 fuv = fract(starUv) - 0.5;
            float rnd = skyHash(cell);
            if (rnd > 0.922) {
              float d = dot(fuv, fuv);
              float twinkle = 0.68 + 0.32 * sin(uTime * (1.8 + rnd * 2.6) + rnd * 47.0);
              float starBoost = 1.0 + outerCloud * 0.9;
              float starDot = smoothstep(0.045, 0.001, d) * twinkle * starBoost * smoothstep(-0.04, 0.22, y);
              vec3 starCol = mix(vec3(0.76, 0.88, 1.0), vec3(1.0, 0.88, 0.96), fract(rnd * 17.3));
              col += starCol * starDot * 1.15;
            }
          }

          // Optional soft lunar orb & halo
          if (uShowMoon > 0.5) {
            float mDot = max(0.0, dot(rdir, normalize(RIFT_MOON_DIR)));
            float mDisc = smoothstep(0.9968, 0.9985, mDot);
            float m2 = mDot * mDot;
            float m4 = m2 * m2;
            float mHalo = m4 * m4 * 0.18 + pow(mDot, 96.0) * 0.45;
            col += mix(vec3(0.94, 0.96, 1.0), uSkyAccentColor, 0.18) * (mDisc * 1.1 + mHalo);
          }

          // Anti-banding dither
          float dither = (skyHash(gl_FragCoord.xy) - 0.5) * 0.006;
          col = col * max(0.0, uSkyBrightness) + dither;
          gl_FragColor = vec4(max(vec3(0.0), col), 1.0);
        }
      `,
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
    });
    this.vanillaSkyDomeMesh = new THREE.Mesh(this.vanillaSkyDomeGeo, this.vanillaSkyDomeMat);
    this.vanillaSkyDomeMesh.renderOrder = 1;
    this.vanillaSkyDomeMesh.frustumCulled = false;
    this.vanillaStageGroup.add(this.vanillaSkyDomeMesh);

    this.fogNoiseTex = this.createFogNoiseTexture();
    this.lampFloorLutTex = new THREE.DataTexture(
      this.lampFloorLutData,
      128,
      128,
      THREE.RGBAFormat,
      THREE.UnsignedByteType
    );
    this.lampFloorLutTex.wrapS = THREE.ClampToEdgeWrapping;
    this.lampFloorLutTex.wrapT = THREE.ClampToEdgeWrapping;
    this.lampFloorLutTex.minFilter = THREE.LinearFilter;
    this.lampFloorLutTex.magFilter = THREE.LinearFilter;
    this.lampFloorLutTex.generateMipmaps = false;

    // Smooth 80-segment PBR circular stage floor (zero polygon rim edges!)
    const floorPbr = this.getFloorPBR('pearl');
    const vanillaRimGeo = new THREE.CylinderGeometry(6.6, 6.82, 0.08, 80, 1, true);
    const vanillaTopGeo = new THREE.CircleGeometry(6.6, 80);
    this.vanillaFloorMat = new THREE.MeshStandardMaterial({
      color: 0xf5eef2,
      map: floorPbr.map,
      roughnessMap: floorPbr.roughnessMap,
      normalMap: floorPbr.normalMap,
      normalScale: new THREE.Vector2(0.55, 0.55),
      roughness: 0.32,
      metalness: 0.14,
      envMap: this.studioEnvRT?.texture ?? null,
      envMapIntensity: 0.92,
    });
    // Realistic floor lighting shader: LUT-baked lantern pools + dynamic hero pool + delicate inlaid patterns
    this.vanillaFloorMat.customProgramCacheKey = () => 'night-floor-pbr-v5';
    this.vanillaFloorMat.onBeforeCompile = (shader) => {
      shader.uniforms.uSpotCenterXZ = this.floorSpotUniforms.uSpotCenterXZ;
      shader.uniforms.uSpotGlowColor = this.floorSpotUniforms.uSpotGlowColor;
      shader.uniforms.uSecondaryColor = this.floorSpotUniforms.uSecondaryColor;
      shader.uniforms.uFloorAmbient = this.floorSpotUniforms.uFloorAmbient;
      shader.uniforms.uSpotMult = this.floorSpotUniforms.uSpotMult;
      shader.uniforms.uFloorPattern = this.floorSpotUniforms.uFloorPattern;
      shader.uniforms.uStageTime = this.floorSpotUniforms.uStageTime;
      shader.uniforms.uLampFloorLut = { value: this.lampFloorLutTex };
      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          `#include <common>
          varying vec2 vFloorXZ;`
        )
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
          vFloorXZ = (modelMatrix * vec4(transformed, 1.0)).xz;`
        );
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
          uniform vec2 uSpotCenterXZ;
          uniform vec3 uSpotGlowColor;
          uniform vec3 uSecondaryColor;
          uniform float uFloorAmbient;
          uniform float uSpotMult;
          uniform float uFloorPattern;
          uniform float uStageTime;
          uniform sampler2D uLampFloorLut;
          varying vec2 vFloorXZ;

          float flHash(vec2 p) {
            vec3 p3 = fract(vec3(p.xyx) * 0.1031);
            p3 += dot(p3, p3.yzx + 33.33);
            return fract((p3.x + p3.y) * p3.z);
          }`
        )
        .replace(
          '#include <opaque_fragment>',
          `vec2 dHeroV = vFloorXZ - uSpotCenterXZ;
          float heroSpot = 1.0 - smoothstep(1.2, 4.4, dot(dHeroV, dHeroV));
          vec2 lampLut = texture2D(uLampFloorLut, vFloorXZ * 0.05102041 + 0.5).rg;
          float lampSpot = lampLut.r;
          float lampCore = lampLut.g;
          float litArea = max(heroSpot, lampSpot);
          float baseAmb = clamp(uFloorAmbient, 0.06, 1.0);
          float radialSoft = 1.0 - smoothstep(18.0, 44.0, dot(vFloorXZ, vFloorXZ));
          outgoingLight *= mix(baseAmb * (0.65 + 0.35 * radialSoft), 1.08, litArea);
          outgoingLight += mix(uSpotGlowColor, uSecondaryColor, 0.35) * (lampCore * 0.24 + lampSpot * 0.09 + heroSpot * 0.10) * uSpotMult;

          if (uFloorPattern > 0.5) {
            float patGlow = 0.0;
            float radSq = dot(vFloorXZ, vFloorXZ);
            float r = sqrt(radSq);
            float radialMask = 1.0 - smoothstep(23.04, 41.0, radSq);
            if (uFloorPattern < 1.5) {
              // Hairline architectural inlay grid
              vec2 g = abs(fract(vFloorXZ * 0.72 - 0.5) - 0.5);
              float line = 1.0 - smoothstep(0.008, 0.022, min(g.x, g.y));
              patGlow = line * 0.26;
            } else if (uFloorPattern < 2.5) {
              // Delicate concentric ripple rings
              float ring = 1.0 - smoothstep(0.012, 0.04, abs(fract(r * 0.55 - uStageTime * 0.12) - 0.5));
              float ang = atan(vFloorXZ.y, vFloorXZ.x);
              float petals = 0.55 + 0.45 * sin(ang * 6.0 + r * 1.1);
              patGlow = ring * petals * 0.30;
            } else if (uFloorPattern < 3.5) {
              // Subtle mineral starlight glints
              vec2 sUv = vFloorXZ * 3.0;
              vec2 sc = floor(sUv);
              vec2 sf = fract(sUv) - 0.5;
              float rnd = flHash(sc);
              if (rnd > 0.78) {
                float tw = 0.45 + 0.55 * sin(uStageTime * (2.0 + rnd * 2.5) + rnd * 30.0);
                patGlow = smoothstep(0.032, 0.0005, dot(sf, sf)) * tw * 0.55;
              }
            } else if (uFloorPattern < 4.5) {
              // Soft floral mandala inlay
              float ang = atan(vFloorXZ.y, vFloorXZ.x);
              float petalWave = abs(sin(ang * 4.0) * 0.5 + 0.5);
              float ringA = 1.0 - smoothstep(0.018, 0.055, abs(r - (2.4 + petalWave * 1.2)));
              float ringB = 1.0 - smoothstep(0.014, 0.045, abs(r - (4.2 + (1.0 - petalWave) * 0.85)));
              patGlow = max(ringA, ringB * 0.72) * 0.34;
            } else {
              // Fine sunlit architectural rays (fast squared power instead of pow(16) for Mali-G57)
              float ang = atan(vFloorXZ.y, vFloorXZ.x);
              float rc = max(0.0, cos(ang * 12.0 - uStageTime * 0.08));
              float rc2 = rc * rc;
              float rc4 = rc2 * rc2;
              float ray = rc4 * rc4 * rc4 * rc4;
              patGlow = ray * smoothstep(1.2, 3.0, r) * 0.24;
            }
            outgoingLight += mix(uSpotGlowColor, uSecondaryColor, 0.45) * patGlow * radialMask * (0.35 + 0.65 * litArea);
          }
          #include <opaque_fragment>`
        );
    };
    const vanillaRim = new THREE.Mesh(vanillaRimGeo, this.vanillaFloorMat);
    vanillaRim.position.y = 0.0;
    const vanillaFloor = new THREE.Mesh(vanillaTopGeo, this.vanillaFloorMat);
    vanillaFloor.rotation.x = -Math.PI / 2;
    vanillaFloor.position.y = 0.04;
    vanillaFloor.receiveShadow = !this.isSoftwareGl;
    this.vanillaFloorAndPropsGroup.add(vanillaRim);
    this.vanillaFloorAndPropsGroup.add(vanillaFloor);

    // Chamfered brushed metallic architectural stage trim bezel (80 segments)
    const borderRingGeo = new THREE.RingGeometry(6.46, 6.72, 80);
    this.vanillaBorderMat = new THREE.MeshStandardMaterial({
      color: 0xc9b497,
      metalness: 0.78,
      roughness: 0.28,
      envMap: this.studioEnvRT?.texture ?? null,
      envMapIntensity: 0.95,
    });
    this.borderRing = new THREE.Mesh(borderRingGeo, this.vanillaBorderMat);
    this.borderRing.rotation.x = -Math.PI / 2;
    this.borderRing.position.y = 0.042;
    this.vanillaFloorAndPropsGroup.add(this.borderRing);

    // Flush showcase center medallion with PLANAR top UVs (eliminates LatheGeometry radial UV smearing under feet!)
    this.daisGeo = new THREE.CircleGeometry(2.08, 96);
    this.daisMat = new THREE.MeshStandardMaterial({
      color: 0xfbf7f9,
      map: floorPbr.map,
      roughnessMap: floorPbr.roughnessMap,
      normalMap: floorPbr.normalMap,
      normalScale: new THREE.Vector2(0.55, 0.55),
      roughness: 0.22,
      metalness: 0.16,
      envMap: this.studioEnvRT?.texture ?? null,
      envMapIntensity: 1.05,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    this.daisMesh = new THREE.Mesh(this.daisGeo, this.daisMat);
    this.daisMesh.rotation.x = -Math.PI / 2;
    this.daisMesh.position.y = 0.050;
    this.daisMesh.receiveShadow = !this.isSoftwareGl;
    this.vanillaFloorAndPropsGroup.add(this.daisMesh);

    this.daisTrimGeo = new THREE.TorusGeometry(2.085, 0.010, 12, 80);
    this.daisTrimMat = new THREE.MeshStandardMaterial({
      color: 0xdcc4a2,
      metalness: 0.88,
      roughness: 0.24,
      envMap: this.studioEnvRT?.texture ?? null,
      envMapIntensity: 1.0,
    });
    this.daisTrimMesh = new THREE.Mesh(this.daisTrimGeo, this.daisTrimMat);
    this.daisTrimMesh.rotation.x = Math.PI / 2;
    this.daisTrimMesh.position.y = 0.048;
    this.vanillaFloorAndPropsGroup.add(this.daisTrimMesh);

    // Refined Hairline Luminous Stage Rings (80 segments — ultra smooth!)
    this.vanillaNeonRingMat = new THREE.MeshBasicMaterial({
      color: 0xf472b6,
      transparent: true,
      opacity: 0.52,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.FrontSide,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    this.loveOuterRing = new THREE.Mesh(new THREE.RingGeometry(6.34, 6.41, 80), this.vanillaNeonRingMat);
    this.loveOuterRing.rotation.x = -Math.PI / 2;
    this.loveOuterRing.position.y = 0.045;
    this.vanillaFloorAndPropsGroup.add(this.loveOuterRing);

    this.loveInnerRing = new THREE.Mesh(new THREE.RingGeometry(2.06, 2.11, 80), this.vanillaNeonRingMat);
    this.loveInnerRing.rotation.x = -Math.PI / 2;
    this.loveInnerRing.position.y = 0.045;
    this.vanillaFloorAndPropsGroup.add(this.loveInnerRing);

    // Soft diffused radial ambient floor sheen
    this.vanillaHaloTex = this.createRadialNeonHaloTexture();
    this.vanillaHaloMat = new THREE.MeshBasicMaterial({
      color: 0xf472b6,
      map: this.vanillaHaloTex,
      transparent: true,
      opacity: 0.22,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.FrontSide,
    });
    this.haloRing = new THREE.Mesh(new THREE.RingGeometry(5.55, 7.10, 64), this.vanillaHaloMat);
    this.haloRing.rotation.x = -Math.PI / 2;
    this.haloRing.position.y = 0.043;
    this.vanillaFloorAndPropsGroup.add(this.haloRing);

    // High-resolution optical textures + ALL original shaped floating particle artworks (zero boring circles-only fallback!)
    const maxAniso = this.maxAniso;
    const pTexSize = this.isMobileDevice ? 256 : 512;
    this.opticalBokehTex = createOpticalBokehTexture();
    this.opticalStarTex = createSoftStarGlintTexture();
    this.opticalPetalTex = createSilkPetalTexture();

    this.vanillaHeartTex = this.createKeyedNeonTexture(loveNeonImgUrl, pTexSize, 16, maxAniso, 0.04, 'heart');
    this.vanillaSakuraTex = this.createKeyedNeonTexture(sakuraNeonImgUrl, pTexSize, 16, maxAniso, 0.04, 'ring');
    this.vanillaButterflyTex = this.createKeyedNeonTexture(butterflyNeonImgUrl, pTexSize, 16, maxAniso, 0.04, 'ring');
    this.vanillaCrystalTex = this.createKeyedNeonTexture(crystalBowImgUrl, pTexSize, 16, maxAniso, 0.04, 'ring');
    this.vanillaCelestialTex = this.createKeyedNeonTexture(celestialNeonImgUrl, pTexSize, 16, maxAniso, 0.04, 'sparkle');
    this.vanillaSparkleTex = this.createKeyedNeonTexture(girlySparkleImgUrl, pTexSize, 14, maxAniso, 0.04, 'sparkle');
    this.vanillaFlameRibbonTex = this.createSeamlessFlameRibbonTexture(neonFlameRibbonImgUrl, 512, 256, maxAniso);
    this.vanillaFireOrbTex = this.createKeyedNeonTexture(neonFireOrbImgUrl, this.isMobileDevice ? 192 : 256, 16, maxAniso, 0.04, 'ring');

    // Animated Fiery Neon-Bloom Rings tightly hugging Stage Floor Outlines
    this.vanillaRingFireGroup = new THREE.Group();
    this.vanillaRingFireOverlayGeoOuter = new THREE.RingGeometry(6.27, 6.48, 72);
    this.vanillaRingFireOverlayGeoInner = new THREE.RingGeometry(2.03, 2.15, 64);
    this.vanillaRingFireBloomGeoOuter = new THREE.RingGeometry(5.96, 6.78, 72);
    this.vanillaRingFireBloomGeoInner = new THREE.RingGeometry(1.86, 2.32, 64);

    const makeRingFireShader = (isBloomPass: boolean) =>
      new THREE.ShaderMaterial({
        uniforms: {
          uGrooveTime: this.outlineGrooveUniforms.uGrooveTime,
          uRibbonMap: { value: this.vanillaFlameRibbonTex },
          uThemeColor: this.outlineGrooveUniforms.uThemeColor,
          uFireColor: this.outlineGrooveUniforms.uFireColor,
          uBloomBoost: this.outlineGrooveUniforms.uBloomBoost,
          uFireMix: this.outlineGrooveUniforms.uFireMix,
          uIsBloomPass: { value: isBloomPass ? 1.0 : 0.0 },
        },
        vertexShader: `
          varying vec2 vRingXY;
          void main() {
            vRingXY = position.xy;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: `
          precision mediump float;
          uniform float uGrooveTime;
          uniform sampler2D uRibbonMap;
          uniform vec3 uThemeColor;
          uniform vec3 uFireColor;
          uniform float uBloomBoost;
          uniform float uFireMix;
          uniform float uIsBloomPass;
          varying vec2 vRingXY;

          void main() {
            float rad = length(vRingXY);
            float ang = atan(vRingXY.y, vRingXY.x);
            bool isOuter = rad > 4.0;
            float rMin = isOuter ? (uIsBloomPass > 0.5 ? 5.96 : 6.27) : (uIsBloomPass > 0.5 ? 1.86 : 2.03);
            float rMax = isOuter ? (uIsBloomPass > 0.5 ? 6.78 : 6.48) : (uIsBloomPass > 0.5 ? 2.32 : 2.15);
            float v = clamp((rad - rMin) / max(0.001, rMax - rMin), 0.0, 1.0);
            float uFreq = isOuter ? 8.0 : 4.0;
            float dir = isOuter ? 1.0 : -1.0;

            float uA = (ang / 6.2831853) * uFreq + uGrooveTime * 0.42 * dir;
            float uB = (ang / 6.2831853) * (uFreq * 0.5) - uGrooveTime * 0.24 * dir + 0.37;
            vec4 texA = texture2D(uRibbonMap, vec2(uA, v));
            vec4 texB = texture2D(uRibbonMap, vec2(uB, 1.0 - v));

            float centered = abs(v - 0.5) * 2.0;
            float radialEnv = uIsBloomPass > 0.5
              ? exp(-centered * centered * 3.8)
              : (1.0 - smoothstep(0.55, 1.0, centered));

            float energy = (texA.a * 0.78 + texB.a * 0.45) * radialEnv;
            float lum = max(texA.r, max(texA.g, texA.b));
            float lumC = clamp(lum, 0.0, 1.0);
            vec3 ribbonRgb = mix(texA.rgb, texB.rgb, 0.32);
            vec3 neonFlameTint = mix(uThemeColor, mix(uFireColor, ribbonRgb, 0.65), uFireMix);
            vec3 hotCore = mix(neonFlameTint, vec3(1.0, 0.96, 0.92), (lumC * lumC) * (uIsBloomPass > 0.5 ? 0.35 : 0.75));
            float gain = (uIsBloomPass > 0.5 ? 0.68 : 1.15) * uBloomBoost;
            float alpha = clamp(energy * (uIsBloomPass > 0.5 ? 0.62 : 0.95) * uBloomBoost, 0.0, 1.0);
            gl_FragColor = vec4(hotCore * energy * gain, alpha);
          }
        `,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.FrontSide,
      });

    this.vanillaRingFireOverlayMat = makeRingFireShader(false);
    this.vanillaRingFireBloomMat = makeRingFireShader(true);

    const addStageRingFire = (
      geo: THREE.BufferGeometry,
      mat: THREE.ShaderMaterial,
      yPos: number,
      renderOrder: number,
      isBloom: boolean
    ) => {
      const m = new THREE.Mesh(geo, mat);
      m.rotation.x = -Math.PI / 2;
      m.position.y = yPos;
      m.renderOrder = renderOrder;
      if (isBloom) this.ringFireBloomMeshes.push(m);
      this.vanillaRingFireGroup.add(m);
    };
    addStageRingFire(this.vanillaRingFireBloomGeoOuter, this.vanillaRingFireBloomMat, 0.044, 2, true);
    addStageRingFire(this.vanillaRingFireBloomGeoInner, this.vanillaRingFireBloomMat, 0.044, 2, true);
    addStageRingFire(this.vanillaRingFireOverlayGeoOuter, this.vanillaRingFireOverlayMat, 0.047, 3, false);
    addStageRingFire(this.vanillaRingFireOverlayGeoInner, this.vanillaRingFireOverlayMat, 0.047, 3, false);
    this.vanillaFloorAndPropsGroup.add(this.vanillaRingFireGroup);

    // Chasing Fiery Comet Orbs along Outer & Inner Stage Rings
    const outerOrbCount = 48;
    const innerOrbCount = 28;
    this.ringOrbCount = outerOrbCount + innerOrbCount;
    const ringPosArr = new Float32Array(this.ringOrbCount * 3);
    const ringSeedArr = new Float32Array(this.ringOrbCount * 3);
    const ringOrbitArr = new Float32Array(this.ringOrbCount * 4);
    for (let i = 0; i < this.ringOrbCount; i++) {
      const isOuter = i < outerOrbCount;
      const idx = isOuter ? i : i - outerOrbCount;
      const groupLen = isOuter ? outerOrbCount : innerOrbCount;
      const radius = isOuter ? 6.375 : 2.09;
      const baseAng = (idx / groupLen) * Math.PI * 2;
      const dir = idx % 3 === 0 ? -1 : 1;
      const speedMul = (isOuter ? 0.24 : 0.42) * dir * (0.85 + 0.3 * ((idx * 17) % 5) / 4);
      const bobPhase = idx * 1.13 + (isOuter ? 0 : 2.1);
      const sizeScale = (isOuter ? 1.05 : 0.85) * (0.78 + 0.44 * (((idx * 29) % 7) / 6));
      const yBase = isOuter ? 0.08 : 0.072;

      ringPosArr[i * 3] = Math.cos(baseAng) * radius;
      ringPosArr[i * 3 + 1] = yBase;
      ringPosArr[i * 3 + 2] = Math.sin(baseAng) * radius;
      ringSeedArr[i * 3] = (idx / groupLen) * 6.28318;
      ringSeedArr[i * 3 + 1] = speedMul;
      ringSeedArr[i * 3 + 2] = sizeScale;
      ringOrbitArr[i * 4] = radius;
      ringOrbitArr[i * 4 + 1] = baseAng;
      ringOrbitArr[i * 4 + 2] = bobPhase;
      ringOrbitArr[i * 4 + 3] = yBase;
    }

    this.outlineRingOrbsGeo = new THREE.BufferGeometry();
    this.outlineRingOrbsGeo.setAttribute('position', new THREE.BufferAttribute(ringPosArr, 3));
    this.outlineRingOrbsGeo.setAttribute('aOrbSeed', new THREE.BufferAttribute(ringSeedArr, 3));
    this.outlineRingOrbsGeo.setAttribute('aOrbOrbit', new THREE.BufferAttribute(ringOrbitArr, 4));

    this.outlineRingOrbsMat = new THREE.ShaderMaterial({
      uniforms: {
        uGrooveTime: this.outlineGrooveUniforms.uGrooveTime,
        uPixelRatio: { value: this.renderer.getPixelRatio() },
        uOrbSize: { value: DEFAULT_STAGE_PROPERTIES.outlineGrooveSize },
        uMaxOrbPx: { value: this.isMobileDevice ? 40.0 : 66.0 },
        uOrbMap: { value: this.vanillaFireOrbTex },
        uThemeColor: this.outlineGrooveUniforms.uThemeColor,
        uFireColor: this.outlineGrooveUniforms.uFireColor,
        uBloomBoost: this.outlineGrooveUniforms.uBloomBoost,
        uFireMix: this.outlineGrooveUniforms.uFireMix,
      },
      vertexShader: `
        uniform float uGrooveTime;
        uniform float uPixelRatio;
        uniform float uOrbSize;
        uniform float uMaxOrbPx;
        attribute vec3 aOrbSeed;
        attribute vec4 aOrbOrbit;
        varying float vAlpha;
        varying float vRot;
        void main() {
          float ang = aOrbOrbit.y + uGrooveTime * aOrbSeed.y + sin(uGrooveTime * 2.1 + aOrbOrbit.z) * 0.04;
          float r = aOrbOrbit.x + sin(uGrooveTime * 3.4 + aOrbOrbit.z) * 0.032;
          vec3 orbPos = vec3(
            cos(ang) * r,
            aOrbOrbit.w + sin(uGrooveTime * 4.2 + aOrbOrbit.z) * 0.025,
            sin(ang) * r
          );
          float groovePulse = 0.80 + 0.28 * sin(uGrooveTime * 4.4 + aOrbSeed.x * 3.0);
          vAlpha = 0.84 + 0.16 * sin(uGrooveTime * 5.2 + aOrbSeed.x * 5.0);
          vRot = uGrooveTime * (1.85 * aOrbSeed.y) + aOrbSeed.x;
          vec4 mvPos = modelViewMatrix * vec4(orbPos, 1.0);
          gl_Position = projectionMatrix * mvPos;
          float distScale = 310.0 / max(0.85, -mvPos.z);
          gl_PointSize = clamp(aOrbSeed.z * 0.24 * groovePulse * uOrbSize * uPixelRatio * distScale, 7.0 * uOrbSize, uMaxOrbPx * uOrbSize);
        }
      `,
      fragmentShader: `
        precision mediump float;
        uniform sampler2D uOrbMap;
        uniform vec3 uThemeColor;
        uniform vec3 uFireColor;
        uniform float uBloomBoost;
        uniform float uFireMix;
        varying float vAlpha;
        varying float vRot;
        void main() {
          vec2 uv = gl_PointCoord - 0.5;
          float c = cos(vRot);
          float s = sin(vRot);
          vec2 ruv = vec2(uv.x * c - uv.y * s, uv.x * s + uv.y * c) + 0.5;
          float inBox = step(0.0, ruv.x) * step(ruv.x, 1.0) * step(0.0, ruv.y) * step(ruv.y, 1.0);
          vec4 tex = texture2D(uOrbMap, clamp(ruv, 0.0, 1.0)) * inBox;
          float strength = max(tex.a, max(tex.r, max(tex.g, tex.b)));
          float lum = max(tex.r, max(tex.g, tex.b));
          float lumC = clamp(lum, 0.0, 1.0);
          vec3 flameTint = mix(uThemeColor, mix(uFireColor, tex.rgb, 0.72), uFireMix);
          vec3 col = mix(flameTint * max(lum, strength), vec3(1.0, 0.96, 0.92), (lumC * lumC) * 0.72);
          float boost = 1.25 * uBloomBoost;
          gl_FragColor = vec4(col * boost * vAlpha, clamp(strength * vAlpha, 0.0, 1.0));
        }
      `,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.outlineRingOrbsPoints = new THREE.Points(this.outlineRingOrbsGeo, this.outlineRingOrbsMat);
    this.outlineRingOrbsPoints.frustumCulled = false;
    this.outlineRingOrbsPoints.renderOrder = 6;
    this.vanillaFloorAndPropsGroup.add(this.outlineRingOrbsPoints);

    // GPU Particle Layer 1: Slowly rising themed hollow neon outlines (follows dancer + frames whole stage)
    const heartCount = this.isMobileDevice ? 48 : 64;
    this.baseParticleHeartCount = heartCount;
    const heartPos = new Float32Array(heartCount * 3);
    const heartParams = new Float32Array(heartCount * 4);
    const heartFollow = new Float32Array(heartCount);
    for (let i = 0; i < heartCount; i++) {
      const h1 = Math.sin(i * 12.9898 + 1.23) * 43758.5453;
      const r1 = h1 - Math.floor(h1);
      const h2 = Math.sin(i * 78.233 + 4.56) * 43758.5453;
      const r2 = h2 - Math.floor(h2);
      const h3 = Math.sin(i * 39.425 + 7.89) * 43758.5453;
      const r3 = h3 - Math.floor(h3);

      const isFollower = i % 2 === 0;
      const angle = i * 2.399963 + r1 * 0.48;
      const radius = isFollower ? 0.52 + r2 * 1.65 : 1.95 + r2 * 3.35;
      heartPos[i * 3] = Math.cos(angle) * radius;
      heartPos[i * 3 + 1] = 0.12;
      heartPos[i * 3 + 2] = Math.sin(angle) * radius;

      heartParams[i * 4] = i / heartCount + r1 * 0.04;
      heartParams[i * 4 + 1] = 0.24 + r2 * 0.16;
      heartParams[i * 4 + 2] = 0.46 + r3 * 0.36;
      heartParams[i * 4 + 3] = r1;
      heartFollow[i] = isFollower ? 1.0 : 0.0;
    }

    this.vanillaHeartGeo = new THREE.BufferGeometry();
    this.vanillaHeartGeo.setAttribute('position', new THREE.BufferAttribute(heartPos, 3));
    this.vanillaHeartGeo.setAttribute('aParams', new THREE.BufferAttribute(heartParams, 4));
    this.vanillaHeartGeo.setAttribute('aFollow', new THREE.BufferAttribute(heartFollow, 1));

    this.vanillaHeartMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uPixelRatio: { value: this.renderer.getPixelRatio() },
        uMaxPointSize: { value: this.isMobileDevice ? 54.0 : 92.0 },
        uSizeMult: { value: DEFAULT_STAGE_PROPERTIES.particleSize },
        uMap: { value: this.vanillaHeartTex },
        uGlowBoost: { value: 2.15 },
        uMotionMode: { value: 0.0 },
        uFocusXZ: { value: new THREE.Vector2(0, 0) },
        uTintA: { value: new THREE.Color(0xff004c) },
        uTintB: { value: new THREE.Color(0xff1e78) },
        uTintC: { value: new THREE.Color(0xff4da6) },
      },
      vertexShader: `
        uniform float uTime;
        uniform float uPixelRatio;
        uniform float uMaxPointSize;
        uniform float uSizeMult;
        uniform float uMotionMode;
        uniform vec2 uFocusXZ;
        uniform vec3 uTintA;
        uniform vec3 uTintB;
        uniform vec3 uTintC;
        attribute vec4 aParams;
        attribute float aFollow;
        varying float vAlpha;
        varying float vRot;
        varying vec3 vTint;
        void main() {
          float speedMult = uMotionMode > 1.5 ? 0.20 : 0.25;
          float life = fract(aParams.x + uTime * (aParams.y * speedMult));
          vec3 p = position;
          p.x += uFocusXZ.x * aFollow;
          p.z += uFocusXZ.y * aFollow;
          p.y += life * (aFollow > 0.5 ? 2.55 : 3.50);
          float swayT = uTime * (uMotionMode > 0.5 && uMotionMode < 1.5 ? 1.25 : 0.85) + aParams.w * 6.28318;
          float swayAmp = uMotionMode > 0.5 && uMotionMode < 1.5 ? 0.20 : 0.13;
          p.x += sin(swayT) * (swayAmp + 0.14 * life);
          p.z += cos(swayT * 0.81) * (swayAmp + 0.14 * life);
          float fadeIn = smoothstep(0.0, 0.12, life);
          float fadeOut = 1.0 - smoothstep(0.70, 1.0, life);
          float pulse = 0.92 + 0.08 * sin(uTime * 2.4 + aParams.w * 12.0);
          vAlpha = fadeIn * fadeOut * (0.90 + 0.10 * sin(uTime * 3.0 + aParams.x * 16.0));
          float tiltAmp = uMotionMode > 1.5 ? 0.14 : (uMotionMode > 0.5 ? 0.30 : 0.24);
          vRot = sin(uTime * 1.15 + aParams.w * 9.0) * tiltAmp;
          float sel = fract(aParams.w * 3.73);
          vTint = sel < 0.5 ? mix(uTintA, uTintB, sel * 2.0) : mix(uTintB, uTintC, (sel - 0.5) * 2.0);
          vec4 mvPos = modelViewMatrix * vec4(p, 1.0);
          gl_Position = projectionMatrix * mvPos;
          float distScale = 350.0 / max(0.85, -mvPos.z);
          gl_PointSize = clamp(aParams.z * uSizeMult * pulse * uPixelRatio * distScale, 10.0 * uSizeMult, uMaxPointSize * uSizeMult);
        }
      `,
      fragmentShader: `
        precision mediump float;
        uniform sampler2D uMap;
        uniform float uGlowBoost;
        varying float vAlpha;
        varying float vRot;
        varying vec3 vTint;
        void main() {
          vec2 uv = gl_PointCoord - 0.5;
          float c = cos(vRot);
          float s = sin(vRot);
          vec2 ruv = vec2(uv.x * c - uv.y * s, uv.x * s + uv.y * c) + 0.5;
          float inBox = step(0.0, ruv.x) * step(ruv.x, 1.0) * step(0.0, ruv.y) * step(ruv.y, 1.0);
          vec4 tex = texture2D(uMap, clamp(ruv, 0.0, 1.0)) * inBox;
          float strength = max(tex.a, max(tex.r, max(tex.g, tex.b)));
          float lum = max(tex.r, max(tex.g, tex.b));
          vec3 vividTint = mix(vTint * max(lum, strength) * 1.35, tex.rgb * (0.78 + 0.52 * vTint), 0.56);
          vec3 col = mix(vividTint, vec3(1.0, 0.94, 0.97), smoothstep(0.68, 0.99, lum) * 0.65);
          gl_FragColor = vec4(col * uGlowBoost * vAlpha, clamp(strength * vAlpha * 1.15, 0.0, 1.0));
        }
      `,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.vanillaHeartPoints = new THREE.Points(this.vanillaHeartGeo, this.vanillaHeartMat);
    this.vanillaHeartPoints.frustumCulled = false;
    this.vanillaHeartPoints.renderOrder = 6;
    this.vanillaStageGroup.add(this.vanillaHeartPoints);

    // GPU Particle Layer 2: Delicate girly sparkles ✨ rising & twinkling around dancer and stage
    const sparkleCount = this.isMobileDevice ? 96 : 136;
    this.baseParticleSparkleCount = sparkleCount;
    const spPos = new Float32Array(sparkleCount * 3);
    const spParams = new Float32Array(sparkleCount * 4);
    const spFollow = new Float32Array(sparkleCount);
    for (let i = 0; i < sparkleCount; i++) {
      const h1 = Math.sin(i * 41.123 + 2.71) * 43758.5453;
      const r1 = h1 - Math.floor(h1);
      const h2 = Math.sin(i * 93.719 + 5.13) * 43758.5453;
      const r2 = h2 - Math.floor(h2);
      const h3 = Math.sin(i * 19.371 + 8.42) * 43758.5453;
      const r3 = h3 - Math.floor(h3);

      const isFollower = i % 2 === 0;
      const angle = i * 2.399963 + r2 * 0.65;
      const radius = isFollower ? 0.42 + r1 * 2.15 : 1.75 + r1 * 4.05;
      spPos[i * 3] = Math.cos(angle) * radius;
      spPos[i * 3 + 1] = 0.06;
      spPos[i * 3 + 2] = Math.sin(angle) * radius;

      spParams[i * 4] = i / sparkleCount + r3 * 0.07;
      spParams[i * 4 + 1] = 0.20 + r2 * 0.22;
      spParams[i * 4 + 2] = 0.12 + r3 * 0.15;
      spParams[i * 4 + 3] = r1;
      spFollow[i] = isFollower ? 1.0 : 0.0;
    }

    this.vanillaSparkleGeo = new THREE.BufferGeometry();
    this.vanillaSparkleGeo.setAttribute('position', new THREE.BufferAttribute(spPos, 3));
    this.vanillaSparkleGeo.setAttribute('aParams', new THREE.BufferAttribute(spParams, 4));
    this.vanillaSparkleGeo.setAttribute('aFollow', new THREE.BufferAttribute(spFollow, 1));

    this.vanillaSparkleMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uPixelRatio: { value: this.renderer.getPixelRatio() },
        uMaxPointSize: { value: this.isMobileDevice ? 28.0 : 46.0 },
        uSizeMult: { value: DEFAULT_STAGE_PROPERTIES.particleSize },
        uMap: { value: this.vanillaSparkleTex },
        uFocusXZ: { value: new THREE.Vector2(0, 0) },
        uTintA: { value: new THREE.Color(0xfff4f8) },
        uTintB: { value: new THREE.Color(0xff4295) },
        uTintC: { value: new THREE.Color(0xff0858) },
      },
      vertexShader: `
        uniform float uTime;
        uniform float uPixelRatio;
        uniform float uMaxPointSize;
        uniform float uSizeMult;
        uniform vec2 uFocusXZ;
        uniform vec3 uTintA;
        uniform vec3 uTintB;
        uniform vec3 uTintC;
        attribute vec4 aParams;
        attribute float aFollow;
        varying float vAlpha;
        varying float vRot;
        varying vec3 vTint;
        void main() {
          float life = fract(aParams.x + uTime * (aParams.y * 0.26));
          vec3 p = position;
          p.x += uFocusXZ.x * aFollow;
          p.z += uFocusXZ.y * aFollow;
          p.y += life * (aFollow > 0.5 ? 2.60 : 3.45);
          float swirl = uTime * 0.6 + aParams.w * 6.28318;
          p.x += sin(swirl) * 0.15;
          p.z += cos(swirl * 0.9) * 0.15;
          float fadeIn = smoothstep(0.0, 0.12, life);
          float fadeOut = 1.0 - smoothstep(0.72, 1.0, life);
          float twinkle = 0.30 + 0.70 * pow(0.5 + 0.5 * sin(uTime * (2.8 + aParams.w * 3.4) + aParams.x * 36.0), 2.0);
          vAlpha = fadeIn * fadeOut * twinkle;
          vRot = aParams.w * 6.28318 + uTime * (0.35 - aParams.w * 0.7);
          float sel = fract(aParams.w * 5.19);
          vTint = sel < 0.5 ? mix(uTintA, uTintB, sel * 2.0) : mix(uTintB, uTintC, (sel - 0.5) * 2.0);
          vec4 mvPos = modelViewMatrix * vec4(p, 1.0);
          gl_Position = projectionMatrix * mvPos;
          float distScale = 320.0 / max(0.85, -mvPos.z);
          gl_PointSize = clamp(aParams.z * uSizeMult * (0.75 + 0.45 * twinkle) * uPixelRatio * distScale, 4.0 * uSizeMult, uMaxPointSize * uSizeMult);
        }
      `,
      fragmentShader: `
        precision mediump float;
        uniform sampler2D uMap;
        varying float vAlpha;
        varying float vRot;
        varying vec3 vTint;
        void main() {
          vec2 uv = gl_PointCoord - 0.5;
          float c = cos(vRot);
          float s = sin(vRot);
          vec2 ruv = vec2(uv.x * c - uv.y * s, uv.x * s + uv.y * c) + 0.5;
          float inBox = step(0.0, ruv.x) * step(ruv.x, 1.0) * step(0.0, ruv.y) * step(ruv.y, 1.0);
          vec4 tex = texture2D(uMap, clamp(ruv, 0.0, 1.0)) * inBox;
          float strength = max(tex.a, max(tex.r, max(tex.g, tex.b)));
          vec3 col = tex.rgb * vTint * 1.62;
          gl_FragColor = vec4(col * vAlpha, strength * vAlpha);
        }
      `,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.vanillaSparklePoints = new THREE.Points(this.vanillaSparkleGeo, this.vanillaSparkleMat);
    this.vanillaSparklePoints.frustumCulled = false;
    this.vanillaSparklePoints.renderOrder = 7;
    this.vanillaStageGroup.add(this.vanillaSparklePoints);

    // Scenic Perimeter Kawaii Neon Road Lamps with Downward Spotlight Beams (6 lamps via 4 InstancedMesh draw calls)
    const lampPlacements = [
      { angle: -2.10, radius: 5.18, scale: 1.0 },
      { angle: -1.26, radius: 5.10, scale: 1.04 },
      { angle: -0.45, radius: 5.26, scale: 1.06 },
      { angle: 0.45, radius: 5.26, scale: 1.06 },
      { angle: 1.26, radius: 5.10, scale: 1.04 },
      { angle: 2.10, radius: 5.18, scale: 1.0 },
    ];
    const lampCount = lampPlacements.length;
    const lampGeos = buildRoadLampGeometries();
    this.vanillaLampPostGeo = lampGeos.postGeo;
    this.vanillaLampOutlineGeo = lampGeos.outlineGeo;
    this.vanillaLampOutlineBloomGeo = lampGeos.outlineBloomGeo;
    this.vanillaLampBulbGeo = lampGeos.bulbGeo;
    this.vanillaLampBeamGeo = lampGeos.beamGeo;

    const attachLampSway = (mat: THREE.Material, cacheKey: string, swayWeight: number) => {
      mat.customProgramCacheKey = () => cacheKey;
      mat.onBeforeCompile = (shader) => {
        shader.uniforms.uLampTime = this.lampSwayUniforms.uLampTime;
        shader.uniforms.uLampSway = this.lampSwayUniforms.uLampSway;
        shader.vertexShader = shader.vertexShader
          .replace(
            '#include <common>',
            `#include <common>
            uniform float uLampTime;
            uniform vec2 uLampSway;`
          )
          .replace(
            '#include <begin_vertex>',
            `#include <begin_vertex>
            float lampH = clamp(transformed.y / 2.40, 0.0, 1.25);
            float lampBend = lampH * lampH;
            float lampPhase = 0.0;
            #ifdef USE_INSTANCING
              lampPhase = instanceMatrix[3][0] * 0.72 + instanceMatrix[3][2] * 1.14;
            #endif
            float swayX = sin(uLampTime * 1.35 + lampPhase) * 0.024;
            float swayZ = cos(uLampTime * 1.10 + lampPhase * 0.85) * 0.020;
            float swX = uLampSway.x * ${swayWeight.toFixed(2)};
            float swZ = uLampSway.y * ${swayWeight.toFixed(2)};
            transformed.x += (swayX + swX) * lampBend;
            transformed.z += (swayZ + swZ) * lampBend;`
          );
      };
    };

    const createOutlineBloomMaterial = (isLampInstanced: boolean) =>
      new THREE.ShaderMaterial({
        uniforms: {
          uGrooveTime: this.outlineGrooveUniforms.uGrooveTime,
          uRibbonMap: { value: this.vanillaFlameRibbonTex },
          uThemeColor: this.outlineGrooveUniforms.uThemeColor,
          uFireColor: this.outlineGrooveUniforms.uFireColor,
          uBloomBoost: this.outlineGrooveUniforms.uBloomBoost,
          uFireMix: this.outlineGrooveUniforms.uFireMix,
          uLampTime: this.lampSwayUniforms.uLampTime,
          uLampSway: this.lampSwayUniforms.uLampSway,
        },
        vertexShader: `
          uniform float uLampTime;
          uniform vec2 uLampSway;
          varying vec2 vBloomUv;
          varying vec3 vBloomViewNormal;
          varying vec3 vBloomViewPos;
          varying float vPhaseBias;
          void main() {
            vBloomUv = uv;
            vec3 transformed = position;
            mat4 mv = modelViewMatrix;
            vPhaseBias = 0.0;
            #ifdef USE_INSTANCING
              mv = modelViewMatrix * instanceMatrix;
              vPhaseBias = instanceMatrix[3][0] * 0.37 + instanceMatrix[3][2] * 0.53;
              ${
                isLampInstanced
                  ? `
              float lampH = clamp(transformed.y / 2.40, 0.0, 1.25);
              float lampBend = lampH * lampH;
              float lampPhase = instanceMatrix[3][0] * 0.72 + instanceMatrix[3][2] * 1.14;
              transformed.x += (sin(uLampTime * 1.35 + lampPhase) * 0.024 + uLampSway.x * 0.24) * lampBend;
              transformed.z += (cos(uLampTime * 1.10 + lampPhase * 0.85) * 0.020 + uLampSway.y * 0.24) * lampBend;
              `
                  : ''
              }
            #endif
            vec4 mvPos = mv * vec4(transformed, 1.0);
            vBloomViewPos = -mvPos.xyz;
            vBloomViewNormal = normalize(mat3(mv) * normal);
            gl_Position = projectionMatrix * mvPos;
          }
        `,
        fragmentShader: `
          precision mediump float;
          uniform float uGrooveTime;
          uniform sampler2D uRibbonMap;
          uniform vec3 uThemeColor;
          uniform vec3 uFireColor;
          uniform float uBloomBoost;
          uniform float uFireMix;
          varying vec2 vBloomUv;
          varying vec3 vBloomViewNormal;
          varying vec3 vBloomViewPos;
          varying float vPhaseBias;
          void main() {
            float ndv = abs(dot(normalize(vBloomViewNormal), normalize(vBloomViewPos)));
            float bloomEnv = ndv * sqrt(max(0.0, ndv));

            float flowA = vBloomUv.x * 1.45 - uGrooveTime * 0.55 + vPhaseBias;
            float flowB = vBloomUv.x * 0.85 + uGrooveTime * 0.34 - vPhaseBias;
            vec4 texA = texture2D(uRibbonMap, vec2(flowA, 0.26 + 0.48 * vBloomUv.y));
            vec4 texB = texture2D(uRibbonMap, vec2(flowB, 0.74 - 0.48 * vBloomUv.y));

            float flameMask = clamp(0.28 + (texA.a * 0.72 + texB.a * 0.42), 0.0, 1.35);
            float lum = max(texA.r, max(texA.g, texA.b));
            float lumC = clamp(lum, 0.0, 1.0);
            vec3 ribbonRgb = mix(texA.rgb, texB.rgb, 0.35);
            vec3 neonFlame = mix(uThemeColor, mix(uFireColor, ribbonRgb, 0.68), uFireMix);
            vec3 col = mix(neonFlame, vec3(1.0, 0.95, 0.90), (lumC * lumC) * 0.45);
            float alpha = clamp(bloomEnv * flameMask * 0.55 * uBloomBoost, 0.0, 0.95);
            gl_FragColor = vec4(col * bloomEnv * flameMask * 0.88 * uBloomBoost, alpha);
          }
        `,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
      });

    this.vanillaLampPostMat = new THREE.MeshStandardMaterial({
      color: 0x3b3336,
      metalness: 0.78,
      roughness: 0.28,
      envMap: this.studioEnvRT?.texture ?? null,
      envMapIntensity: 0.98,
    });
    attachLampSway(this.vanillaLampPostMat, 'lamp-post-sway-v2', 0.20);

    this.vanillaLampOutlineMat = new THREE.MeshBasicMaterial({
      color: 0xf472b6,
      transparent: true,
      opacity: 0.65,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    attachLampSway(this.vanillaLampOutlineMat, 'lamp-outline-sway-v2', 0.20);
    this.vanillaLampOutlineBloomMat = createOutlineBloomMaterial(true);

    // Smooth blown opal glass lantern globe with soft inner luminance
    this.vanillaLampBulbMat = new THREE.MeshStandardMaterial({
      color: 0xfff8f0,
      emissive: new THREE.Color(0xffe7d1),
      emissiveIntensity: 1.35,
      roughness: 0.16,
      metalness: 0.04,
      envMap: this.studioEnvRT?.texture ?? null,
      envMapIntensity: 0.75,
    });
    attachLampSway(this.vanillaLampBulbMat, 'lamp-bulb-sway-v2', 0.20);

    this.vanillaLampBeamMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uBeamColor: { value: new THREE.Color(0xff146c) },
        uIntensity: { value: 0.44 },
        uLampTime: this.lampSwayUniforms.uLampTime,
        uLampSway: this.lampSwayUniforms.uLampSway,
      },
      vertexShader: `
        uniform float uLampTime;
        uniform vec2 uLampSway;
        varying vec2 vBeamUv;
        varying vec3 vBeamViewNormal;
        varying vec3 vBeamViewPos;
        void main() {
          vBeamUv = uv;
          vec3 transformed = position;
          float lampH = clamp(transformed.y / 2.40, 0.0, 1.25);
          float lampBend = lampH * lampH;
          float lampPhase = 0.0;
          mat4 mv = modelViewMatrix;
          #ifdef USE_INSTANCING
            lampPhase = instanceMatrix[3][0] * 0.72 + instanceMatrix[3][2] * 1.14;
            mv = modelViewMatrix * instanceMatrix;
          #endif
          transformed.x += (sin(uLampTime * 1.35 + lampPhase) * 0.024 + uLampSway.x * 0.24) * lampBend;
          transformed.z += (cos(uLampTime * 1.10 + lampPhase * 0.85) * 0.020 + uLampSway.y * 0.24) * lampBend;
          vec4 mvPos = mv * vec4(transformed, 1.0);
          vBeamViewPos = -mvPos.xyz;
          vBeamViewNormal = normalize(mat3(mv) * normal);
          gl_Position = projectionMatrix * mvPos;
        }
      `,
      fragmentShader: `
        precision mediump float;
        uniform float uTime;
        uniform vec3 uBeamColor;
        uniform float uIntensity;
        varying vec2 vBeamUv;
        varying vec3 vBeamViewNormal;
        varying vec3 vBeamViewPos;
        void main() {
          float ndv = abs(dot(normalize(vBeamViewNormal), normalize(vBeamViewPos)));
          float edgeSoft = ndv * ndv;
          float bottomFade = smoothstep(0.0, 0.14, vBeamUv.y);
          float beamY = max(0.0, vBeamUv.y);
          float beamReach = 0.24 + 0.76 * (beamY * inversesqrt(max(1e-4, sqrt(beamY))));
          float airShimmer = 0.90 + 0.10 * sin(vBeamUv.y * 10.0 - uTime * 1.6 + vBeamUv.x * 12.566);
          float alpha = edgeSoft * bottomFade * beamReach * airShimmer * uIntensity * 1.42;
          vec3 col = mix(uBeamColor, vec3(1.0, 0.95, 0.98), (beamY * beamY * (0.6 * beamY + 0.4)) * 0.55);
          gl_FragColor = vec4(col * alpha, alpha);
        }
      `,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.FrontSide,
    });

    this.lampPostInst = new THREE.InstancedMesh(this.vanillaLampPostGeo, this.vanillaLampPostMat, lampCount);
    this.lampOutlineInst = new THREE.InstancedMesh(this.vanillaLampOutlineGeo, this.vanillaLampOutlineMat, lampCount);
    this.lampOutlineBloomInst = new THREE.InstancedMesh(
      this.vanillaLampOutlineBloomGeo,
      this.vanillaLampOutlineBloomMat,
      lampCount
    );
    this.lampBulbInst = new THREE.InstancedMesh(this.vanillaLampBulbGeo, this.vanillaLampBulbMat, lampCount);
    this.lampBeamInst = new THREE.InstancedMesh(this.vanillaLampBeamGeo, this.vanillaLampBeamMat, lampCount);

    this.lampPostInst.frustumCulled = this.smartFrustumCulling;
    this.lampOutlineInst.frustumCulled = this.smartFrustumCulling;
    this.lampOutlineBloomInst.frustumCulled = this.smartFrustumCulling;
    this.lampBulbInst.frustumCulled = this.smartFrustumCulling;
    this.lampBeamInst.frustumCulled = this.smartFrustumCulling;
    this.lampOutlineInst.renderOrder = 4;
    this.lampOutlineBloomInst.renderOrder = 4;
    this.lampBulbInst.renderOrder = 4;
    this.lampBeamInst.renderOrder = 5;

    const propOrbSeeds: number[] = [];
    const propOrbLampMeta: number[] = [];
    const tmpVec = new THREE.Vector3();

    const addPathOrbs = (
      pathSpec: OutlineOrbPath,
      instMatrix: THREE.Matrix4,
      countOnPath: number,
      lampOriginX: number,
      lampOriginZ: number,
      isLampFlag: number
    ) => {
      const pts = pathSpec.points;
      const flat = new Float32Array(pts.length * 3);
      for (let pIdx = 0; pIdx < pts.length; pIdx++) {
        tmpVec.copy(pts[pIdx]).applyMatrix4(instMatrix);
        flat[pIdx * 3] = tmpVec.x;
        flat[pIdx * 3 + 1] = tmpVec.y;
        flat[pIdx * 3 + 2] = tmpVec.z;
      }
      for (let k = 0; k < countOnPath; k++) {
        const phase0 = (k / countOnPath + (lampOriginX * 0.13 + lampOriginZ * 0.19)) % 1;
        this.propOrbTracks.push({
          pts: flat,
          ptCount: pts.length,
          closed: pathSpec.closed,
          phase0: phase0 < 0 ? phase0 + 1 : phase0,
          speedMul: pathSpec.speedMul * (0.88 + 0.24 * (k % 2)),
          bobPhase: this.propOrbTracks.length * 0.91,
        });
        propOrbSeeds.push(phase0 * 6.28318, pathSpec.speedMul, pathSpec.sizeScale);
        propOrbLampMeta.push(lampOriginX, lampOriginZ, isLampFlag);
      }
    };

    const lampDummy = new THREE.Object3D();
    for (let i = 0; i < lampCount; i++) {
      const lp = lampPlacements[i];
      const lx = Math.sin(lp.angle) * lp.radius;
      const lz = -Math.cos(lp.angle) * lp.radius;
      const rotY = Math.atan2(-lx, -lz);
      const s = lp.scale;

      lampDummy.position.set(lx, 0.04, lz);
      lampDummy.rotation.set(0, rotY, 0);
      lampDummy.scale.set(s, s, s);
      lampDummy.updateMatrix();
      this.lampPostInst.setMatrixAt(i, lampDummy.matrix);
      this.lampOutlineInst.setMatrixAt(i, lampDummy.matrix);
      this.lampOutlineBloomInst.setMatrixAt(i, lampDummy.matrix);
      this.lampBulbInst.setMatrixAt(i, lampDummy.matrix);
      this.lampBeamInst.setMatrixAt(i, lampDummy.matrix);

      for (let pi = 0; pi < lampGeos.orbPaths.length; pi++) {
        addPathOrbs(lampGeos.orbPaths[pi], lampDummy.matrix, 2, lx, lz, 1.0);
      }

      // Exact floor world XZ directly beneath this lamp's downward spotlight cone
      const poolX = lx + Math.sin(rotY) * ROAD_LAMP_HEAD_Z * s;
      const poolZ = lz + Math.cos(rotY) * ROAD_LAMP_HEAD_Z * s;
      this.baseLampPools.push(new THREE.Vector2(poolX, poolZ));
      this.floorSpotUniforms.uLampPools.value[i].set(poolX, poolZ);
    }
    this.rebuildLampFloorLut(1.0);

    this.lampPostInst.instanceMatrix.needsUpdate = true;
    this.lampOutlineInst.instanceMatrix.needsUpdate = true;
    this.lampOutlineBloomInst.instanceMatrix.needsUpdate = true;
    this.lampBulbInst.instanceMatrix.needsUpdate = true;
    this.lampBeamInst.instanceMatrix.needsUpdate = true;
    this.lampPostInst.computeBoundingSphere();
    this.lampOutlineInst.computeBoundingSphere();
    this.lampOutlineBloomInst.computeBoundingSphere();
    this.lampBulbInst.computeBoundingSphere();
    this.lampBeamInst.computeBoundingSphere();

    this.vanillaPropsGroup.add(this.lampPostInst);
    this.vanillaPropsGroup.add(this.lampOutlineInst);
    this.vanillaPropsGroup.add(this.lampOutlineBloomInst);
    this.vanillaPropsGroup.add(this.lampBulbInst);
    this.vanillaPropsGroup.add(this.lampBeamInst);

    // Cute Simple Neon Stage Benches placed cozy beside the road lamps (4 benches via 3 InstancedMesh draw calls)
    const benchPlacements = [
      { angle: -1.84, radius: 4.36, scale: 1.0 },
      { angle: -1.00, radius: 4.38, scale: 1.0 },
      { angle: 1.00, radius: 4.38, scale: 1.0 },
      { angle: 1.84, radius: 4.36, scale: 1.0 },
    ];
    const benchCount = benchPlacements.length;
    const benchGeos = buildNeonBenchGeometries();
    this.vanillaBenchFrameGeo = benchGeos.frameGeo;
    this.vanillaBenchCushionGeo = benchGeos.cushionGeo;
    this.vanillaBenchNeonGeo = benchGeos.neonGeo;
    this.vanillaBenchNeonBloomGeo = benchGeos.neonBloomGeo;

    this.vanillaBenchFrameMat = new THREE.MeshStandardMaterial({
      color: 0xcab08d,
      metalness: 0.85,
      roughness: 0.25,
      envMap: this.studioEnvRT?.texture ?? null,
      envMapIntensity: 1.0,
    });
    this.vanillaBenchCushionMat = new THREE.MeshStandardMaterial({
      color: 0xe6cdd9,
      roughness: 0.78,
      metalness: 0.04,
      envMap: this.studioEnvRT?.texture ?? null,
      envMapIntensity: 0.35,
    });
    this.vanillaBenchNeonMat = new THREE.MeshBasicMaterial({
      color: 0xf472b6,
      transparent: true,
      opacity: 0.58,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.vanillaBenchNeonBloomMat = createOutlineBloomMaterial(false);

    this.benchFrameInst = new THREE.InstancedMesh(this.vanillaBenchFrameGeo, this.vanillaBenchFrameMat, benchCount);
    this.benchCushionInst = new THREE.InstancedMesh(this.vanillaBenchCushionGeo, this.vanillaBenchCushionMat, benchCount);
    this.benchNeonInst = new THREE.InstancedMesh(this.vanillaBenchNeonGeo, this.vanillaBenchNeonMat, benchCount);
    this.benchNeonBloomInst = new THREE.InstancedMesh(
      this.vanillaBenchNeonBloomGeo,
      this.vanillaBenchNeonBloomMat,
      benchCount
    );

    this.benchFrameInst.frustumCulled = this.smartFrustumCulling;
    this.benchCushionInst.frustumCulled = this.smartFrustumCulling;
    this.benchNeonInst.frustumCulled = this.smartFrustumCulling;
    this.benchNeonBloomInst.frustumCulled = this.smartFrustumCulling;
    this.benchNeonInst.renderOrder = 4;
    this.benchNeonBloomInst.renderOrder = 4;

    for (let i = 0; i < benchCount; i++) {
      const bp = benchPlacements[i];
      const bx = Math.sin(bp.angle) * bp.radius;
      const bz = -Math.cos(bp.angle) * bp.radius;
      const rotY = Math.atan2(-bx, -bz);

      lampDummy.position.set(bx, 0.04, bz);
      lampDummy.rotation.set(0, rotY, 0);
      lampDummy.scale.set(bp.scale, bp.scale, bp.scale);
      lampDummy.updateMatrix();
      this.benchFrameInst.setMatrixAt(i, lampDummy.matrix);
      this.benchCushionInst.setMatrixAt(i, lampDummy.matrix);
      this.benchNeonInst.setMatrixAt(i, lampDummy.matrix);
      this.benchNeonBloomInst.setMatrixAt(i, lampDummy.matrix);

      for (let pi = 0; pi < benchGeos.orbPaths.length; pi++) {
        const orbsHere = pi === benchGeos.orbPaths.length - 1 ? 3 : 2;
        addPathOrbs(benchGeos.orbPaths[pi], lampDummy.matrix, orbsHere, bx, bz, 0.0);
      }
    }
    this.benchFrameInst.instanceMatrix.needsUpdate = true;
    this.benchCushionInst.instanceMatrix.needsUpdate = true;
    this.benchNeonInst.instanceMatrix.needsUpdate = true;
    this.benchNeonBloomInst.instanceMatrix.needsUpdate = true;
    this.benchFrameInst.computeBoundingSphere();
    this.benchCushionInst.computeBoundingSphere();
    this.benchNeonInst.computeBoundingSphere();
    this.benchNeonBloomInst.computeBoundingSphere();

    this.vanillaPropsGroup.add(this.benchFrameInst);
    this.vanillaPropsGroup.add(this.benchCushionInst);
    this.vanillaPropsGroup.add(this.benchNeonInst);
    this.vanillaPropsGroup.add(this.benchNeonBloomInst);

    // Chasing Fiery Neon Comet Orbs circling Lamp Outlines & Bench Outlines
    this.propOrbCount = this.propOrbTracks.length;
    this.activePropOrbCount = this.propOrbCount;
    const propOrbPosArr = new Float32Array(this.propOrbCount * 3);
    this.outlinePropOrbsGeo = new THREE.BufferGeometry();
    this.outlinePropOrbsGeo.setAttribute('position', new THREE.BufferAttribute(propOrbPosArr, 3));
    this.outlinePropOrbsGeo.setAttribute('aOrbSeed', new THREE.Float32BufferAttribute(propOrbSeeds, 3));
    this.outlinePropOrbsGeo.setAttribute('aLampMeta', new THREE.Float32BufferAttribute(propOrbLampMeta, 3));

    this.outlinePropOrbsMat = new THREE.ShaderMaterial({
      uniforms: {
        uGrooveTime: this.outlineGrooveUniforms.uGrooveTime,
        uPixelRatio: { value: this.renderer.getPixelRatio() },
        uOrbSize: { value: DEFAULT_STAGE_PROPERTIES.outlineGrooveSize },
        uMaxOrbPx: { value: this.isMobileDevice ? 34.0 : 52.0 },
        uOrbMap: { value: this.vanillaFireOrbTex },
        uThemeColor: this.outlineGrooveUniforms.uThemeColor,
        uFireColor: this.outlineGrooveUniforms.uFireColor,
        uBloomBoost: this.outlineGrooveUniforms.uBloomBoost,
        uFireMix: this.outlineGrooveUniforms.uFireMix,
        uLampTime: this.lampSwayUniforms.uLampTime,
        uLampSway: this.lampSwayUniforms.uLampSway,
      },
      vertexShader: `
        uniform float uGrooveTime;
        uniform float uPixelRatio;
        uniform float uOrbSize;
        uniform float uMaxOrbPx;
        uniform float uLampTime;
        uniform vec2 uLampSway;
        attribute vec3 aOrbSeed;
        attribute vec3 aLampMeta;
        varying float vAlpha;
        varying float vRot;
        void main() {
          vec3 p = position;
          if (aLampMeta.z > 0.5) {
            float lampH = clamp(p.y / 2.40, 0.0, 1.25);
            float lampBend = lampH * lampH;
            float lampPhase = aLampMeta.x * 0.72 + aLampMeta.y * 1.14;
            p.x += (sin(uLampTime * 1.35 + lampPhase) * 0.024 + uLampSway.x * 0.24) * lampBend;
            p.z += (cos(uLampTime * 1.10 + lampPhase * 0.85) * 0.020 + uLampSway.y * 0.24) * lampBend;
          }
          float groovePulse = 0.78 + 0.30 * sin(uGrooveTime * 4.8 + aOrbSeed.x * 4.0);
          vAlpha = 0.86 + 0.14 * sin(uGrooveTime * 5.6 + aOrbSeed.x * 6.0);
          vRot = uGrooveTime * (2.2 * aOrbSeed.y) + aOrbSeed.x;
          vec4 mvPos = modelViewMatrix * vec4(p, 1.0);
          gl_Position = projectionMatrix * mvPos;
          float distScale = 290.0 / max(0.75, -mvPos.z);
          gl_PointSize = clamp(aOrbSeed.z * 0.16 * groovePulse * uOrbSize * uPixelRatio * distScale, 6.0 * uOrbSize, uMaxOrbPx * uOrbSize);
        }
      `,
      fragmentShader: `
        precision mediump float;
        uniform sampler2D uOrbMap;
        uniform vec3 uThemeColor;
        uniform vec3 uFireColor;
        uniform float uBloomBoost;
        uniform float uFireMix;
        varying float vAlpha;
        varying float vRot;
        void main() {
          vec2 uv = gl_PointCoord - 0.5;
          float c = cos(vRot);
          float s = sin(vRot);
          vec2 ruv = vec2(uv.x * c - uv.y * s, uv.x * s + uv.y * c) + 0.5;
          float inBox = step(0.0, ruv.x) * step(ruv.x, 1.0) * step(0.0, ruv.y) * step(ruv.y, 1.0);
          vec4 tex = texture2D(uOrbMap, clamp(ruv, 0.0, 1.0)) * inBox;
          float strength = max(tex.a, max(tex.r, max(tex.g, tex.b)));
          float lum = max(tex.r, max(tex.g, tex.b));
          float lumC = clamp(lum, 0.0, 1.0);
          vec3 flameTint = mix(uThemeColor, mix(uFireColor, tex.rgb, 0.72), uFireMix);
          vec3 col = mix(flameTint * max(lum, strength), vec3(1.0, 0.96, 0.92), (lumC * lumC) * 0.76);
          float boost = 1.32 * uBloomBoost;
          gl_FragColor = vec4(col * boost * vAlpha, clamp(strength * vAlpha, 0.0, 1.0));
        }
      `,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.outlinePropOrbsPoints = new THREE.Points(this.outlinePropOrbsGeo, this.outlinePropOrbsMat);
    this.outlinePropOrbsPoints.frustumCulled = false;
    this.outlinePropOrbsPoints.renderOrder = 6;
    this.vanillaPropsGroup.add(this.outlinePropOrbsPoints);
    this.updateOutlineGroovePositions(0);

    // Helio-G96 Optimized Night Neon Floor Fog (concentrated gently inside & near spotlight pools)
    this.vanillaFloorFogGeo = new THREE.RingGeometry(1.90, 6.75, 48, 1);
    this.vanillaFloorFogGeo.rotateX(-Math.PI / 2);
    this.vanillaFloorFogMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uFogColorA: { value: new THREE.Color(0xff0055) },
        uFogColorB: { value: new THREE.Color(0xff429e) },
        uIntensity: { value: 0.62 },
        uSpotCenterXZ: this.floorSpotUniforms.uSpotCenterXZ,
        uLampFloorLut: { value: this.lampFloorLutTex },
        uFogNoiseTex: { value: this.fogNoiseTex },
      },
      vertexShader: `
        varying vec2 vRingPos;
        varying vec2 vWorldXZ;
        void main() {
          vRingPos = position.xz / 7.20;
          vWorldXZ = (modelMatrix * vec4(position, 1.0)).xz;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        precision mediump float;
        uniform float uTime;
        uniform vec3 uFogColorA;
        uniform vec3 uFogColorB;
        uniform float uIntensity;
        uniform vec2 uSpotCenterXZ;
        uniform sampler2D uLampFloorLut;
        uniform sampler2D uFogNoiseTex;
        varying vec2 vRingPos;
        varying vec2 vWorldXZ;

        void main() {
          float radSq = dot(vRingPos, vRingPos);
          float n1 = texture2D(uFogNoiseTex, (vRingPos * 3.1 + vec2(uTime * 0.045, uTime * 0.028)) * 0.0625).r;
          float wave = 0.5 + 0.5 * sin(vRingPos.x * 5.2 - vRingPos.y * 4.4 + uTime * 0.45 + n1 * 3.0);
          float mist = smoothstep(0.22, 0.88, n1 * 0.68 + wave * 0.32);
          float innerMask = smoothstep(0.0256, 0.1764, radSq);
          float outerMask = 1.0 - smoothstep(0.49, 1.0, radSq);
          vec2 dSpotV = vWorldXZ - uSpotCenterXZ;
          float fogLampSpot = texture2D(uLampFloorLut, vWorldXZ * 0.05102041 + 0.5).b;
          float litSpot = max(1.0 - smoothstep(1.44, 3.8025, dot(dSpotV, dSpotV)), fogLampSpot);
          float spotMask = 0.14 + 0.86 * litSpot;
          float alpha = mist * innerMask * outerMask * spotMask * uIntensity;
          vec3 col = mix(uFogColorA, uFogColorB, clamp(wave * 0.55 + n1 * 0.45, 0.0, 1.0));
          gl_FragColor = vec4(col * alpha, alpha);
        }
      `,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.FrontSide,
    });
    this.vanillaFloorFogMesh = new THREE.Mesh(this.vanillaFloorFogGeo, this.vanillaFloorFogMat);
    this.vanillaFloorFogMesh.position.y = 0.056;
    this.vanillaFloorFogMesh.renderOrder = 1;
    this.vanillaFloorFogMesh.visible = this.stageFloorFog;
    this.vanillaFloorFogMesh.frustumCulled = this.smartFrustumCulling;
    this.vanillaStageGroup.add(this.vanillaFloorFogMesh);

    this.scene.add(this.vanillaStageGroup);
    if (this.isActive) {
      this.setBackdrop('vanilla_normal');
    } else {
      this.vanillaStageGroup.visible = false;
    }
  }

  setSmartFrustumCulling(enabled: boolean) {
    this.smartFrustumCulling = enabled;
    this.lampPostInst.frustumCulled = enabled;
    this.lampOutlineInst.frustumCulled = enabled;
    this.lampOutlineBloomInst.frustumCulled = enabled;
    this.lampBulbInst.frustumCulled = enabled;
    this.lampBeamInst.frustumCulled = enabled;
    this.benchFrameInst.frustumCulled = enabled;
    this.benchCushionInst.frustumCulled = enabled;
    this.benchNeonInst.frustumCulled = enabled;
    this.benchNeonBloomInst.frustumCulled = enabled;
    this.vanillaFloorFogMesh.frustumCulled = enabled;
  }

  setOverdrawReduction(enabled: boolean) {
    if (this.overdrawReduction === enabled) return;
    this.overdrawReduction = enabled;
    this.applyStageVisualProperties();
  }

  setMirrorFxHidden(hidden: boolean) {
    if (hidden) {
      this.savedMirrorFxVis.hearts = this.vanillaHeartPoints.visible;
      this.savedMirrorFxVis.sparkles = this.vanillaSparklePoints.visible;
      this.savedMirrorFxVis.fog = this.vanillaFloorFogMesh.visible;
      this.savedMirrorFxVis.ringFire = this.vanillaRingFireGroup.visible;
      this.savedMirrorFxVis.ringOrbs = this.outlineRingOrbsPoints.visible;
      this.savedMirrorFxVis.propOrbs = this.outlinePropOrbsPoints.visible;
      this.vanillaHeartPoints.visible = false;
      this.vanillaSparklePoints.visible = false;
      this.vanillaFloorFogMesh.visible = false;
      this.vanillaRingFireGroup.visible = false;
      this.outlineRingOrbsPoints.visible = false;
      this.outlinePropOrbsPoints.visible = false;
    } else {
      this.vanillaHeartPoints.visible = this.savedMirrorFxVis.hearts;
      this.vanillaSparklePoints.visible = this.savedMirrorFxVis.sparkles;
      this.vanillaFloorFogMesh.visible = this.savedMirrorFxVis.fog;
      this.vanillaRingFireGroup.visible = this.savedMirrorFxVis.ringFire;
      this.outlineRingOrbsPoints.visible = this.savedMirrorFxVis.ringOrbs;
      this.outlinePropOrbsPoints.visible = this.savedMirrorFxVis.propOrbs;
    }
  }

  getStudioEnvMap(): THREE.Texture | null {
    return this.studioEnvRT?.texture ?? null;
  }

  private getFloorPBR(finish: KawaiiFloorFinish): ProceduralPBRSet {
    const key: RealisticFloorFinishId = finish;
    let set = this.floorPBRCache.get(key);
    if (!set) {
      set = getSharedRealisticFloorPBR(key, 1024, 3.0, this.maxAniso);
      this.floorPBRCache.set(key, set);
    }
    return set;
  }

  getStageGroup(): THREE.Group {
    return this.vanillaStageGroup;
  }

  setActive(active: boolean) {
    this.isActive = active;
    if (!active && !this.customOverlayOnly) {
      this.vanillaStageGroup.visible = false;
      return;
    }
    if (active) {
      this.customOverlayOnly = false;
      this.vanillaFloorAndPropsGroup.visible = true;
      this.vanillaFloorFogMesh.position.y = 0.056;
    }
    this.setBackdrop(this.currentBackdrop);
  }

  setCustomStageOverlayMode(
    enabled: boolean,
    showSky: boolean,
    showParticles: boolean,
    showFloorFog: boolean,
    floorY = 0
  ) {
    this.customOverlayOnly = enabled;
    this.overlayShowSky = enabled && showSky;
    this.overlayShowParticles = enabled && showParticles;
    this.overlayShowFloorFog = enabled && showFloorFog;
    this.overlayFloorY = floorY;

    if (!enabled) {
      this.vanillaFloorAndPropsGroup.visible = this.isActive;
      this.vanillaFloorFogMesh.position.y = 0.056;
      if (!this.isActive) {
        this.vanillaStageGroup.visible = false;
      } else {
        this.setBackdrop(this.currentBackdrop);
      }
      return;
    }

    const anyOverlay = this.overlayShowSky || this.overlayShowParticles || this.overlayShowFloorFog;
    this.vanillaStageGroup.visible = anyOverlay;
    this.vanillaFloorAndPropsGroup.visible = false;
    this.vanillaFloorFogMesh.position.y = this.overlayFloorY + 0.056;
    if (anyOverlay) {
      this.applyOverlayPaletteFromBackdrop();
    }
  }

  private applyOverlayPaletteFromBackdrop() {
    const p = this.stageBasePalette;
    this.vanillaHeartMat.uniforms.uMap.value = this.vanillaCelestialTex;
    this.vanillaHeartMat.uniforms.uMotionMode.value = 0.0;
    Object.assign(p, {
      fogAHex: 0x6a4dff, fogBHex: 0x33c4ff, heartGlowBoost: 2.0,
      tintAHex: 0x8b6eff, tintBHex: 0x57c7ff, tintCHex: 0xf270ff,
      sparkleAHex: 0xf5f2ff, sparkleBHex: 0x8b6eff, sparkleCHex: 0x4fd4ff,
      skyMode: 4, skyTopHex: 0x04030d, skyHorizonHex: 0x1b1140, skyAccentHex: 0x8b6eff,
    });
    this.applyStageVisualProperties();
  }

  setHelioPerfMode(enabled: boolean) {
    this.helioPerfMode = enabled;
    if (this.isActive) {
      this.applyStageVisualProperties();
    }
  }

  setModelLoadTier(visibleModelCount: number) {
    const next = Math.max(1, Math.min(3, Math.round(visibleModelCount)));
    if (this.modelLoadTier === next) return;
    this.modelLoadTier = next;
    if (this.isActive) {
      this.applyStageVisualProperties();
    }
  }

  setSceneFogEnabled(enabled: boolean) {
    this.sceneFogEnabled = enabled;
    if (this.isActive) {
      this.setBackdrop(this.currentBackdrop);
    }
  }

  normalizeBackdrop(b?: StageBackdrop | string | null): StageBackdrop {
    if (b === 'nothing_at_all' || b === 'transparent_dark') return 'nothing_at_all';
    // All legacy 360° sky themes now unify cleanly onto Nebula Rift 360°
    return 'midnight_galaxy';
  }

  setBackdrop(backdrop: StageBackdrop, neonColor?: string) {
    if (neonColor) {
      this.stageNeonColor = neonColor;
    }
    const normalized = this.normalizeBackdrop(backdrop);
    this.currentBackdrop = normalized;

    if (!this.isActive) {
      if (this.customOverlayOnly && (this.overlayShowSky || this.overlayShowParticles || this.overlayShowFloorFog)) {
        this.applyOverlayPaletteFromBackdrop();
      } else {
        this.vanillaStageGroup.visible = false;
      }
      return;
    }

    if (normalized === 'nothing_at_all') {
      // "Nothing at all" - Clean isolated space with balanced studio light
      this.vanillaStageGroup.visible = false;
      this.scene.background = new THREE.Color(0x0b0d12);
      this.scene.fog = null;
      this.keyLight.color.setHex(0xffffff);
      this.keyLight.intensity = 1.32;
      this.rimLight.color.setHex(0x93c5fd);
      this.rimLight.intensity = 0.0;
      this.hemiLight.color.setHex(0xffffff);
      this.hemiLight.groundColor.setHex(0x3a4256);
      this.hemiLight.intensity = 0.68;
      return;
    }

    this.vanillaStageGroup.visible = true;

    const p = this.stageBasePalette;
    // Unified Nebula Rift 360° signature palette
    this.scene.background = new THREE.Color(0x04030d);
    this.scene.fog = new THREE.FogExp2(0x060417, 0.015);
    this.vanillaFloorMat.color.setHex(0xdad6f5);
    this.vanillaBorderMat.color.setHex(0x1f1b42);
    this.vanillaLampPostMat.color.setHex(0x161433);
    this.vanillaBenchFrameMat.color.setHex(0x15132e);
    this.vanillaBenchCushionMat.color.setHex(0xc4baff);
    this.vanillaHeartMat.uniforms.uMap.value = this.vanillaCelestialTex;
    this.vanillaHeartMat.uniforms.uMotionMode.value = 0.0;
    Object.assign(p, {
      ringHex: 0x8b6eff, haloHex: 0x3ec8ff, lampOutlineHex: 0x8b6eff, lampBulbHex: 0xe8e2ff,
      beamHex: 0x7a6bff, spotGlowHex: 0x8b6eff, benchNeonHex: 0x3ec8ff,
      fogAHex: 0x6a4dff, fogBHex: 0x2ec4ff, heartGlowBoost: 1.95,
      tintAHex: 0x8b6eff, tintBHex: 0x45caff, tintCHex: 0xf270ff,
      sparkleAHex: 0xf5f2ff, sparkleBHex: 0x8b6eff, sparkleCHex: 0x4fd4ff,
      skyMode: 4, skyTopHex: 0x04030d, skyHorizonHex: 0x1b1140, skyAccentHex: 0x8b6eff,
    });
    this.keyLight.color.setHex(0xf4f1ff);
    this.keyLight.intensity = 1.32;
    this.rimLight.color.setHex(0x8c7aff);
    this.rimLight.intensity = 0.0;
    this.hemiLight.color.setHex(0xe8e4ff);
    this.hemiLight.groundColor.setHex(0x151333);
    this.hemiLight.intensity = 0.46;

    if (!this.sceneFogEnabled) {
      this.scene.fog = null;
    }
    this.applyStageVisualProperties();
  }

  private applyStageVisualProperties() {
    const overlayActive = this.customOverlayOnly && (this.overlayShowSky || this.overlayShowParticles || this.overlayShowFloorFog);
    if (!overlayActive && (!this.isActive || this.currentBackdrop === 'nothing_at_all')) return;
    const props = this.stageProperties;
    const p = this.stageBasePalette;

    const customCol = new THREE.Color(props.customNeonColor || this.stageNeonColor || '#f472b6');
    const secCol = props.secondaryTintEnabled
      ? new THREE.Color(props.secondaryNeonColor || '#c4b5fd')
      : customCol.clone().lerp(new THREE.Color(0xffffff), 0.56);
    const useCustom = props.customTintEnabled;

    if (useCustom) {
      this.vanillaNeonRingMat.color.copy(customCol);
      this.vanillaHaloMat.color.copy(customCol);
      this.vanillaLampOutlineMat.color.copy(customCol);
      this.vanillaLampBulbMat.color.copy(secCol).lerp(new THREE.Color(0xffffff), 0.65);
      this.vanillaLampBulbMat.emissive.copy(customCol).lerp(new THREE.Color(0xfff5e8), 0.72);
      (this.vanillaLampBeamMat.uniforms.uBeamColor.value as THREE.Color).copy(customCol);
      (this.floorSpotUniforms.uSpotGlowColor.value as THREE.Color).copy(customCol);
      (this.floorSpotUniforms.uSecondaryColor.value as THREE.Color).copy(secCol);
      this.vanillaBenchNeonMat.color.copy(customCol);
      (this.vanillaFloorFogMat.uniforms.uFogColorA.value as THREE.Color).copy(customCol);
      (this.vanillaFloorFogMat.uniforms.uFogColorB.value as THREE.Color).copy(secCol);
      (this.vanillaHeartMat.uniforms.uTintA.value as THREE.Color).copy(customCol);
      (this.vanillaHeartMat.uniforms.uTintB.value as THREE.Color).copy(secCol);
      (this.vanillaHeartMat.uniforms.uTintC.value as THREE.Color).copy(customCol);
      (this.vanillaSparkleMat.uniforms.uTintB.value as THREE.Color).copy(secCol);
      (this.vanillaSparkleMat.uniforms.uTintC.value as THREE.Color).copy(customCol);
      (this.vanillaSkyDomeMat.uniforms.uSkyAccentColor.value as THREE.Color).copy(customCol);
      this.outlineGrooveUniforms.uThemeColor.value.copy(customCol);
      this.outlineGrooveUniforms.uFireColor.value.copy(secCol);
    } else {
      this.vanillaNeonRingMat.color.setHex(p.ringHex);
      this.vanillaHaloMat.color.setHex(p.haloHex);
      this.vanillaLampOutlineMat.color.setHex(p.lampOutlineHex);
      this.vanillaLampBulbMat.color.setHex(p.lampBulbHex);
      this.vanillaLampBulbMat.emissive.setHex(p.lampBulbHex).lerp(new THREE.Color(0xfff3e0), 0.55);
      (this.vanillaLampBeamMat.uniforms.uBeamColor.value as THREE.Color).setHex(p.beamHex);
      (this.floorSpotUniforms.uSpotGlowColor.value as THREE.Color).setHex(p.spotGlowHex);
      (this.floorSpotUniforms.uSecondaryColor.value as THREE.Color).setHex(p.tintCHex);
      this.vanillaBenchNeonMat.color.setHex(p.benchNeonHex);
      (this.vanillaFloorFogMat.uniforms.uFogColorA.value as THREE.Color).setHex(p.fogAHex);
      (this.vanillaFloorFogMat.uniforms.uFogColorB.value as THREE.Color).setHex(p.fogBHex);
      (this.vanillaHeartMat.uniforms.uTintA.value as THREE.Color).setHex(p.tintAHex);
      (this.vanillaHeartMat.uniforms.uTintB.value as THREE.Color).setHex(p.tintBHex);
      (this.vanillaHeartMat.uniforms.uTintC.value as THREE.Color).setHex(p.tintCHex);
      (this.vanillaSparkleMat.uniforms.uTintA.value as THREE.Color).setHex(p.sparkleAHex);
      (this.vanillaSparkleMat.uniforms.uTintB.value as THREE.Color).setHex(p.sparkleBHex);
      (this.vanillaSparkleMat.uniforms.uTintC.value as THREE.Color).setHex(p.sparkleCHex);
      (this.vanillaSkyDomeMat.uniforms.uSkyAccentColor.value as THREE.Color).setHex(p.skyAccentHex);
      this.outlineGrooveUniforms.uThemeColor.value.setHex(p.lampOutlineHex);
      this.outlineGrooveUniforms.uFireColor.value.setHex(p.tintCHex);
    }

    // Optional independent sky top & horizon tint override
    if (props.skyTintEnabled) {
      (this.vanillaSkyDomeMat.uniforms.uSkyTopColor.value as THREE.Color).set(props.skyCustomTopColor || '#0e0918');
      (this.vanillaSkyDomeMat.uniforms.uSkyHorizonColor.value as THREE.Color).set(props.skyCustomHorizonColor || '#3a1b33');
    } else if (useCustom) {
      (this.vanillaSkyDomeMat.uniforms.uSkyTopColor.value as THREE.Color).setHex(p.skyTopHex);
      (this.vanillaSkyDomeMat.uniforms.uSkyHorizonColor.value as THREE.Color)
        .setHex(p.skyHorizonHex)
        .lerp(customCol, 0.25);
    } else {
      (this.vanillaSkyDomeMat.uniforms.uSkyTopColor.value as THREE.Color).setHex(p.skyTopHex);
      (this.vanillaSkyDomeMat.uniforms.uSkyHorizonColor.value as THREE.Color).setHex(p.skyHorizonHex);
    }

    // Realistic PBR Floor Finish switching (marble, pearl, satin, velvet_dark, frosted_grid)
    const finish: KawaiiFloorFinish = props.floorFinish ?? 'pearl';
    if (this.currentFloorFinish !== finish) {
      this.currentFloorFinish = finish;
      const pbr = this.getFloorPBR(finish);
      this.vanillaFloorMat.map = pbr.map;
      this.vanillaFloorMat.roughnessMap = pbr.roughnessMap;
      this.vanillaFloorMat.normalMap = pbr.normalMap;
      this.daisMat.map = pbr.map;
      this.daisMat.roughnessMap = pbr.roughnessMap;
      this.daisMat.normalMap = pbr.normalMap;
      this.vanillaFloorMat.needsUpdate = true;
      this.daisMat.needsUpdate = true;
    }

    // Tune physical roughness/metalness/normalScale per luxury material finish
    if (finish === 'marble') {
      this.vanillaFloorMat.roughness = 0.18;
      this.vanillaFloorMat.metalness = 0.16;
      this.vanillaFloorMat.normalScale.set(0.55, 0.55);
      this.vanillaFloorMat.envMapIntensity = 1.15;
    } else if (finish === 'velvet_dark') {
      this.vanillaFloorMat.roughness = 0.22;
      this.vanillaFloorMat.metalness = 0.24;
      this.vanillaFloorMat.normalScale.set(0.55, 0.55);
      this.vanillaFloorMat.envMapIntensity = 1.08;
    } else if (finish === 'satin') {
      this.vanillaFloorMat.roughness = 0.48;
      this.vanillaFloorMat.metalness = 0.06;
      this.vanillaFloorMat.normalScale.set(0.65, 0.65);
      this.vanillaFloorMat.envMapIntensity = 0.72;
    } else if (finish === 'frosted_grid') {
      this.vanillaFloorMat.roughness = 0.26;
      this.vanillaFloorMat.metalness = 0.18;
      this.vanillaFloorMat.normalScale.set(0.85, 0.85);
      this.vanillaFloorMat.envMapIntensity = 0.96;
    } else {
      // pearl
      this.vanillaFloorMat.roughness = 0.22;
      this.vanillaFloorMat.metalness = 0.14;
      this.vanillaFloorMat.normalScale.set(0.55, 0.55);
      this.vanillaFloorMat.envMapIntensity = 1.05;
    }
    this.daisMat.normalScale.copy(this.vanillaFloorMat.normalScale);

    if (props.floorTintEnabled && props.floorCustomColor) {
      this.vanillaFloorMat.color.set(props.floorCustomColor);
      this.daisMat.color.set(props.floorCustomColor).lerp(new THREE.Color(0xffffff), 0.15);
    } else {
      this.daisMat.color.copy(this.vanillaFloorMat.color).lerp(new THREE.Color(0xffffff), 0.12);
    }

    // Key light warmth only applies when KawaiiStageEngine owns the lights (prevents fighting Shader tab keyLightTint!)
    if (this.ownsLights) {
      const warmth = THREE.MathUtils.clamp(props.keyLightWarmth ?? 0.55, 0, 1);
      this.keyLight.color.setHex(0xe8f2ff).lerp(new THREE.Color(0xffe6c7), warmth);
    }

    this.vanillaSkyDomeMat.uniforms.uSkyMode.value = p.skyMode;
    this.vanillaSkyDomeMat.uniforms.uSkyBrightness.value = THREE.MathUtils.clamp(props.skyBrightness, 0, 2.5);
    this.vanillaSkyDomeMat.uniforms.uShowMoon.value = props.showCelestialMoon !== false ? 1.0 : 0.0;
    this.vanillaSkyDomeMesh.visible = props.skyBrightness > 0.01;

    const glow = THREE.MathUtils.clamp(props.neonGlow, 0, 2.5);
    this.vanillaHeartMat.uniforms.uGlowBoost.value = Math.min(1.55, p.heartGlowBoost * 0.52) * glow;
    this.vanillaHaloMat.opacity = THREE.MathUtils.clamp(0.20 * glow, 0, 0.72);

    // Stage Ring Style & Center Dais
    const ringStyle = props.ringStyle ?? 'double_halo';
    const showOuterRing = ringStyle !== 'none';
    const showInnerRing = ringStyle === 'double_halo' || ringStyle === 'stepped_dais';
    this.loveOuterRing.visible = showOuterRing;
    this.loveInnerRing.visible = showInnerRing;
    this.haloRing.visible = ringStyle === 'double_halo';
    const showDais = props.daisVisible !== false && ringStyle !== 'none';
    this.daisMesh.visible = showDais;
    this.daisTrimMesh.visible = showDais;

    // Trim Style ('silk_minimal' calm luxury default vs 'celestial_aura' vs 'ember_groove' vs 'off')
    const trimStyle = props.trimStyle ?? 'silk_minimal';
    const grooveOn = props.outlineGrooveEnabled !== false && trimStyle !== 'off' && ringStyle !== 'none';
    const effectiveFireMix =
      trimStyle === 'ember_groove'
        ? THREE.MathUtils.clamp(props.outlineGrooveFireMix ?? 0.65, 0.25, 1.0)
        : trimStyle === 'celestial_aura'
          ? 0.22
          : 0.05;
    const effectiveBloomMult =
      trimStyle === 'ember_groove'
        ? 1.15
        : trimStyle === 'celestial_aura'
          ? 0.72
          : 0.42;

    this.vanillaRingFireGroup.visible = grooveOn && trimStyle !== 'silk_minimal';
    const hideWideBloom = this.overdrawReduction || (this.isMobileDevice && this.modelLoadTier >= 3);
    for (let i = 0; i < this.ringFireBloomMeshes.length; i++) {
      this.ringFireBloomMeshes[i].visible = !hideWideBloom && trimStyle === 'ember_groove';
    }
    const lampsOn = props.propsVisible && props.lampsVisible !== false;
    const benchesOn = props.propsVisible && props.benchesVisible !== false;
    this.lampPostInst.visible = lampsOn;
    this.lampOutlineInst.visible = lampsOn && trimStyle !== 'off';
    this.lampBulbInst.visible = lampsOn;
    this.lampBeamInst.visible = lampsOn;
    this.lampOutlineBloomInst.visible = lampsOn && grooveOn && !this.overdrawReduction && trimStyle !== 'silk_minimal';
    this.benchFrameInst.visible = benchesOn;
    this.benchCushionInst.visible = benchesOn;
    this.benchNeonInst.visible = benchesOn && trimStyle !== 'off';
    this.benchNeonBloomInst.visible = benchesOn && grooveOn && !this.overdrawReduction && trimStyle !== 'silk_minimal';
    this.outlineRingOrbsPoints.visible = grooveOn && trimStyle !== 'silk_minimal';
    this.outlinePropOrbsPoints.visible = grooveOn && (lampsOn || benchesOn) && trimStyle === 'ember_groove';

    const grooveBloom = THREE.MathUtils.clamp(props.outlineGrooveBloom ?? 0.65, 0, 2.5) * effectiveBloomMult;
    const mobileOrbTier = this.isMobileDevice ? (this.modelLoadTier >= 3 ? 0.45 : this.modelLoadTier === 2 ? 0.58 : 0.72) : 1.0;
    const helioOrbCap = (this.helioPerfMode ? 0.65 : 1.0) * mobileOrbTier;
    const grooveDensity = THREE.MathUtils.clamp((props.outlineGrooveDensity ?? 0.7) / 1.5, 0, 1) * helioOrbCap;
    const grooveSize = THREE.MathUtils.clamp(props.outlineGrooveSize ?? 0.85, 0.35, 2.4);

    this.outlineGrooveUniforms.uBloomBoost.value = grooveBloom;
    this.outlineGrooveUniforms.uFireMix.value = effectiveFireMix;
    this.outlineRingOrbsMat.uniforms.uOrbSize.value = grooveSize;
    this.outlinePropOrbsMat.uniforms.uOrbSize.value = grooveSize;
    this.outlineRingOrbsGeo.setDrawRange(0, Math.round(this.ringOrbCount * grooveDensity));
    this.activePropOrbCount = Math.round(this.propOrbCount * grooveDensity);
    this.outlinePropOrbsGeo.setDrawRange(0, this.activePropOrbCount);

    this.floorSpotUniforms.uFloorAmbient.value = THREE.MathUtils.clamp(props.floorAmbient, 0.06, 1.0);
    this.floorSpotUniforms.uSpotMult.value = THREE.MathUtils.clamp(props.spotlightIntensity, 0, 2.5);
    this.floorSpotUniforms.uFloorPattern.value =
      props.floorPattern === 'grid'
        ? 1.0
        : props.floorPattern === 'hearts'
          ? 2.0
          : props.floorPattern === 'stars'
            ? 3.0
            : props.floorPattern === 'petals'
              ? 4.0
              : props.floorPattern === 'rays'
                ? 5.0
                : 0.0;

    const scale = THREE.MathUtils.clamp(props.stageScale, 0.75, 1.35);
    this.vanillaFloorAndPropsGroup.scale.set(scale, 1, scale);
    this.vanillaFloorFogMesh.scale.set(scale, 1, scale);
    for (let i = 0; i < this.baseLampPools.length; i++) {
      this.floorSpotUniforms.uLampPools.value[i].set(
        this.baseLampPools[i].x * scale,
        this.baseLampPools[i].y * scale
      );
    }
    this.rebuildLampFloorLut(scale);

    this.vanillaPropsGroup.visible = lampsOn || benchesOn;

    const mobileParticleTier = this.isMobileDevice ? (this.modelLoadTier >= 3 ? 0.44 : this.modelLoadTier === 2 ? 0.56 : 0.70) : 1.0;
    const helioParticleCap = (this.helioPerfMode ? 0.72 : 1.0) * mobileParticleTier;
    const density = THREE.MathUtils.clamp(props.particleDensity, 0, 1) * helioParticleCap;
    this.vanillaHeartGeo.setDrawRange(0, Math.round(this.baseParticleHeartCount * density));
    this.vanillaSparkleGeo.setDrawRange(0, Math.round(this.baseParticleSparkleCount * density));

    const pSize = THREE.MathUtils.clamp(props.particleSize ?? 0.88, 0.25, 3.0);
    this.vanillaHeartMat.uniforms.uSizeMult.value = pSize * 0.72;
    this.vanillaSparkleMat.uniforms.uSizeMult.value = pSize * 0.76;
    this.vanillaHeartMat.uniforms.uMaxPointSize.value = this.overdrawReduction
      ? 36.0
      : this.isMobileDevice
        ? (this.modelLoadTier >= 3 ? 34.0 : this.modelLoadTier === 2 ? 40.0 : 48.0)
        : 76.0;
    this.vanillaSparkleMat.uniforms.uMaxPointSize.value = this.overdrawReduction
      ? 18.0
      : this.isMobileDevice
        ? (this.modelLoadTier >= 3 ? 18.0 : this.modelLoadTier === 2 ? 22.0 : 26.0)
        : 40.0;

    const fogVal = THREE.MathUtils.clamp(props.fogDensity ?? 0.45, 0, 1.8);
    this.vanillaFloorFogMat.uniforms.uIntensity.value = fogVal * 0.52;

    if (this.customOverlayOnly && !this.isActive) {
      this.vanillaFloorAndPropsGroup.visible = false;
      this.vanillaSkyDomeMesh.visible = this.overlayShowSky && props.skyBrightness > 0.01;
      this.vanillaHeartPoints.visible = this.overlayShowParticles;
      this.vanillaSparklePoints.visible = this.overlayShowParticles;
      this.vanillaFloorFogMesh.visible = this.overlayShowFloorFog && this.stageFloorFog && fogVal > 0.01;
      this.vanillaFloorFogMesh.position.y = this.overlayFloorY + 0.056;
    } else {
      this.vanillaFloorAndPropsGroup.visible = true;
      this.vanillaHeartPoints.visible = true;
      this.vanillaSparklePoints.visible = true;
      this.vanillaFloorFogMesh.position.y = 0.056;
      this.vanillaFloorFogMesh.visible = this.stageFloorFog && fogVal > 0.01;
    }

    this.vanillaStageGroup.updateMatrixWorld(true);
  }

  setStageProperties(props: StageProperties) {
    this.stageProperties = { ...DEFAULT_STAGE_PROPERTIES, ...props };
    if (props.customNeonColor) {
      this.stageNeonColor = props.customNeonColor;
    }
    this.applyStageVisualProperties();
  }

  setStageFloorFog(enabled: boolean) {
    this.stageFloorFog = enabled;
    this.vanillaFloorFogMesh.visible = enabled && this.stageProperties.fogDensity > 0.01;
  }

  setStageNeonColor(colorHex: string) {
    this.stageNeonColor = colorHex;
    this.stageProperties = {
      ...this.stageProperties,
      customNeonColor: colorHex,
    };
    this.applyStageVisualProperties();
  }

  update(dt: number, options: StageUpdateOptions = {}) {
    if (this.disposed || !this.vanillaStageGroup.visible) return;
    const focusX = options.focusX ?? 0;
    const focusZ = options.focusZ ?? 0;
    const pxRatio = this.renderer.getPixelRatio();
    this.floorSpotUniforms.uSpotCenterXZ.value.set(focusX, focusZ);
    (this.vanillaHeartMat.uniforms.uFocusXZ.value as THREE.Vector2).set(focusX, focusZ);
    (this.vanillaSparkleMat.uniforms.uFocusXZ.value as THREE.Vector2).set(focusX, focusZ);
    if (Math.abs(pxRatio - this.lastAppliedPixelRatio) > 0.002) {
      this.lastAppliedPixelRatio = pxRatio;
      this.vanillaHeartMat.uniforms.uPixelRatio.value = pxRatio;
      this.vanillaSparkleMat.uniforms.uPixelRatio.value = pxRatio;
      this.outlineRingOrbsMat.uniforms.uPixelRatio.value = pxRatio;
      this.outlinePropOrbsMat.uniforms.uPixelRatio.value = pxRatio;
    }

    if (options.isPlaying === false) return;

    const rawDt = Math.min(0.05, Math.max(0.0001, dt));
    this.elapsedSec += rawDt;
    const nowSec = this.elapsedSec;
    const bounceImpulseX = options.impulseX ?? 0;
    const bounceImpulseZ = options.impulseZ ?? 0;

    const lampK = 92;
    const lampC = 5.4;
    const axLamp = lampK * -this.lampSway.x - lampC * this.lampSway.vx + bounceImpulseX;
    const azLamp = lampK * -this.lampSway.z - lampC * this.lampSway.vz + bounceImpulseZ;
    this.lampSway.vx += axLamp * rawDt;
    this.lampSway.vz += azLamp * rawDt;
    this.lampSway.x = THREE.MathUtils.clamp(this.lampSway.x + this.lampSway.vx * rawDt, -0.35, 0.35);
    this.lampSway.z = THREE.MathUtils.clamp(this.lampSway.z + this.lampSway.vz * rawDt, -0.35, 0.35);

    const glowMult = THREE.MathUtils.clamp(this.stageProperties.neonGlow, 0, 2.5);
    const spotMult = THREE.MathUtils.clamp(this.stageProperties.spotlightIntensity, 0, 2.5);
    this.particlePhaseTime += rawDt * Math.max(0, this.stageProperties.particleSpeed);
    this.fogPhaseTime += rawDt * Math.max(0, this.stageProperties.fogSpeed ?? 1.0);
    this.groovePhaseTime += rawDt * Math.max(0, this.stageProperties.outlineGrooveSpeed ?? 1.0);
    this.skyRotAngle += rawDt * Math.max(0, this.stageProperties.skyRotationSpeed) * 0.14;

    this.lampSwayUniforms.uLampTime.value = nowSec;
    this.lampSwayUniforms.uLampSway.value.set(this.lampSway.x, this.lampSway.z);
    this.vanillaLampBeamMat.uniforms.uTime.value = nowSec;
    this.floorSpotUniforms.uStageTime.value = nowSec;

    if (this.stageProperties.outlineGrooveEnabled !== false) {
      this.outlineGrooveUniforms.uGrooveTime.value = this.groovePhaseTime;
      this.outlineFrameParity = (this.outlineFrameParity + 1) % 3;
      if (!this.isMobileDevice || (!this.helioPerfMode && this.outlineFrameParity === 0)) {
        this.updateOutlineGroovePositions(this.groovePhaseTime);
      }
    }

    if (this.vanillaSkyDomeMesh.visible) {
      this.vanillaSkyDomeMat.uniforms.uTime.value = nowSec;
      this.vanillaSkyDomeMat.uniforms.uRotAngle.value = this.skyRotAngle;
    }

    this.vanillaHeartMat.uniforms.uTime.value = this.particlePhaseTime;
    this.vanillaSparkleMat.uniforms.uTime.value = this.particlePhaseTime;
    this.vanillaNeonRingMat.opacity = Math.min(1, (0.68 + 0.14 * Math.sin(nowSec * 2.2)) * glowMult);
    this.vanillaLampOutlineMat.opacity = Math.min(1, (0.90 + 0.10 * Math.sin(nowSec * 2.2 + 0.8)) * glowMult);
    this.vanillaLampBeamMat.uniforms.uIntensity.value = (0.42 + 0.05 * Math.sin(nowSec * 2.0 + 0.4)) * spotMult;
    this.vanillaBenchNeonMat.opacity = Math.min(1, (0.86 + 0.12 * Math.sin(nowSec * 2.2 + 1.6)) * glowMult);
    if (this.vanillaFloorFogMesh.visible) {
      this.vanillaFloorFogMat.uniforms.uTime.value = this.fogPhaseTime;
    }
  }

  private updateOutlineGroovePositions(t: number) {
    const activeCount = Math.min(this.propOrbCount, this.activePropOrbCount);
    if (activeCount <= 0) return;

    const propPosAttr = this.outlinePropOrbsGeo.getAttribute('position') as THREE.BufferAttribute;
    const propArr = propPosAttr.array as Float32Array;
    for (let i = 0; i < activeCount; i++) {
      const tr = this.propOrbTracks[i];
      const ptCount = tr.ptCount;
      if (ptCount < 2) continue;

      const rawU = tr.phase0 + t * tr.speedMul * 0.28;
      let u = 0;
      if (tr.closed) {
        u = rawU - Math.floor(rawU);
      } else {
        const m2 = rawU % 2;
        const posM = m2 < 0 ? m2 + 2 : m2;
        u = posM <= 1 ? posM : 2 - posM;
      }

      const maxSeg = tr.closed ? ptCount : ptCount - 1;
      const fIdx = u * maxSeg;
      const i0 = Math.floor(fIdx) % ptCount;
      const i1 = tr.closed ? (i0 + 1) % ptCount : Math.min(ptCount - 1, i0 + 1);
      const frac = fIdx - Math.floor(fIdx);

      const p = tr.pts;
      const b0 = i0 * 3;
      const b1 = i1 * 3;
      const hover = Math.sin(t * 4.5 + tr.bobPhase) * 0.014;
      propArr[i * 3] = p[b0] + (p[b1] - p[b0]) * frac;
      propArr[i * 3 + 1] = p[b0 + 1] + (p[b1 + 1] - p[b0 + 1]) * frac + hover;
      propArr[i * 3 + 2] = p[b0 + 2] + (p[b1 + 2] - p[b0 + 2]) * frac;
    }
    propPosAttr.needsUpdate = true;
  }

  private createSeamlessFlameRibbonTexture(
    url: string,
    width: number,
    height: number,
    maxAnisotropy: number
  ): THREE.CanvasTexture {
    const seed = document.createElement('canvas');
    seed.width = 256;
    seed.height = 128;
    const sctx = seed.getContext('2d');
    if (sctx) {
      sctx.clearRect(0, 0, 256, 128);
      const grad = sctx.createLinearGradient(0, 0, 0, 128);
      grad.addColorStop(0.0, 'rgba(255, 40, 120, 0.0)');
      grad.addColorStop(0.28, 'rgba(255, 85, 30, 0.65)');
      grad.addColorStop(0.50, 'rgba(255, 245, 235, 1.0)');
      grad.addColorStop(0.72, 'rgba(255, 40, 140, 0.65)');
      grad.addColorStop(1.0, 'rgba(255, 40, 120, 0.0)');
      sctx.fillStyle = grad;
      sctx.fillRect(0, 0, 256, 128);
    }

    const tex = new THREE.CanvasTexture(seed);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.generateMipmaps = true;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.anisotropy = maxAnisotropy;
    tex.needsUpdate = true;

    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      if (this.disposed) return;
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const sw = img.naturalWidth || img.width;
      const sh = img.naturalHeight || img.height;
      ctx.drawImage(img, 0, 0, sw, sh, 0, 0, width, height);

      const imgData = ctx.getImageData(0, 0, width, height);
      const d = imgData.data;
      for (let y = 0; y < height; y++) {
        const ny = (y / (height - 1)) * 2 - 1;
        const ay = Math.abs(ny);
        let vertFade = 1;
        if (ay > 0.72) {
          const t = Math.max(0, Math.min(1, (1.0 - ay) / 0.28));
          vertFade = t * t * (3 - 2 * t);
        }
        for (let x = 0; x < width; x++) {
          const idx = (y * width + x) * 4;
          const r = d[idx];
          const g = d[idx + 1];
          const b = d[idx + 2];
          const peak = Math.max(r, g, b);
          let k = Math.max(0, Math.min(1, (peak - 12) / 36));
          k = Math.pow(k * k * (3 - 2 * k), 0.72);
          const alpha = k * vertFade;
          const boost = alpha > 0.015 ? 1.15 * vertFade : 0;
          d[idx] = Math.min(255, Math.round(r * boost));
          d[idx + 1] = Math.min(255, Math.round(g * boost));
          d[idx + 2] = Math.min(255, Math.round(b * boost));
          d[idx + 3] = Math.min(255, Math.round(alpha * 255));
        }
      }
      ctx.putImageData(imgData, 0, 0);
      tex.image = canvas;
      tex.needsUpdate = true;
    };
    img.src = url;
    return tex;
  }

  private createKeyedNeonTexture(
    url: string,
    targetSize: number,
    blackThreshold: number,
    maxAnisotropy: number,
    cropInset = 0.04,
    seedKind: 'heart' | 'ring' | 'sparkle' = 'ring'
  ): THREE.CanvasTexture {
    // Immediate procedural neon seed so particles render visibly on frame 0 while JPG decodes
    const seed = document.createElement('canvas');
    seed.width = 128;
    seed.height = 128;
    const sctx = seed.getContext('2d');
    if (sctx) {
      sctx.clearRect(0, 0, 128, 128);
      if (seedKind === 'heart') {
        sctx.save();
        sctx.translate(64, 68);
        sctx.beginPath();
        sctx.moveTo(0, 32);
        sctx.bezierCurveTo(-48, 4, -50, -34, -22, -40);
        sctx.bezierCurveTo(-6, -43, 0, -24, 0, -20);
        sctx.bezierCurveTo(0, -24, 6, -43, 22, -40);
        sctx.bezierCurveTo(50, -34, 48, 4, 0, 32);
        sctx.closePath();
        sctx.strokeStyle = 'rgba(255, 24, 102, 0.55)';
        sctx.lineWidth = 14;
        sctx.lineJoin = 'round';
        sctx.stroke();
        sctx.strokeStyle = 'rgba(255, 196, 224, 0.95)';
        sctx.lineWidth = 5;
        sctx.stroke();
        sctx.restore();
      } else if (seedKind === 'sparkle') {
        sctx.fillStyle = '#ffffff';
        sctx.beginPath();
        sctx.moveTo(64, 14);
        sctx.quadraticCurveTo(64, 64, 114, 64);
        sctx.quadraticCurveTo(64, 64, 64, 114);
        sctx.quadraticCurveTo(64, 64, 14, 64);
        sctx.quadraticCurveTo(64, 64, 64, 14);
        sctx.fill();
      } else {
        sctx.strokeStyle = 'rgba(255, 150, 215, 0.85)';
        sctx.lineWidth = 8;
        sctx.beginPath();
        sctx.arc(64, 64, 38, 0, Math.PI * 2);
        sctx.stroke();
      }
    }

    const tex = new THREE.CanvasTexture(seed);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.generateMipmaps = true;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.anisotropy = maxAnisotropy;
    tex.needsUpdate = true;

    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      if (this.disposed) return;
      const canvas = document.createElement('canvas');
      canvas.width = targetSize;
      canvas.height = targetSize;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const sw = img.naturalWidth || img.width;
      const sh = img.naturalHeight || img.height;
      const padX = sw * cropInset;
      const padY = sh * cropInset;
      ctx.drawImage(
        img,
        padX,
        padY,
        Math.max(1, sw - padX * 2),
        Math.max(1, sh - padY * 2),
        0,
        0,
        targetSize,
        targetSize
      );

      const imgData = ctx.getImageData(0, 0, targetSize, targetSize);
      const d = imgData.data;
      const half = targetSize * 0.5;
      for (let y = 0; y < targetSize; y++) {
        const ny = (y - half) / half;
        for (let x = 0; x < targetSize; x++) {
          const nx = (x - half) / half;
          const idx = (y * targetSize + x) * 4;
          const r = d[idx];
          const g = d[idx + 1];
          const b = d[idx + 2];
          const peak = Math.max(r, g, b);
          let k = Math.max(0, Math.min(1, (peak - blackThreshold) / 34));
          k = Math.pow(k * k * (3 - 2 * k), 0.74);
          // Smooth square-border fade so no quad edges ever show
          const edgeDist = Math.max(Math.abs(nx), Math.abs(ny));
          let edgeFade = 1;
          if (edgeDist > 0.86) {
            const t = Math.max(0, Math.min(1, (1.0 - edgeDist) / 0.14));
            edgeFade = t * t * (3 - 2 * t);
          }
          const alpha = k * edgeFade;
          const rgbBoost = alpha > 0.02 ? 1.12 * edgeFade : 0;
          d[idx] = Math.min(255, Math.round(r * rgbBoost));
          d[idx + 1] = Math.min(255, Math.round(g * rgbBoost));
          d[idx + 2] = Math.min(255, Math.round(b * rgbBoost));
          d[idx + 3] = Math.min(255, Math.round(alpha * 255));
        }
      }
      ctx.putImageData(imgData, 0, 0);
      tex.image = canvas;
      tex.needsUpdate = true;
    };
    img.src = url;
    return tex;
  }

  private createRadialNeonHaloTexture(): THREE.CanvasTexture {
    const size = 256;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      const half = size * 0.5;
      const grad = ctx.createRadialGradient(half, half, 0, half, half, half);
      grad.addColorStop(0.0, 'rgba(255, 255, 255, 0.16)');
      grad.addColorStop(0.32, 'rgba(255, 255, 255, 0.34)');
      grad.addColorStop(0.42, 'rgba(255, 255, 255, 0.08)');
      grad.addColorStop(0.80, 'rgba(255, 255, 255, 0.05)');
      grad.addColorStop(0.89, 'rgba(255, 255, 255, 0.64)');
      grad.addColorStop(0.95, 'rgba(255, 255, 255, 0.22)');
      grad.addColorStop(1.0, 'rgba(255, 255, 255, 0.0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, size, size);
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
  }

  private createFogNoiseTexture(): THREE.DataTexture {
    const fogHash = (px: number, py: number): number => {
      const fx = px * 0.1031 - Math.floor(px * 0.1031);
      const fy = py * 0.1031 - Math.floor(py * 0.1031);
      const d = fx * (fy + 33.33) + fy * (fx + 33.33) + fx * (fx + 33.33);
      const v = (fx + d + (fy + d)) * (fx + d);
      return v - Math.floor(v);
    };

    const size = 128;
    const period = 16;
    const data = new Uint8Array(size * size * 4);
    for (let py = 0; py < size; py++) {
      const v = ((py + 0.5) / size) * period;
      const j0 = Math.floor(v) % period;
      const j1 = (j0 + 1) % period;
      const fy = v - Math.floor(v);
      const uy = fy * fy * (3 - 2 * fy);
      for (let px = 0; px < size; px++) {
        const u = ((px + 0.5) / size) * period;
        const i0 = Math.floor(u) % period;
        const i1 = (i0 + 1) % period;
        const fx = u - Math.floor(u);
        const ux = fx * fx * (3 - 2 * fx);

        const a = fogHash(i0, j0);
        const b = fogHash(i1, j0);
        const c = fogHash(i0, j1);
        const d = fogHash(i1, j1);
        const n = a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
        const byteVal = Math.max(0, Math.min(255, Math.round(n * 255)));
        const idx = (py * size + px) * 4;
        data[idx] = byteVal;
        data[idx + 1] = byteVal;
        data[idx + 2] = byteVal;
        data[idx + 3] = 255;
      }
    }
    const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat, THREE.UnsignedByteType);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.minFilter = THREE.LinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.generateMipmaps = false;
    tex.needsUpdate = true;
    return tex;
  }

  private rebuildLampFloorLut(scale: number) {
    if (this.baseLampPools.length === 0) return;
    if (Math.abs(scale - this.lastLutScale) < 1e-4) return;
    this.lastLutScale = scale;

    const size = 128;
    const span = 19.6;
    const half = 9.8;
    const data = this.lampFloorLutData;
    const pools = this.baseLampPools;
    const poolCount = pools.length;

    const smoothstep = (e0: number, e1: number, x: number): number => {
      const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)));
      return t * t * (3 - 2 * t);
    };

    for (let py = 0; py < size; py++) {
      const wz = ((py + 0.5) / size) * span - half;
      for (let px = 0; px < size; px++) {
        const wx = ((px + 0.5) / size) * span - half;
        let lampSpot = 0;
        let lampCore = 0;
        let fogLampSpot = 0;
        for (let k = 0; k < poolCount; k++) {
          const dx = wx - pools[k].x * scale;
          const dz = wz - pools[k].y * scale;
          const dSq = dx * dx + dz * dz;
          const ls = 1 - smoothstep(0.4356, 1.7424, dSq);
          const lc = 1 - smoothstep(0.0324, 0.7744, dSq);
          const fls = 1 - smoothstep(0.4225, 1.7424, dSq);
          if (ls > lampSpot) lampSpot = ls;
          if (lc > lampCore) lampCore = lc;
          if (fls > fogLampSpot) fogLampSpot = fls;
        }
        const idx = (py * size + px) * 4;
        data[idx] = Math.round(lampSpot * 255);
        data[idx + 1] = Math.round(lampCore * 255);
        data[idx + 2] = Math.round(fogLampSpot * 255);
        data[idx + 3] = 255;
      }
    }
    this.lampFloorLutTex.needsUpdate = true;
  }

  dispose() {
    this.disposed = true;
    this.vanillaStageGroup.clear();
    this.vanillaSkyDomeGeo.dispose();
    this.vanillaSkyDomeMat.dispose();
    this.vanillaFloorMat.dispose();
    this.vanillaBorderMat.dispose();
    this.daisGeo.dispose();
    this.daisTrimGeo.dispose();
    this.daisMat.dispose();
    this.daisTrimMat.dispose();
    // Shared floorPBRCache entries are owned by RealisticStagePBR singleton; only clear local references
    this.floorPBRCache.clear();
    this.studioEnvRT?.dispose();
    this.studioEnvRT = null;
    this.vanillaNeonRingMat.dispose();
    this.vanillaHaloMat.dispose();
    this.vanillaHeartGeo.dispose();
    this.vanillaHeartMat.dispose();
    this.vanillaSparkleGeo.dispose();
    this.vanillaSparkleMat.dispose();
    this.vanillaLampPostGeo.dispose();
    this.vanillaLampOutlineGeo.dispose();
    this.vanillaLampOutlineBloomGeo.dispose();
    this.vanillaLampBulbGeo.dispose();
    this.vanillaLampBeamGeo.dispose();
    this.vanillaLampPostMat.dispose();
    this.vanillaLampOutlineMat.dispose();
    this.vanillaLampOutlineBloomMat.dispose();
    this.vanillaLampBulbMat.dispose();
    this.vanillaLampBeamMat.dispose();
    this.vanillaBenchFrameGeo.dispose();
    this.vanillaBenchCushionGeo.dispose();
    this.vanillaBenchNeonGeo.dispose();
    this.vanillaBenchNeonBloomGeo.dispose();
    this.vanillaBenchFrameMat.dispose();
    this.vanillaBenchCushionMat.dispose();
    this.vanillaBenchNeonMat.dispose();
    this.vanillaBenchNeonBloomMat.dispose();
    this.vanillaRingFireOverlayGeoOuter.dispose();
    this.vanillaRingFireOverlayGeoInner.dispose();
    this.vanillaRingFireBloomGeoOuter.dispose();
    this.vanillaRingFireBloomGeoInner.dispose();
    this.vanillaRingFireOverlayMat.dispose();
    this.vanillaRingFireBloomMat.dispose();
    this.outlineRingOrbsGeo.dispose();
    this.outlineRingOrbsMat.dispose();
    this.outlinePropOrbsGeo.dispose();
    this.outlinePropOrbsMat.dispose();
    this.vanillaFloorFogGeo.dispose();
    this.vanillaFloorFogMat.dispose();
    this.fogNoiseTex.dispose();
    this.lampFloorLutTex.dispose();
    this.opticalBokehTex.dispose();
    this.opticalStarTex.dispose();
    this.opticalPetalTex.dispose();
    this.vanillaHeartTex.dispose();
    this.vanillaSakuraTex.dispose();
    this.vanillaButterflyTex.dispose();
    this.vanillaCrystalTex.dispose();
    this.vanillaCelestialTex.dispose();
    this.vanillaSparkleTex.dispose();
    this.vanillaFireOrbTex.dispose();
    this.vanillaHaloTex.dispose();
    this.vanillaFlameRibbonTex.dispose();
    this.scene.remove(this.vanillaStageGroup);
    if (this.ownsLights) {
      this.scene.remove(this.keyLight);
      this.scene.remove(this.rimLight);
      this.scene.remove(this.hemiLight);
    }
  }
}

export { KawaiiStageEngine as StageEngine };
