import * as THREE from 'three';
import {
  LoadedMMDModel,
  ModelAnatomyBounds,
  ModelPartInfo,
  PMXBoneMorphOffset,
  PMXGrantData,
  PMXGroupMorphOffset,
  PMXIKData,
  PMXIKLink,
  PMXJointData,
  PMXMaterialMeta,
  PMXMaterialMorphOffset,
  PMXMorphDef,
  PMXMorphType,
  PMXRigidBodyData,
  PMXUVMorphOffset,
} from '../types';
import {
  configureCharacterMaterialMeta,
  createMMDShaderMaterial,
  createStageShaderMaterial,
  createStageShaderUniforms,
  detectStageNeonHint,
  MMDShaderUniforms,
  StageShaderUniforms,
} from './ShaderLibrary';
import { classifyMaterialRole, MaterialRole } from './AdvancedRenderConfig';
import { classifyPartCategory, translateMMDName } from './AutoTranslator';
import { detectIsMobileRuntime, findTextureInMap, isLiveScreenTexturePath, MMD_SCALE } from './mmdCommon';

export interface ParsePMXOptions {
  isStage?: boolean;
  stageUniforms?: StageShaderUniforms;
}

const utf16Decoder = new TextDecoder('utf-16le', { fatal: false });
const utf8Decoder = new TextDecoder('utf-8', { fatal: false });
const shiftJisDecoder = new TextDecoder('shift-jis', { fatal: false });

export function isBreastBone(name: string): boolean {
  const n = name.trim().toLowerCase();
  // Exclude center spine / thorax / torso bones
  if (/^(胸|胸部|chest|spine.*|upper.*chest)$/i.test(n)) return false;
  // Exclude accessories / armor / clothes / ties / ribbons / buttons
  if (/飾り|当て|甲|紐|ボタン|ribbon|tie|cloth|armor|deco|acc/i.test(n)) return false;
  // Exclude tips / end bones
  if (/先$|tip$|end$|nub$/i.test(n)) return false;

  // Must match breast keywords: 胸, 乳, breast, boob, bust, oppai
  const hasBreastWord = /胸|乳|breast|boob|bust|oppai/i.test(n);
  if (!hasBreastWord) return false;

  // Has side indication or explicit breast naming
  const hasSide = /(左|右|_l\b|\.l\b|left|right)/i.test(n);
  return hasSide || /(breast|boob|bust|oppai)/i.test(n);
}

export function isGluteBone(name: string): boolean {
  const n = name.trim().toLowerCase();
  // Exclude center spine / pelvis / lower body / center / groove / master
  if (/^(腰|下半身|pelvis|hips?|center|センター|root|groove|グルーブ|全ての親)$/i.test(n)) return false;
  // Exclude legs, thighs, feet, knees
  if (/足|ひざ|膝|knee|leg|foot|thigh/i.test(n)) return false;
  // Exclude skirts, ribbons, tails, accessories
  if (/飾り|スカート|skirt|ribbon|cloth|tail|しっぽ|尾|acc|deco/i.test(n)) return false;
  // Exclude tips
  if (/先$|tip$|end$|nub$/i.test(n)) return false;

  // Must match glute keywords: 尻, 臀, butt, glute, ass (with boundary)
  const hasAssWord = /尻|臀|butt|glute|\bass\b|\bass_|\bass\.|_ass\b|\.ass\b/i.test(n);
  if (!hasAssWord) return false;

  return true;
}

function computeAnatomyFromBones(
  bones: THREE.Bone[],
  worldPositions: THREE.Vector3[],
  baseMinY: number,
  height: number
): ModelAnatomyBounds {
  const findPos = (predicate: (bone: THREE.Bone) => boolean): THREE.Vector3 | null => {
    for (let i = 0; i < bones.length; i++) {
      if (predicate(bones[i])) return worldPositions[i];
    }
    return null;
  };

  const breastL = findPos((b) => isBreastBone(b.name) && /(左|_l\b|\.l\b|left)/i.test(b.name));
  const breastR = findPos((b) => isBreastBone(b.name) && /(右|_r\b|\.r\b|right)/i.test(b.name));
  const upperChest =
    findPos((b) => /^上半身2$|upper_chest|spine2/i.test(b.name)) ||
    findPos((b) => /^上半身$|upper_body|spine$/i.test(b.name));

  const gluteL = findPos((b) => isGluteBone(b.name) && /(左|_l\b|\.l\b|left)/i.test(b.name));
  const gluteR = findPos((b) => isGluteBone(b.name) && /(右|_r\b|\.r\b|right)/i.test(b.name));
  const lowerBody =
    findPos((b) => /^下半身$|lower_body|lowerbody/i.test(b.name)) ||
    findPos((b) => /^腰$|pelvis|hips$/i.test(b.name));

  const thighL = findPos((b) => /^左足$|thigh.*l|leg.*l/i.test(b.name));
  const thighR = findPos((b) => /^右足$|thigh.*r|leg.*r/i.test(b.name));
  const kneeL = findPos((b) => /左ひざ|左膝|knee.*l/i.test(b.name));
  const kneeR = findPos((b) => /右ひざ|右膝|knee.*r/i.test(b.name));
  const clavicleL = findPos((b) => /^(左鎖骨|clavicle_?l|l_?clavicle|collar_?l)$/i.test(b.name.trim()));
  const clavicleR = findPos((b) => /^(右鎖骨|clavicle_?r|r_?clavicle|collar_?r)$/i.test(b.name.trim()));
  const neckBone = findPos((b) => /^(首|neck)$/i.test(b.name.trim()));

  const rawChestCenterY =
    breastL?.y ?? breastR?.y ?? (upperChest ? upperChest.y + height * 0.032 : baseMinY + height * 0.71);
  const clavicleY =
    clavicleL && clavicleR
      ? (clavicleL.y + clavicleR.y) * 0.5
      : clavicleL?.y ?? clavicleR?.y ?? null;

  // Hard ceiling well below collarbones and neck so chest enlargement NEVER climbs toward the chin
  const chestMaxY = Math.min(
    neckBone ? neckBone.y - 0.055 * height : rawChestCenterY + 0.078 * height,
    clavicleY ? clavicleY - 0.022 * height : rawChestCenterY + 0.072 * height
  );
  const chestCenterY = Math.min(rawChestCenterY, chestMaxY - 0.032 * height);
  const chestCenterZ = breastL?.z ?? breastR?.z ?? height * 0.044;
  const chestHalfX =
    breastL && breastR
      ? Math.max(0.03 * height, Math.abs(breastL.x - breastR.x) * 0.5)
      : height * 0.042;

  const hipCenterY = gluteL?.y ?? gluteR?.y ?? (lowerBody ? lowerBody.y - height * 0.03 : baseMinY + height * 0.50);
  const hipCenterZ = gluteL?.z ?? gluteR?.z ?? -height * 0.029;
  const hipHalfX =
    gluteL && gluteR
      ? Math.max(0.03 * height, Math.abs(gluteL.x - gluteR.x) * 0.5)
      : height * 0.041;
  const waistY = lowerBody
    ? lowerBody.y + height * 0.055
    : hipCenterY + (chestCenterY - hipCenterY) * 0.42;

  const thighTopY = thighL?.y ?? thighR?.y ?? (lowerBody ? lowerBody.y - height * 0.04 : baseMinY + height * 0.49);
  const kneeY = kneeL?.y ?? kneeR?.y ?? (baseMinY + height * 0.25);
  const thighHalfX =
    thighL && thighR
      ? Math.max(0.035 * height, Math.abs(thighL.x - thighR.x) * 0.5)
      : height * 0.054;
  const thighCenterZ = thighL?.z ?? thighR?.z ?? 0;

  return {
    minY: baseMinY,
    chestCenterY,
    chestMaxY,
    chestCenterZ,
    chestHalfX,
    waistY,
    hipCenterY,
    hipCenterZ,
    hipHalfX,
    thighTopY,
    kneeY,
    thighHalfX,
    thighCenterZ,
  };
}

class BinaryReader {
  view: DataView;
  bytes: Uint8Array;
  offset = 0;

  constructor(buffer: ArrayBuffer) {
    this.view = new DataView(buffer);
    this.bytes = new Uint8Array(buffer);
  }

  readUint8() {
    const v = this.view.getUint8(this.offset);
    this.offset += 1;
    return v;
  }

  readInt8() {
    const v = this.view.getInt8(this.offset);
    this.offset += 1;
    return v;
  }

  readUint16() {
    const v = this.view.getUint16(this.offset, true);
    this.offset += 2;
    return v;
  }

  readInt16() {
    const v = this.view.getInt16(this.offset, true);
    this.offset += 2;
    return v;
  }

  readUint32() {
    const v = this.view.getUint32(this.offset, true);
    this.offset += 4;
    return v;
  }

  readInt32() {
    const v = this.view.getInt32(this.offset, true);
    this.offset += 4;
    return v;
  }

  readFloat32() {
    const v = this.view.getFloat32(this.offset, true);
    this.offset += 4;
    return v;
  }

  readIndex(size: number, signed = true): number {
    if (size === 1) return signed ? this.readInt8() : this.readUint8();
    if (size === 2) return signed ? this.readInt16() : this.readUint16();
    return signed ? this.readInt32() : this.readUint32();
  }

  readPMXText(encoding: number): string {
    const len = this.readInt32();
    if (len <= 0) return '';
    const slice = this.bytes.subarray(this.offset, this.offset + len);
    this.offset += len;
    return (encoding === 0 ? utf16Decoder : utf8Decoder).decode(slice);
  }

  readShiftJisFixed(len: number): string {
    const slice = this.bytes.subarray(this.offset, this.offset + len);
    this.offset += len;
    const zero = slice.indexOf(0);
    return shiftJisDecoder.decode(zero >= 0 ? slice.subarray(0, zero) : slice).trim();
  }
}

function findTexture(texPath: string, textureMap: Map<string, THREE.Texture>): THREE.Texture | null {
  return findTextureInMap(texPath, textureMap);
}

export function parsePMXOrPMD(
  buffer: ArrayBuffer,
  fileName: string,
  textureMap: Map<string, THREE.Texture>,
  uniforms: MMDShaderUniforms,
  options?: ParsePMXOptions
): LoadedMMDModel {
  const magic = String.fromCharCode(...new Uint8Array(buffer, 0, 4));
  if (magic.startsWith('PMX')) {
    return parsePMX(buffer, fileName, textureMap, uniforms, options);
  }
  if (magic.startsWith('Pmd')) {
    return parsePMD(buffer, fileName, textureMap, uniforms, options);
  }
  throw new Error(`Unsupported model header "${magic}" in ${fileName}`);
}

function parsePMX(
  buffer: ArrayBuffer,
  fileName: string,
  textureMap: Map<string, THREE.Texture>,
  uniforms: MMDShaderUniforms,
  options?: ParsePMXOptions
): LoadedMMDModel {
  const r = new BinaryReader(buffer);
  r.offset = 4; // skip "PMX "
  r.readFloat32(); // version (2.0 or 2.1)
  const globalsCount = r.readUint8();
  const globals: number[] = [];
  for (let i = 0; i < globalsCount; i++) globals.push(r.readUint8());

  const encoding = globals[0] ?? 0;
  const additionalVec4 = globals[1] ?? 0;
  const vertexIndexSize = globals[2] ?? 2;
  const textureIndexSize = globals[3] ?? 1;
  const materialIndexSize = globals[4] ?? 1;
  const boneIndexSize = globals[5] ?? 2;
  const morphIndexSize = globals[6] ?? 2;
  const rigidBodyIndexSize = globals[7] ?? 2;

  const modelNameJp = r.readPMXText(encoding);
  const modelNameEn = r.readPMXText(encoding);
  r.readPMXText(encoding); // comment JP
  r.readPMXText(encoding); // comment EN

  // 1. Vertices
  const vertexCount = r.readInt32();
  const positions = new Float32Array(vertexCount * 3);
  const normals = new Float32Array(vertexCount * 3);
  const uvs = new Float32Array(vertexCount * 2);
  const skinIndices = new Uint16Array(vertexCount * 4);
  const skinWeights = new Float32Array(vertexCount * 4);

  let minY = Infinity;
  let maxY = -Infinity;

  for (let i = 0; i < vertexCount; i++) {
    const rawPx = r.readFloat32() * MMD_SCALE;
    const rawPy = r.readFloat32() * MMD_SCALE;
    const rawPz = -r.readFloat32() * MMD_SCALE;
    const px = Number.isFinite(rawPx) ? rawPx : 0;
    const py = Number.isFinite(rawPy) ? rawPy : 0;
    const pz = Number.isFinite(rawPz) ? rawPz : 0;
    positions[i * 3] = px;
    positions[i * 3 + 1] = py;
    positions[i * 3 + 2] = pz;
    if (py < minY) minY = py;
    if (py > maxY) maxY = py;

    const rawNx = r.readFloat32();
    const rawNy = r.readFloat32();
    const rawNz = -r.readFloat32();
    const nLenSq = rawNx * rawNx + rawNy * rawNy + rawNz * rawNz;
    if (Number.isFinite(nLenSq) && nLenSq > 1e-8) {
      const invN = 1 / Math.sqrt(nLenSq);
      normals[i * 3] = rawNx * invN;
      normals[i * 3 + 1] = rawNy * invN;
      normals[i * 3 + 2] = rawNz * invN;
    } else {
      normals[i * 3] = 0;
      normals[i * 3 + 1] = 0;
      normals[i * 3 + 2] = 1;
    }

    const uVal = r.readFloat32();
    const vVal = r.readFloat32();
    uvs[i * 2] = Number.isFinite(uVal) ? uVal : 0;
    uvs[i * 2 + 1] = Number.isFinite(vVal) ? 1.0 - vVal : 0; // Flip V for Three.js

    if (additionalVec4 > 0) r.offset += additionalVec4 * 16;

    const weightType = r.readUint8();
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0;
    let w0 = 1, w1 = 0, w2 = 0, w3 = 0;

    if (weightType === 0) {
      // BDEF1
      const raw0 = r.readIndex(boneIndexSize, true);
      b0 = raw0 >= 0 ? raw0 : 0;
    } else if (weightType === 1) {
      // BDEF2
      const raw0 = r.readIndex(boneIndexSize, true);
      const raw1 = r.readIndex(boneIndexSize, true);
      const rawW0 = r.readFloat32();
      b0 = raw0 >= 0 ? raw0 : 0;
      b1 = raw1 >= 0 ? raw1 : 0;
      w0 = raw0 >= 0 && Number.isFinite(rawW0) ? Math.max(0, rawW0) : 0;
      w1 = raw1 >= 0 && Number.isFinite(rawW0) ? Math.max(0, 1 - rawW0) : 0;
    } else if (weightType === 2 || weightType === 4) {
      // BDEF4 / QDEF
      const raw0 = r.readIndex(boneIndexSize, true);
      const raw1 = r.readIndex(boneIndexSize, true);
      const raw2 = r.readIndex(boneIndexSize, true);
      const raw3 = r.readIndex(boneIndexSize, true);
      const rw0 = r.readFloat32();
      const rw1 = r.readFloat32();
      const rw2 = r.readFloat32();
      const rw3 = r.readFloat32();
      b0 = raw0 >= 0 ? raw0 : 0;
      b1 = raw1 >= 0 ? raw1 : 0;
      b2 = raw2 >= 0 ? raw2 : 0;
      b3 = raw3 >= 0 ? raw3 : 0;
      w0 = raw0 >= 0 && Number.isFinite(rw0) ? Math.max(0, rw0) : 0;
      w1 = raw1 >= 0 && Number.isFinite(rw1) ? Math.max(0, rw1) : 0;
      w2 = raw2 >= 0 && Number.isFinite(rw2) ? Math.max(0, rw2) : 0;
      w3 = raw3 >= 0 && Number.isFinite(rw3) ? Math.max(0, rw3) : 0;
    } else if (weightType === 3) {
      // SDEF
      const raw0 = r.readIndex(boneIndexSize, true);
      const raw1 = r.readIndex(boneIndexSize, true);
      const rawW0 = r.readFloat32();
      b0 = raw0 >= 0 ? raw0 : 0;
      b1 = raw1 >= 0 ? raw1 : 0;
      w0 = raw0 >= 0 && Number.isFinite(rawW0) ? Math.max(0, rawW0) : 0;
      w1 = raw1 >= 0 && Number.isFinite(rawW0) ? Math.max(0, 1 - rawW0) : 0;
      r.offset += 36; // C, R0, R1 vec3s
    }

    const wSum = w0 + w1 + w2 + w3;
    skinIndices[i * 4] = b0;
    skinIndices[i * 4 + 1] = b1;
    skinIndices[i * 4 + 2] = b2;
    skinIndices[i * 4 + 3] = b3;
    if (wSum > 1e-6) {
      skinWeights[i * 4] = w0 / wSum;
      skinWeights[i * 4 + 1] = w1 / wSum;
      skinWeights[i * 4 + 2] = w2 / wSum;
      skinWeights[i * 4 + 3] = w3 / wSum;
    } else {
      skinWeights[i * 4] = 1;
      skinWeights[i * 4 + 1] = 0;
      skinWeights[i * 4 + 2] = 0;
      skinWeights[i * 4 + 3] = 0;
    }

    r.readFloat32(); // edge scale
  }

  // 2. Indices (reverse winding for Z inversion)
  const indexCount = r.readInt32();
  const indices = new Uint32Array(indexCount);
  for (let i = 0; i < indexCount; i += 3) {
    const i0 = r.readIndex(vertexIndexSize, false);
    const i1 = r.readIndex(vertexIndexSize, false);
    const i2 = r.readIndex(vertexIndexSize, false);
    indices[i] = i0;
    indices[i + 1] = i2;
    indices[i + 2] = i1;
  }

  // 3. Textures
  const texCount = r.readInt32();
  const texturePaths: string[] = [];
  for (let i = 0; i < texCount; i++) {
    texturePaths.push(r.readPMXText(encoding));
  }

  // 4. Materials & Toggleable Model Parts
  const isStage = Boolean(options?.isStage);
  const stageUniforms = isStage ? (options?.stageUniforms ?? createStageShaderUniforms()) : null;
  const materialCount = r.readInt32();
  const materials: THREE.Material[] = [];
  const materialMetas: PMXMaterialMeta[] = [];
  const modelParts: ModelPartInfo[] = [];
  const originalMaterials = new Map<THREE.Material, any>();
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  geometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geometry.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndices, 4));
  geometry.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinWeights, 4));
  geometry.setIndex(new THREE.BufferAttribute(indices, 1));

  const matRanges: { start: number; count: number; matIndex: number }[] = [];
  let faceOffset = 0;
  for (let m = 0; m < materialCount; m++) {
    const matNameJp = r.readPMXText(encoding);
    const matNameEn = r.readPMXText(encoding);
    const dr = r.readFloat32();
    const dg = r.readFloat32();
    const db = r.readFloat32();
    const da = r.readFloat32();
    const sr = r.readFloat32();
    const sg = r.readFloat32();
    const sb = r.readFloat32();
    const specPower = r.readFloat32();
    const ar = r.readFloat32();
    const ag = r.readFloat32();
    const ab = r.readFloat32();
    const bitFlags = r.readUint8();
    const er = r.readFloat32();
    const eg = r.readFloat32();
    const eb = r.readFloat32();
    const ea = r.readFloat32();
    const edgeSize = r.readFloat32();

    const texIdx = r.readIndex(textureIndexSize, true);
    const sphereTexIdx = r.readIndex(textureIndexSize, true);
    const rawSphereMode = r.readUint8();
    const sphereMode: 0 | 1 | 2 | 3 =
      rawSphereMode === 1 || rawSphereMode === 2 || rawSphereMode === 3 ? rawSphereMode : 0;
    const toonFlag = r.readUint8();
    if (toonFlag === 0) r.readIndex(textureIndexSize, true);
    else r.readUint8();
    r.readPMXText(encoding); // memo
    const matFaceCount = r.readInt32();

    const texPath = texIdx >= 0 && texIdx < texturePaths.length ? texturePaths[texIdx] : '';
    const map = findTexture(texPath, textureMap);
    const sphereTexPath = sphereTexIdx >= 0 && sphereTexIdx < texturePaths.length ? texturePaths[sphereTexIdx] : '';
    const sphereMap = findTexture(sphereTexPath, textureMap);

    // Keep white albedo on character models if texture exists; on stages preserve full PMX diffuse tint
    const baseColor = isStage
      ? new THREE.Color(dr, dg, db)
      : map
        ? new THREE.Color(1, 1, 1)
        : new THREE.Color(dr, dg, db);

    const doubleSided = (bitFlags & 0x01) !== 0;
    const mapHasAlpha = map ? map.userData?.hasAlpha !== false : false;
    const mapHasSoftAlpha = Boolean(isStage && map && map.userData?.hasSoftAlpha);
    const isMatTransparent = da < 0.99 || mapHasSoftAlpha;
    const cutoutAlpha = mapHasSoftAlpha ? 0.01 : (mapHasAlpha && da >= 0.99 ? 0.45 : 0.0);

    const rawMatName = matNameJp || matNameEn || texPath.split(/[\\/]/).pop()?.replace(/\.[^.]+$/, '') || `Part ${m + 1}`;
    const englishMatName =
      matNameEn && !/[^\x20-\x7E]/.test(matNameEn.trim())
        ? matNameEn.trim()
        : translateMMDName(rawMatName, isStage ? 'Stage Part' : 'Outfit Part', m + 1);

    const category = classifyPartCategory(rawMatName, englishMatName);
    const isClosedOpaqueBody =
      !isStage && (category === 'body' || category === 'face') && cutoutAlpha === 0 && da >= 0.99;
    const effSide = doubleSided && !isClosedOpaqueBody ? THREE.DoubleSide : THREE.FrontSide;

    const meta: PMXMaterialMeta = {
      index: m,
      name: rawMatName,
      diffuse: [dr, dg, db, da],
      specular: [sr, sg, sb],
      specularPower: Number.isFinite(specPower) ? specPower : 0,
      ambient: [ar, ag, ab],
      edgeColor: [er, eg, eb, ea],
      edgeSize: Number.isFinite(edgeSize) ? edgeSize : 0,
      sphereMode,
      hasTexture: Boolean(map),
      hasSphereMap: Boolean(sphereMap),
      isAutoLuminous: Number.isFinite(specPower) && specPower > 100,
      hasNeonHint: detectStageNeonHint(`${rawMatName} ${englishMatName} ${texPath}`),
      emissive: [0, 0, 0],
    };
    materialMetas.push(meta);

    const mat = isStage && stageUniforms
      ? createStageShaderMaterial(
          meta,
          map,
          sphereMap,
          isMatTransparent,
          cutoutAlpha,
          effSide,
          stageUniforms
        )
      : createMMDShaderMaterial(
          baseColor,
          map,
          da < 0.99,
          da,
          cutoutAlpha,
          effSide,
          0.55,
          0.08,
          uniforms
        );

    let matRole: MaterialRole = 'accessory';
    if (!isStage) {
      matRole = classifyMaterialRole(rawMatName, englishMatName, meta);
      configureCharacterMaterialMeta(mat, matRole, meta, sphereMap);
      if (category === 'clothing') {
        mat.userData.isCloth = true;
        mat.polygonOffset = true;
        mat.polygonOffsetFactor = -1.5;
        mat.polygonOffsetUnits = -1.5;
      } else if (category === 'body' || category === 'face') {
        mat.userData.isBodySkin = true;
      }
    } else {
      const isBillboardMat =
        /(?:billboard|screen|monitor|miku|display|panel|sign|board|看板|スクリーン|モニタ|パネル|画像|ディスプレイ)/i.test(rawMatName) ||
        (texPath && /(?:billboard|screen|monitor|miku|display|panel|sign|board|看板|スクリーン|モニタ|パネル|画像|ディスプレイ)/i.test(texPath));
      if (isBillboardMat) {
        mat.userData.isBillboard = true;
      }
    }

    if (isLiveScreenTexturePath(texPath)) {
      mat.userData.isLiveScreenBmp = true;
      mat.userData.originalScreenMap = map ?? null;
    }

    modelParts.push({
      id: `part_${m}`,
      materialIndex: m,
      meshIndex: 0,
      rawName: rawMatName,
      name: englishMatName,
      category: isStage ? 'accessory' : category,
      materialRole: matRole,
      visible: true,
    });

    originalMaterials.set(mat, {
      color: baseColor.clone(),
      map,
      emissive: new THREE.Color(0, 0, 0),
      transparent: isMatTransparent,
      opacity: da,
      alphaTest: cutoutAlpha,
      side: effSide,
      roughness: 0.55,
      metalness: 0.08,
    });

    materials.push(mat);
    geometry.addGroup(faceOffset, matFaceCount, m);
    matRanges.push({ start: faceOffset, count: matFaceCount, matIndex: m });
    faceOffset += matFaceCount;
  }

  // 5. Bones (including Movable flags, Grant/Append inheritance, and IK chains)
  const boneCount = r.readInt32();
  const bones: THREE.Bone[] = [];
  const worldPositions: THREE.Vector3[] = [];
  const parentIndices: number[] = [];
  const boneLayers: number[] = [];
  const movableBones = new Set<THREE.Bone>();
  const grants: PMXGrantData[] = [];
  const rawIKs: PMXIKData[] = [];

  for (let b = 0; b < boneCount; b++) {
    const nameJp = r.readPMXText(encoding);
    const nameEn = r.readPMXText(encoding);
    const px = r.readFloat32() * MMD_SCALE;
    const py = r.readFloat32() * MMD_SCALE;
    const pz = -r.readFloat32() * MMD_SCALE;
    const parentIdx = r.readIndex(boneIndexSize, true);
    const layer = r.readInt32();
    const flags = r.readUint16();

    // Tail bone / offset
    if ((flags & 0x0001) !== 0) r.readIndex(boneIndexSize, true);
    else r.offset += 12;

    // Grant / Append parent (rotation 0x0100 and/or translation 0x0200, local grant 0x0080)
    const grantRotation = (flags & 0x0100) !== 0;
    const grantTranslation = (flags & 0x0200) !== 0;
    const localGrant = (flags & 0x0080) !== 0;
    if (grantRotation || grantTranslation) {
      const grantParentIdx = r.readIndex(boneIndexSize, true);
      const grantRatio = r.readFloat32();
      if (grantParentIdx >= 0 && grantParentIdx < boneCount && grantParentIdx !== b && grantRatio !== 0) {
        grants.push({
          boneIndex: b,
          parentIndex: grantParentIdx,
          ratio: grantRatio,
          grantRotation,
          grantTranslation,
          localGrant,
          layer,
        });
      }
    }

    if ((flags & 0x0400) !== 0) r.offset += 12; // fixed axis
    if ((flags & 0x0800) !== 0) r.offset += 24; // local axis
    if ((flags & 0x2000) !== 0) r.readInt32(); // external parent

    // IK Chain (0x0020)
    if ((flags & 0x0020) !== 0) {
      const effector = r.readIndex(boneIndexSize, true);
      const iteration = Math.min(40, Math.max(1, r.readInt32()));
      const maxAngle = r.readFloat32();
      const linkCount = r.readInt32();
      const links: PMXIKLink[] = [];

      for (let l = 0; l < linkCount; l++) {
        const linkIdx = r.readIndex(boneIndexSize, true);
        const hasLimit = r.readUint8();
        if (hasLimit === 1) {
          const minX = r.readFloat32();
          const minY = r.readFloat32();
          const minZ = r.readFloat32();
          const maxX = r.readFloat32();
          const maxY = r.readFloat32();
          const maxZ = r.readFloat32();
          const rotMin = new THREE.Vector3(-maxX, -maxY, minZ);
          const rotMax = new THREE.Vector3(-minX, -minY, maxZ);

          // Single-axis hinge links (especially knees 左ひざ/右ひざ) must project onto their hinge axis
          // before Euler clamping, otherwise XYZ Euler gimbal wrap flips knees sideways/backward.
          let limitation: THREE.Vector3 | undefined;
          const xSpan = Math.abs(rotMax.x - rotMin.x);
          const ySpan = Math.abs(rotMax.y - rotMin.y) + Math.abs(rotMin.y) + Math.abs(rotMax.y);
          const zSpan = Math.abs(rotMax.z - rotMin.z) + Math.abs(rotMin.z) + Math.abs(rotMax.z);
          if (xSpan > 1e-4 && ySpan < 1e-4 && zSpan < 1e-4) {
            limitation = new THREE.Vector3(1, 0, 0);
          }

          links.push({
            index: linkIdx,
            limitation,
            rotationMin: rotMin,
            rotationMax: rotMax,
          });
        } else {
          links.push({ index: linkIdx });
        }
      }

      rawIKs.push({
        target: b,
        effector,
        iteration,
        maxAngle,
        links,
      });
    }

    const bone = new THREE.Bone();
    bone.name = nameJp || nameEn || `Bone_${b}`;
    if ((flags & 0x0004) !== 0) {
      movableBones.add(bone);
    }
    bones.push(bone);
    worldPositions.push(new THREE.Vector3(px, py, pz));
    parentIndices.push(parentIdx);
    boneLayers.push(layer);
  }

  // Find standard anatomical parent bones for re-parenting detached/orphaned physics bones
  let upperChestIdx = -1;
  let upperBodyIdx = -1;
  let lowerBodyIdx = -1;
  let waistIdx = -1;

  for (let b = 0; b < boneCount; b++) {
    const bn = bones[b].name;
    if (/^上半身2$|upper_chest|spine2/i.test(bn)) {
      if (upperChestIdx < 0) upperChestIdx = b;
    } else if (/^上半身$|upper_body|spine$/i.test(bn)) {
      if (upperBodyIdx < 0) upperBodyIdx = b;
    } else if (/^下半身$|lower_body|lowerbody/i.test(bn)) {
      if (lowerBodyIdx < 0) lowerBodyIdx = b;
    } else if (/^腰$|pelvis|hips$/i.test(bn)) {
      if (waistIdx < 0) waistIdx = b;
    }
  }

  const breastTargetParent = upperChestIdx >= 0 ? upperChestIdx : upperBodyIdx;
  const gluteTargetParent = lowerBodyIdx >= 0 ? lowerBodyIdx : waistIdx;
  const reparentedBones = new Set<number>();

  if (!isStage) {
    for (let b = 0; b < boneCount; b++) {
      const bn = bones[b].name;
      const isBr = isBreastBone(bn);
      const isGl = isGluteBone(bn);

      if (isBr || isGl) {
        // Spring bones must never have their position displaced by conflicting VMD translation tracks
        movableBones.delete(bones[b]);

        const curParent = parentIndices[b];
        const targetParent = isBr ? breastTargetParent : gluteTargetParent;

        // Re-parent if orphaned: parent is root (-1), AllParent (0), Center (1), Groove, or detached root
        const isOrphaned =
          curParent < 0 ||
          curParent === 0 ||
          curParent === 1 ||
          (curParent >= 0 &&
            curParent < boneCount &&
            /全ての親|センター|グルーブ|root|center|groove|master|mother/i.test(bones[curParent].name));

        if (isOrphaned && targetParent >= 0 && targetParent !== b) {
          parentIndices[b] = targetParent;
          reparentedBones.add(b);
        }
      }
    }
  }

  // Filter out redundant grant rotation from the re-parented target & topologically sort chained grants
  const filteredGrants = grants.filter((g) => {
    if (reparentedBones.has(g.boneIndex)) {
      const p = g.parentIndex;
      if (
        p === breastTargetParent ||
        p === gluteTargetParent ||
        p === upperBodyIdx ||
        p === waistIdx
      ) {
        return false;
      }
    }
    return true;
  });

  // Topological sort (parent grant before child grant, breaking ties by deformation layer & bone index)
  const grantByBone = new Map<number, PMXGrantData>();
  for (const g of filteredGrants) grantByBone.set(g.boneIndex, g);
  const visitedGrant = new Set<number>();
  const visitingGrant = new Set<number>();
  const validatedGrants: PMXGrantData[] = [];

  const visitGrant = (g: PMXGrantData) => {
    if (visitedGrant.has(g.boneIndex) || visitingGrant.has(g.boneIndex)) return;
    visitingGrant.add(g.boneIndex);
    const parentGrant = grantByBone.get(g.parentIndex);
    if (parentGrant) visitGrant(parentGrant);
    visitingGrant.delete(g.boneIndex);
    visitedGrant.add(g.boneIndex);
    validatedGrants.push(g);
  };

  filteredGrants
    .slice()
    .sort((a, b) => (a.layer ?? 0) - (b.layer ?? 0) || a.boneIndex - b.boneIndex)
    .forEach(visitGrant);

  // Build Bone Hierarchy using local relative positions
  const rootBones: THREE.Bone[] = [];
  for (let b = 0; b < boneCount; b++) {
    const parentIdx = parentIndices[b];
    if (parentIdx >= 0 && parentIdx < boneCount && parentIdx !== b) {
      bones[parentIdx].add(bones[b]);
      bones[b].position.copy(worldPositions[b]).sub(worldPositions[parentIdx]);
    } else {
      rootBones.push(bones[b]);
      bones[b].position.copy(worldPositions[b]);
    }
  }

  if (bones.length === 0) {
    const fallbackRoot = new THREE.Bone();
    fallbackRoot.name = 'Root';
    bones.push(fallbackRoot);
    rootBones.push(fallbackRoot);
    worldPositions.push(new THREE.Vector3(0, 0, 0));
  }

  // Clamp out-of-range skin bone indices so WebGL bone matrix lookups never read NaN/out-of-bounds
  const safeBoneCount = bones.length;
  const skinIdxAttr = geometry.getAttribute('skinIndex') as THREE.BufferAttribute;
  const skinIdxArr = skinIdxAttr.array as Uint16Array;
  const maxBoneIdx = safeBoneCount - 1;
  let clampedAny = false;
  for (let i = 0; i < skinIdxArr.length; i++) {
    if (skinIdxArr[i] > maxBoneIdx) {
      skinIdxArr[i] = 0;
      clampedAny = true;
    }
  }
  if (clampedAny) skinIdxAttr.needsUpdate = true;

  // Validate IK ancestor chains (supports intermediate helper/twist/D-bones in legs/arms)
  const iks: PMXIKData[] = rawIKs.filter((ik) => {
    if (ik.target < 0 || ik.target >= boneCount || ik.effector < 0 || ik.effector >= boneCount) {
      return false;
    }
    if (ik.links.length === 0) return false;
    let current: THREE.Object3D | null = bones[ik.effector];
    for (const link of ik.links) {
      if (link.index < 0 || link.index >= boneCount) return false;
      const linkBone = bones[link.index];
      let cursor: THREE.Object3D | null = current ? current.parent : null;
      while (cursor && cursor !== linkBone) {
        cursor = cursor.parent;
      }
      if (cursor !== linkBone) return false;
      current = linkBone;
    }
    return true;
  });

  // 6. Morphs (Vertex, Group, Bone, UV, and Material morphs)
  const morphNames: string[] = [];
  const morphDict: Record<string, number> = {};
  const morphPosArrays: Float32Array[] = [];
  const morphAffectedVertexMask = new Uint8Array(vertexCount);
  const pmxMorphs: PMXMorphDef[] = [];
  if (r.offset + 4 <= buffer.byteLength) {
    const morphCount = r.readInt32();
    const rawVertexMorphs: {
      origIndex: number;
      label: string;
      affectedIndices: number[];
      deltas: Float32Array;
      priority: number;
      panel: number;
      englishName: string;
    }[] = [];

    for (let m = 0; m < morphCount && r.offset < buffer.byteLength; m++) {
      const mNameJp = r.readPMXText(encoding);
      const mNameEn = r.readPMXText(encoding);
      const panel = r.readUint8();
      const rawMorphType = r.readUint8();
      const morphType = Math.min(8, Math.max(0, rawMorphType)) as PMXMorphType;
      const offsetCount = r.readInt32();
      const label = mNameJp || mNameEn || `Morph_${m}`;

      if (morphType === 1) {
        const affectedIndices: number[] = [];
        const sparseDeltas: number[] = [];
        for (let k = 0; k < offsetCount; k++) {
          const vIdx = r.readIndex(vertexIndexSize, false);
          const dx = r.readFloat32() * MMD_SCALE;
          const dy = r.readFloat32() * MMD_SCALE;
          const dz = -r.readFloat32() * MMD_SCALE;
          if (vIdx < vertexCount && Math.abs(dx) + Math.abs(dy) + Math.abs(dz) > 1e-6) {
            affectedIndices.push(vIdx);
            sparseDeltas.push(dx, dy, dz);
          }
        }
        const isPriority = /まばたき|blink|ウィンク|wink|笑い|にこり|あ|い|う|え|お|smile|eye/i.test(label) ? 0 : 1;
        rawVertexMorphs.push({
          origIndex: m,
          label,
          affectedIndices,
          deltas: new Float32Array(sparseDeltas),
          priority: isPriority,
          panel,
          englishName: mNameEn,
        });
        pmxMorphs.push({
          index: m,
          name: label,
          englishName: mNameEn,
          panel,
          type: 1,
        });
      } else if (morphType === 0) {
        const groupOffsets: PMXGroupMorphOffset[] = [];
        for (let k = 0; k < offsetCount; k++) {
          const morphIndex = r.readIndex(morphIndexSize, true);
          const ratio = r.readFloat32();
          groupOffsets.push({ morphIndex, ratio });
        }
        pmxMorphs.push({ index: m, name: label, englishName: mNameEn, panel, type: 0, groupOffsets });
      } else if (morphType === 2) {
        const boneOffsets: PMXBoneMorphOffset[] = [];
        for (let k = 0; k < offsetCount; k++) {
          const boneIndex = r.readIndex(boneIndexSize, true);
          const tx = r.readFloat32() * MMD_SCALE;
          const ty = r.readFloat32() * MMD_SCALE;
          const tz = -r.readFloat32() * MMD_SCALE;
          const qx = r.readFloat32();
          const qy = r.readFloat32();
          const qz = r.readFloat32();
          const qw = r.readFloat32();
          boneOffsets.push({
            boneIndex,
            translation: [tx, ty, tz],
            rotation: [-qx, -qy, qz, qw],
          });
        }
        pmxMorphs.push({ index: m, name: label, englishName: mNameEn, panel, type: 2, boneOffsets });
      } else if (morphType >= 3 && morphType <= 7) {
        if (isStage && morphType === 3) {
          const uvOffsets: PMXUVMorphOffset[] = [];
          for (let k = 0; k < offsetCount; k++) {
            const vIdx = r.readIndex(vertexIndexSize, false);
            const du = r.readFloat32();
            const dv = r.readFloat32();
            const dz = r.readFloat32();
            const dw = r.readFloat32();
            if (uvOffsets.length < 16384) {
              uvOffsets.push({ vertexIndex: vIdx, uvDelta: [du, -dv, dz, dw] });
            }
          }
          pmxMorphs.push({ index: m, name: label, englishName: mNameEn, panel, type: morphType, uvOffsets });
        } else {
          r.offset += offsetCount * (vertexIndexSize + 16);
          pmxMorphs.push({ index: m, name: label, englishName: mNameEn, panel, type: morphType });
        }
      } else if (morphType === 8) {
        const materialOffsets: PMXMaterialMorphOffset[] = [];
        for (let k = 0; k < offsetCount; k++) {
          const materialIndex = r.readIndex(materialIndexSize, true);
          const op = r.readUint8() === 1 ? 1 : 0;
          const diffuse: [number, number, number, number] = [r.readFloat32(), r.readFloat32(), r.readFloat32(), r.readFloat32()];
          const specular: [number, number, number] = [r.readFloat32(), r.readFloat32(), r.readFloat32()];
          const specularPower = r.readFloat32();
          const ambient: [number, number, number] = [r.readFloat32(), r.readFloat32(), r.readFloat32()];
          const edgeColor: [number, number, number, number] = [r.readFloat32(), r.readFloat32(), r.readFloat32(), r.readFloat32()];
          const edgeSize = r.readFloat32();
          const texCoef: [number, number, number, number] = [r.readFloat32(), r.readFloat32(), r.readFloat32(), r.readFloat32()];
          const sphereCoef: [number, number, number, number] = [r.readFloat32(), r.readFloat32(), r.readFloat32(), r.readFloat32()];
          const toonCoef: [number, number, number, number] = [r.readFloat32(), r.readFloat32(), r.readFloat32(), r.readFloat32()];
          materialOffsets.push({
            materialIndex,
            op,
            diffuse,
            specular,
            specularPower,
            ambient,
            edgeColor,
            edgeSize,
            texCoef,
            sphereCoef,
            toonCoef,
          });
        }
        pmxMorphs.push({ index: m, name: label, englishName: mNameEn, panel, type: 8, materialOffsets });
      }
    }

    // Keep priority eye/blink/smile morphs first; allow higher cap for stages
    rawVertexMorphs.sort((a, b) => a.priority - b.priority);
    const isMobileEnv = detectIsMobileRuntime();
    const maxVertexMorphs = isStage ? (isMobileEnv ? 64 : 96) : (isMobileEnv ? 36 : 48);
    const chosen = rawVertexMorphs.slice(0, maxVertexMorphs);
    for (let i = 0; i < chosen.length; i++) {
      const item = chosen[i];
      if (morphDict[item.label] !== undefined) continue;
      const arr = new Float32Array(positions);
      const aff = item.affectedIndices;
      const dArr = item.deltas;
      for (let a = 0; a < aff.length; a++) {
        const vIdx = aff[a];
        const base = vIdx * 3;
        const dBase = a * 3;
        arr[base] += dArr[dBase];
        arr[base + 1] += dArr[dBase + 1];
        arr[base + 2] += dArr[dBase + 2];
        morphAffectedVertexMask[vIdx] = 1;
      }
      const vSlot = morphPosArrays.length;
      morphDict[item.label] = vSlot;
      morphPosArrays.push(arr);
      morphNames.push(item.label);
      const pmxDef = pmxMorphs[item.origIndex];
      if (pmxDef) pmxDef.vertexMorphIndex = vSlot;
    }
    if (isStage) {
      for (let i = 0; i < pmxMorphs.length; i++) {
        const pm = pmxMorphs[i];
        if (pm.type !== 1 && !morphNames.includes(pm.name)) {
          morphNames.push(pm.name);
        }
      }
    }

    if (morphPosArrays.length > 0) {
      geometry.morphAttributes.position = morphPosArrays.map((arr, idx) => {
        const attr = new THREE.BufferAttribute(arr, 3);
        attr.name = Object.keys(morphDict)[idx] || morphNames[idx];
        return attr;
      });
    }
  }

  // 7. Display Frames (skip safely to reach RigidBodies & Joints)
  if (!isStage && r.offset + 4 <= buffer.byteLength) {
    try {
      const displayCount = r.readInt32();
      for (let d = 0; d < displayCount && r.offset < buffer.byteLength; d++) {
        r.readPMXText(encoding);
        r.readPMXText(encoding);
        if (r.offset + 5 > buffer.byteLength) break;
        r.readUint8(); // specialFlag
        const elemCount = r.readInt32();
        for (let e = 0; e < elemCount && r.offset < buffer.byteLength; e++) {
          const elemType = r.readUint8();
          if (elemType === 0) r.readIndex(boneIndexSize, true);
          else r.readIndex(morphIndexSize, true);
        }
      }
    } catch {
      r.offset = buffer.byteLength;
    }
  }

  // 8. RigidBodies (剛体) & 9. Joints (ジョイント)
  const pmxRigidBodies: PMXRigidBodyData[] = [];
  const pmxJoints: PMXJointData[] = [];
  const fFinite = (v: number, fb = 0) => (Number.isFinite(v) ? v : fb);

  if (!isStage && r.offset + 4 <= buffer.byteLength) {
    try {
      const rbCount = r.readInt32();
      if (rbCount > 0 && rbCount <= 4096) {
        for (let i = 0; i < rbCount && r.offset < buffer.byteLength; i++) {
          const name = r.readPMXText(encoding);
          const englishName = r.readPMXText(encoding);
          const boneIndex = r.readIndex(boneIndexSize, true);
          const group = r.readUint8() & 0x0f;
          const collisionMask = r.readUint16();
          const rawShape = r.readUint8();
          const shapeType: 0 | 1 | 2 = rawShape === 1 || rawShape === 2 ? rawShape : 0;
          const sx = Math.max(0.0005, fFinite(r.readFloat32(), 0.5)) * MMD_SCALE;
          const sy = Math.max(0.0005, fFinite(r.readFloat32(), 0.5)) * MMD_SCALE;
          const sz = Math.max(0.0005, fFinite(r.readFloat32(), 0.5)) * MMD_SCALE;
          const px = fFinite(r.readFloat32(), 0) * MMD_SCALE;
          const py = fFinite(r.readFloat32(), 0) * MMD_SCALE;
          const pz = -fFinite(r.readFloat32(), 0) * MMD_SCALE;
          const rx = -fFinite(r.readFloat32(), 0);
          const ry = -fFinite(r.readFloat32(), 0);
          const rz = fFinite(r.readFloat32(), 0);
          const mass = Math.max(0, fFinite(r.readFloat32(), 1));
          const linearDamping = THREE.MathUtils.clamp(fFinite(r.readFloat32(), 0.5), 0, 1);
          const angularDamping = THREE.MathUtils.clamp(fFinite(r.readFloat32(), 0.5), 0, 1);
          const restitution = THREE.MathUtils.clamp(fFinite(r.readFloat32(), 0), 0, 1);
          const friction = THREE.MathUtils.clamp(fFinite(r.readFloat32(), 0.5), 0, 2);
          const rawMode = r.readUint8();
          const physicsMode: 0 | 1 | 2 = rawMode === 1 || rawMode === 2 ? rawMode : 0;

          pmxRigidBodies.push({
            index: i,
            name: name || `RB_${i}`,
            englishName: englishName || '',
            boneIndex,
            group,
            collisionMask,
            shapeType,
            size: [sx, sy, sz],
            position: [px, py, pz],
            rotation: [rx, ry, rz],
            mass,
            linearDamping,
            angularDamping,
            restitution,
            friction,
            physicsMode,
          });
        }
      }

      if (r.offset + 4 <= buffer.byteLength) {
        const jointCount = r.readInt32();
        if (jointCount > 0 && jointCount <= 4096) {
          for (let j = 0; j < jointCount && r.offset < buffer.byteLength; j++) {
            const name = r.readPMXText(encoding);
            const englishName = r.readPMXText(encoding);
            const type = r.readUint8();
            const rigidBodyA = r.readIndex(rigidBodyIndexSize, true);
            const rigidBodyB = r.readIndex(rigidBodyIndexSize, true);
            const px = fFinite(r.readFloat32(), 0) * MMD_SCALE;
            const py = fFinite(r.readFloat32(), 0) * MMD_SCALE;
            const pz = -fFinite(r.readFloat32(), 0) * MMD_SCALE;
            const rx = -fFinite(r.readFloat32(), 0);
            const ry = -fFinite(r.readFloat32(), 0);
            const rz = fFinite(r.readFloat32(), 0);

            const lMinX = fFinite(r.readFloat32(), 0) * MMD_SCALE;
            const lMinY = fFinite(r.readFloat32(), 0) * MMD_SCALE;
            const lMinZ = fFinite(r.readFloat32(), 0) * MMD_SCALE;
            const lMaxX = fFinite(r.readFloat32(), 0) * MMD_SCALE;
            const lMaxY = fFinite(r.readFloat32(), 0) * MMD_SCALE;
            const lMaxZ = fFinite(r.readFloat32(), 0) * MMD_SCALE;

            const aMinX = fFinite(r.readFloat32(), 0);
            const aMinY = fFinite(r.readFloat32(), 0);
            const aMinZ = fFinite(r.readFloat32(), 0);
            const aMaxX = fFinite(r.readFloat32(), 0);
            const aMaxY = fFinite(r.readFloat32(), 0);
            const aMaxZ = fFinite(r.readFloat32(), 0);

            const lsx = fFinite(r.readFloat32(), 0);
            const lsy = fFinite(r.readFloat32(), 0);
            const lsz = fFinite(r.readFloat32(), 0);
            const asx = fFinite(r.readFloat32(), 0);
            const asy = fFinite(r.readFloat32(), 0);
            const asz = fFinite(r.readFloat32(), 0);

            pmxJoints.push({
              index: j,
              name: name || `Joint_${j}`,
              englishName: englishName || '',
              type,
              rigidBodyA,
              rigidBodyB,
              position: [px, py, pz],
              rotation: [rx, ry, rz],
              linearLowerLimit: [lMinX, lMinY, -lMaxZ],
              linearUpperLimit: [lMaxX, lMaxY, -lMinZ],
              angularLowerLimit: [-aMaxX, -aMaxY, aMinZ],
              angularUpperLimit: [-aMinX, -aMinY, aMaxZ],
              linearSpring: [lsx, lsy, lsz],
              angularSpring: [asx, asy, asz],
            });
          }
        }
      }
    } catch {
      // Truncated physics section: keep parsed entries safely
    }
  }

  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();

  const skinnedMesh = new THREE.SkinnedMesh(geometry, materials);
  skinnedMesh.castShadow = !isStage;
  skinnedMesh.receiveShadow = isStage;
  skinnedMesh.frustumCulled = false;
  if (morphPosArrays.length > 0) {
    skinnedMesh.morphTargetDictionary = morphDict;
    skinnedMesh.morphTargetInfluences = new Array(morphPosArrays.length).fill(0);
  }

  const root = new THREE.Group();
  root.name = modelNameEn || modelNameJp || fileName;
  rootBones.forEach((rb) => skinnedMesh.add(rb));
  skinnedMesh.updateMatrixWorld(true);

  const skeleton = new THREE.Skeleton(bones);
  skinnedMesh.bind(skeleton);
  root.add(skinnedMesh);

  // Align feet to y = 0 for character models; stages and stage props preserve original MMD elevation!
  const safeMinY = isFinite(minY) ? minY : 0;
  const height = isFinite(maxY - safeMinY) && maxY > safeMinY ? maxY - safeMinY : 1.65;
  const baseY = isStage ? 0 : -safeMinY;
  root.position.y = baseY;
  const anatomy = computeAnatomyFromBones(bones, worldPositions, safeMinY, height);

  const torsoLowerY = anatomy.kneeY - 0.05 * height;
  const torsoUpperY = anatomy.chestMaxY + 0.05 * height;
  const hasAnyMorph = morphPosArrays.length > 0;
  for (let m = 0; m < matRanges.length; m++) {
    const range = matRanges[m];
    const mat = materials[range.matIndex];
    let hasMorphDeform = false;
    let matMinY = Infinity;
    let matMaxY = -Infinity;
    const endIdx = Math.min(indices.length, range.start + range.count);
    for (let idxPos = range.start; idxPos < endIdx; idxPos++) {
      const vIdx = indices[idxPos];
      if (vIdx < vertexCount) {
        const vy = positions[vIdx * 3 + 1];
        if (vy < matMinY) matMinY = vy;
        if (vy > matMaxY) matMaxY = vy;
        if (!hasMorphDeform && hasAnyMorph && morphAffectedVertexMask[vIdx] === 1) {
          hasMorphDeform = true;
        }
      }
    }
    const hasValidVerts = isFinite(matMinY) && isFinite(matMaxY);
    mat.userData.hasMorphTargets = hasMorphDeform;
    mat.userData.inTorsoZone = hasValidVerts
      ? matMinY < torsoUpperY && matMaxY > torsoLowerY
      : false;
  }

  // Early-Z Occlusion Sort for characters; stages must keep original PMX material draw order (painter's order for alpha overlays)
  if (!isStage) {
    geometry.groups.sort((a, b) => {
      const matA = materials[a.materialIndex ?? 0];
      const matB = materials[b.materialIndex ?? 0];
      const tierA = matA.transparent ? 4 : matA.alphaTest > 0 ? 3 : matA.userData.isBodySkin ? 2 : matA.userData.isCloth ? 0 : 1;
      const tierB = matB.transparent ? 4 : matB.alphaTest > 0 ? 3 : matB.userData.isBodySkin ? 2 : matB.userData.isCloth ? 0 : 1;
      if (tierA !== tierB) return tierA - tierB;
      return (a.materialIndex ?? 0) - (b.materialIndex ?? 0);
    });
  }

  return {
    id: `pmx_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    name: translateMMDName((modelNameEn || modelNameJp || fileName).replace(/\.(pmx|pmd)$/i, ''), isStage ? 'Stage' : 'MMD Model'),
    source: 'pmx',
    root,
    skinnedMeshes: [skinnedMesh],
    bones,
    boneNames: bones.map((b) => b.name),
    morphNames,
    materialMetas,
    pmxMorphs,
    pmxRigidBodies: pmxRigidBodies.length > 0 ? pmxRigidBodies : undefined,
    pmxJoints: pmxJoints.length > 0 ? pmxJoints : undefined,
    parts: modelParts,
    iks,
    grants: validatedGrants,
    movableBones,
    vertexCount,
    triangleCount: Math.floor(indexCount / 3),
    materialCount,
    chestCenterY: anatomy.chestCenterY,
    hipCenterY: anatomy.hipCenterY,
    modelHeight: height,
    baseY,
    anatomy,
    originalMaterials,
  };
}

function parsePMD(
  buffer: ArrayBuffer,
  fileName: string,
  textureMap: Map<string, THREE.Texture>,
  uniforms: MMDShaderUniforms,
  options?: ParsePMXOptions
): LoadedMMDModel {
  const r = new BinaryReader(buffer);
  r.offset = 3; // "Pmd"
  r.readFloat32(); // version
  const modelName = r.readShiftJisFixed(20);
  r.readShiftJisFixed(256); // comment

  const vertexCount = r.readUint32();
  const positions = new Float32Array(vertexCount * 3);
  const normals = new Float32Array(vertexCount * 3);
  const uvs = new Float32Array(vertexCount * 2);
  const skinIndices = new Uint16Array(vertexCount * 4);
  const skinWeights = new Float32Array(vertexCount * 4);

  let minY = Infinity;
  let maxY = -Infinity;

  for (let i = 0; i < vertexCount; i++) {
    const rawPx = r.readFloat32() * MMD_SCALE;
    const rawPy = r.readFloat32() * MMD_SCALE;
    const rawPz = -r.readFloat32() * MMD_SCALE;
    const px = Number.isFinite(rawPx) ? rawPx : 0;
    const py = Number.isFinite(rawPy) ? rawPy : 0;
    const pz = Number.isFinite(rawPz) ? rawPz : 0;
    positions[i * 3] = px;
    positions[i * 3 + 1] = py;
    positions[i * 3 + 2] = pz;
    if (py < minY) minY = py;
    if (py > maxY) maxY = py;

    const rawNx = r.readFloat32();
    const rawNy = r.readFloat32();
    const rawNz = -r.readFloat32();
    const nLenSq = rawNx * rawNx + rawNy * rawNy + rawNz * rawNz;
    if (Number.isFinite(nLenSq) && nLenSq > 1e-8) {
      const invN = 1 / Math.sqrt(nLenSq);
      normals[i * 3] = rawNx * invN;
      normals[i * 3 + 1] = rawNy * invN;
      normals[i * 3 + 2] = rawNz * invN;
    } else {
      normals[i * 3] = 0;
      normals[i * 3 + 1] = 0;
      normals[i * 3 + 2] = 1;
    }
    const uVal = r.readFloat32();
    const vVal = r.readFloat32();
    uvs[i * 2] = Number.isFinite(uVal) ? uVal : 0;
    uvs[i * 2 + 1] = Number.isFinite(vVal) ? 1 - vVal : 0;

    const b0 = r.readUint16();
    const b1 = r.readUint16();
    const w0 = Math.max(0, Math.min(1, r.readUint8() / 100));
    r.readUint8(); // edge flag
    skinIndices[i * 4] = b0;
    skinIndices[i * 4 + 1] = b1;
    skinWeights[i * 4] = w0;
    skinWeights[i * 4 + 1] = 1 - w0;
  }

  const indexCount = r.readUint32();
  const indices = new Uint32Array(indexCount);
  for (let i = 0; i < indexCount; i += 3) {
    const i0 = r.readUint16();
    const i1 = r.readUint16();
    const i2 = r.readUint16();
    indices[i] = i0;
    indices[i + 1] = i2;
    indices[i + 2] = i1;
  }

  const materialCount = r.readUint32();
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  geometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geometry.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndices, 4));
  geometry.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinWeights, 4));
  geometry.setIndex(new THREE.BufferAttribute(indices, 1));

  const isStage = Boolean(options?.isStage);
  const stageUniforms = isStage ? (options?.stageUniforms ?? createStageShaderUniforms()) : null;
  const materials: THREE.Material[] = [];
  const materialMetas: PMXMaterialMeta[] = [];
  const modelParts: ModelPartInfo[] = [];
  const originalMaterials = new Map<THREE.Material, any>();
  const matRanges: { start: number; count: number; matIndex: number }[] = [];
  let faceOffset = 0;

  for (let m = 0; m < materialCount; m++) {
    const dr = r.readFloat32();
    const dg = r.readFloat32();
    const db = r.readFloat32();
    const da = r.readFloat32();
    const specPower = r.readFloat32();
    const sr = r.readFloat32();
    const sg = r.readFloat32();
    const sb = r.readFloat32();
    const ar = r.readFloat32();
    const ag = r.readFloat32();
    const ab = r.readFloat32();
    r.offset += 2; // toonIdx + edgeFlag
    const matFaceCount = r.readUint32();
    const rawTexField = r.readShiftJisFixed(20);
    let texFile = '';
    let sphereFile = '';
    let sphereMode: 0 | 1 | 2 = 0;
    for (const part of rawTexField.split('*')) {
      const low = part.trim().toLowerCase();
      if (low.endsWith('.spa')) {
        sphereFile = part.trim();
        sphereMode = 2;
      } else if (low.endsWith('.sph')) {
        sphereFile = part.trim();
        sphereMode = 1;
      } else if (part.trim()) {
        texFile = part.trim();
      }
    }
    const map = findTexture(texFile, textureMap);
    const sphereMap = findTexture(sphereFile, textureMap);
    const baseColor = isStage ? new THREE.Color(dr, dg, db) : map ? new THREE.Color(1, 1, 1) : new THREE.Color(dr, dg, db);

    const pmdHasSoftAlpha = Boolean(isStage && map && map.userData?.hasSoftAlpha);
    const pmdTransparent = da < 0.99 || pmdHasSoftAlpha;
    const pmdCutoutAlpha = pmdHasSoftAlpha
      ? 0.01
      : (map && map.userData?.hasAlpha !== false && da >= 0.99 ? 0.45 : 0.0);
    const rawMatName = texFile.replace(/\.[^.]+$/, '') || `Part ${m + 1}`;
    const englishMatName = translateMMDName(rawMatName, isStage ? 'Stage Part' : 'Outfit Part', m + 1);
    const category = classifyPartCategory(rawMatName, englishMatName);
    const needsDoubleSide =
      isStage || category === 'clothing' || category === 'hair' || category === 'accessory' || pmdTransparent || pmdCutoutAlpha > 0;
    const effSide = needsDoubleSide ? THREE.DoubleSide : THREE.FrontSide;

    const meta: PMXMaterialMeta = {
      index: m,
      name: rawMatName,
      diffuse: [dr, dg, db, da],
      specular: [sr, sg, sb],
      specularPower: Number.isFinite(specPower) ? specPower : 0,
      ambient: [ar, ag, ab],
      edgeColor: [0, 0, 0, 0],
      edgeSize: 0,
      sphereMode,
      hasTexture: Boolean(map),
      hasSphereMap: Boolean(sphereMap),
      isAutoLuminous: Number.isFinite(specPower) && specPower > 100,
      hasNeonHint: detectStageNeonHint(`${rawMatName} ${englishMatName} ${texFile}`),
      emissive: [0, 0, 0],
    };
    materialMetas.push(meta);

    const mat = isStage && stageUniforms
      ? createStageShaderMaterial(
          meta,
          map,
          sphereMap,
          pmdTransparent,
          pmdCutoutAlpha,
          effSide,
          stageUniforms
        )
      : createMMDShaderMaterial(
          baseColor,
          map,
          pmdTransparent,
          da,
          pmdCutoutAlpha,
          effSide,
          0.55,
          0.08,
          uniforms
        );
    let pmdMatRole: MaterialRole = 'accessory';
    if (!isStage) {
      pmdMatRole = classifyMaterialRole(rawMatName, englishMatName, meta);
      configureCharacterMaterialMeta(mat, pmdMatRole, meta, sphereMap);
      if (category === 'clothing') {
        mat.userData.isCloth = true;
        mat.polygonOffset = true;
        mat.polygonOffsetFactor = -1.5;
        mat.polygonOffsetUnits = -1.5;
      } else if (category === 'body' || category === 'face') {
        mat.userData.isBodySkin = true;
      }
    }

    if (isLiveScreenTexturePath(texFile)) {
      mat.userData.isLiveScreenBmp = true;
      mat.userData.originalScreenMap = map ?? null;
    }

    modelParts.push({
      id: `part_${m}`,
      materialIndex: m,
      meshIndex: 0,
      rawName: rawMatName,
      name: englishMatName,
      category: isStage ? 'accessory' : category,
      materialRole: pmdMatRole,
      visible: true,
    });

    originalMaterials.set(mat, {
      color: baseColor.clone(),
      map,
      emissive: new THREE.Color(0, 0, 0),
      transparent: pmdTransparent,
      opacity: da,
      alphaTest: pmdCutoutAlpha,
      side: effSide,
      roughness: 0.55,
      metalness: 0.08,
    });
    materials.push(mat);
    geometry.addGroup(faceOffset, matFaceCount, m);
    matRanges.push({ start: faceOffset, count: matFaceCount, matIndex: m });
    faceOffset += matFaceCount;
  }

  const boneCount = r.readUint16();
  const bones: THREE.Bone[] = [];
  const worldPositions: THREE.Vector3[] = [];
  const parentIndices: number[] = [];
  const movableBones = new Set<THREE.Bone>();

  for (let b = 0; b < boneCount; b++) {
    const name = r.readShiftJisFixed(20);
    const parentIdx = r.readInt16();
    r.readInt16(); // tail
    const boneType = r.readUint8();
    r.readInt16(); // ik
    const px = r.readFloat32() * MMD_SCALE;
    const py = r.readFloat32() * MMD_SCALE;
    const pz = -r.readFloat32() * MMD_SCALE;

    const bone = new THREE.Bone();
    bone.name = name || `Bone_${b}`;
    if (
      boneType === 1 ||
      boneType === 4 ||
      boneType === 5 ||
      /センター|腰|全ての親|グルーブ|ik|ｉｋ/i.test(bone.name)
    ) {
      movableBones.add(bone);
    }
    bones.push(bone);
    worldPositions.push(new THREE.Vector3(px, py, pz));
    parentIndices.push(parentIdx);
  }

  // Parse trailing PMD IK / Morph / Display / Toon blocks to reach RigidBodies & Joints
  const pmdRigidBodies: PMXRigidBodyData[] = [];
  const pmdJoints: PMXJointData[] = [];
  if (!isStage && r.offset + 2 <= buffer.byteLength) {
    try {
      const ikCount = r.readUint16();
      for (let i = 0; i < ikCount && r.offset + 11 <= buffer.byteLength; i++) {
        r.offset += 4;
        const cLen = r.readUint8();
        r.offset += 6 + cLen * 2;
      }
      if (r.offset + 2 <= buffer.byteLength) {
        const skinCount = r.readUint16();
        for (let s = 0; s < skinCount && r.offset + 25 <= buffer.byteLength; s++) {
          r.offset += 20;
          const svCount = r.readUint32();
          r.offset += 1 + svCount * 16;
        }
        if (r.offset + 1 <= buffer.byteLength) {
          const morphDispCount = r.readUint8();
          r.offset += morphDispCount * 2;
        }
        let boneDispNameCount = 0;
        if (r.offset + 1 <= buffer.byteLength) {
          boneDispNameCount = r.readUint8();
          r.offset += boneDispNameCount * 50;
        }
        if (r.offset + 4 <= buffer.byteLength) {
          const boneDispCount = r.readUint32();
          r.offset += boneDispCount * 3;
        }
        if (r.offset + 1 <= buffer.byteLength) {
          const enFlag = r.readUint8();
          if (enFlag === 1) {
            r.offset += 20 + 256 + boneCount * 20 + Math.max(0, skinCount - 1) * 20 + boneDispNameCount * 50;
          }
        }
        // Toon texture table (10 * 100 bytes)
        if (r.offset + 1000 <= buffer.byteLength) {
          r.offset += 1000;
        }
        // PMD RigidBodies
        if (r.offset + 4 <= buffer.byteLength) {
          const rbCount = r.readUint32();
          if (rbCount > 0 && rbCount <= 4096) {
            for (let i = 0; i < rbCount && r.offset + 83 <= buffer.byteLength; i++) {
              const name = r.readShiftJisFixed(20);
              const boneIndex = r.readInt16();
              const group = r.readUint8() & 0x0f;
              const collisionMask = r.readUint16();
              const rawShape = r.readUint8();
              const shapeType: 0 | 1 | 2 = rawShape === 1 || rawShape === 2 ? rawShape : 0;
              const sx = Math.max(0.0005, r.readFloat32() || 0.5) * MMD_SCALE;
              const sy = Math.max(0.0005, r.readFloat32() || 0.5) * MMD_SCALE;
              const sz = Math.max(0.0005, r.readFloat32() || 0.5) * MMD_SCALE;
              // PMD rigid body position is relative to linked bone (unlike PMX world rest pose)
              const relX = (r.readFloat32() || 0) * MMD_SCALE;
              const relY = (r.readFloat32() || 0) * MMD_SCALE;
              const relZ = -(r.readFloat32() || 0) * MMD_SCALE;
              const baseBPos =
                boneIndex >= 0 && boneIndex < worldPositions.length ? worldPositions[boneIndex] : null;
              const px = (baseBPos ? baseBPos.x : 0) + relX;
              const py = (baseBPos ? baseBPos.y : 0) + relY;
              const pz = (baseBPos ? baseBPos.z : 0) + relZ;
              const rx = -(r.readFloat32() || 0);
              const ry = -(r.readFloat32() || 0);
              const rz = r.readFloat32() || 0;
              const mass = Math.max(0, r.readFloat32() || 1);
              const linearDamping = THREE.MathUtils.clamp(r.readFloat32() || 0.5, 0, 1);
              const angularDamping = THREE.MathUtils.clamp(r.readFloat32() || 0.5, 0, 1);
              const restitution = THREE.MathUtils.clamp(r.readFloat32() || 0, 0, 1);
              const friction = THREE.MathUtils.clamp(r.readFloat32() || 0.5, 0, 2);
              const rawMode = r.readUint8();
              const physicsMode: 0 | 1 | 2 = rawMode === 1 || rawMode === 2 ? rawMode : 0;
              pmdRigidBodies.push({
                index: i,
                name: name || `RB_${i}`,
                englishName: '',
                boneIndex,
                group,
                collisionMask,
                shapeType,
                size: [sx, sy, sz],
                position: [px, py, pz],
                rotation: [rx, ry, rz],
                mass,
                linearDamping,
                angularDamping,
                restitution,
                friction,
                physicsMode,
              });
            }
          }
        }
        // PMD Joints
        if (r.offset + 4 <= buffer.byteLength) {
          const jCount = r.readUint32();
          if (jCount > 0 && jCount <= 4096) {
            for (let j = 0; j < jCount && r.offset + 124 <= buffer.byteLength; j++) {
              const name = r.readShiftJisFixed(20);
              const rigidBodyA = r.readUint32();
              const rigidBodyB = r.readUint32();
              const px = (r.readFloat32() || 0) * MMD_SCALE;
              const py = (r.readFloat32() || 0) * MMD_SCALE;
              const pz = -(r.readFloat32() || 0) * MMD_SCALE;
              const rx = -(r.readFloat32() || 0);
              const ry = -(r.readFloat32() || 0);
              const rz = r.readFloat32() || 0;
              const lxMin = (r.readFloat32() || 0) * MMD_SCALE;
              const lyMin = (r.readFloat32() || 0) * MMD_SCALE;
              const lzMin = (r.readFloat32() || 0) * MMD_SCALE;
              const lxMax = (r.readFloat32() || 0) * MMD_SCALE;
              const lyMax = (r.readFloat32() || 0) * MMD_SCALE;
              const lzMax = (r.readFloat32() || 0) * MMD_SCALE;
              const axMin = r.readFloat32() || 0;
              const ayMin = r.readFloat32() || 0;
              const azMin = r.readFloat32() || 0;
              const axMax = r.readFloat32() || 0;
              const ayMax = r.readFloat32() || 0;
              const azMax = r.readFloat32() || 0;
              const lsx = r.readFloat32() || 0;
              const lsy = r.readFloat32() || 0;
              const lsz = r.readFloat32() || 0;
              const asx = r.readFloat32() || 0;
              const asy = r.readFloat32() || 0;
              const asz = r.readFloat32() || 0;
              pmdJoints.push({
                index: j,
                name: name || `Joint_${j}`,
                englishName: '',
                type: 0,
                rigidBodyA,
                rigidBodyB,
                position: [px, py, pz],
                rotation: [rx, ry, rz],
                linearLowerLimit: [lxMin, lyMin, -lzMax],
                linearUpperLimit: [lxMax, lyMax, -lzMin],
                angularLowerLimit: [-axMax, -ayMax, azMin],
                angularUpperLimit: [-axMin, -ayMin, azMax],
                linearSpring: [lsx, lsy, lsz],
                angularSpring: [asx, asy, asz],
              });
            }
          }
        }
      }
    } catch {
      // Truncated PMD physics section ignored safely
    }
  }

  let upperChestIdx = -1;
  let upperBodyIdx = -1;
  let lowerBodyIdx = -1;
  let waistIdx = -1;

  for (let b = 0; b < boneCount; b++) {
    const bn = bones[b].name;
    if (/^上半身2$|upper_chest|spine2/i.test(bn)) {
      if (upperChestIdx < 0) upperChestIdx = b;
    } else if (/^上半身$|upper_body|spine$/i.test(bn)) {
      if (upperBodyIdx < 0) upperBodyIdx = b;
    } else if (/^下半身$|lower_body|lowerbody/i.test(bn)) {
      if (lowerBodyIdx < 0) lowerBodyIdx = b;
    } else if (/^腰$|pelvis|hips$/i.test(bn)) {
      if (waistIdx < 0) waistIdx = b;
    }
  }

  const breastTargetParent = upperChestIdx >= 0 ? upperChestIdx : upperBodyIdx;
  const gluteTargetParent = lowerBodyIdx >= 0 ? lowerBodyIdx : waistIdx;

  if (!isStage) {
    for (let b = 0; b < boneCount; b++) {
      const bn = bones[b].name;
      const isBr = isBreastBone(bn);
      const isGl = isGluteBone(bn);

      if (isBr || isGl) {
        movableBones.delete(bones[b]);
        const curParent = parentIndices[b];
        const targetParent = isBr ? breastTargetParent : gluteTargetParent;
        const isOrphaned =
          curParent < 0 ||
          curParent === 0 ||
          curParent === 1 ||
          (curParent >= 0 &&
            curParent < boneCount &&
            /全ての親|センター|グルーブ|root|center|groove|master|mother/i.test(bones[curParent].name));

        if (isOrphaned && targetParent >= 0 && targetParent !== b) {
          parentIndices[b] = targetParent;
        }
      }
    }
  }

  const rootBones: THREE.Bone[] = [];
  for (let b = 0; b < boneCount; b++) {
    const p = parentIndices[b];
    if (p >= 0 && p < boneCount && p !== b) {
      bones[p].add(bones[b]);
      bones[b].position.copy(worldPositions[b]).sub(worldPositions[p]);
    } else {
      rootBones.push(bones[b]);
      bones[b].position.copy(worldPositions[b]);
    }
  }

  if (bones.length === 0) {
    const fallbackRoot = new THREE.Bone();
    fallbackRoot.name = 'Root';
    bones.push(fallbackRoot);
    rootBones.push(fallbackRoot);
    worldPositions.push(new THREE.Vector3(0, 0, 0));
  }

  const safeBoneCount = bones.length;
  const skinIdxAttr = geometry.getAttribute('skinIndex') as THREE.BufferAttribute;
  const skinIdxArr = skinIdxAttr.array as Uint16Array;
  const maxBoneIdx = safeBoneCount - 1;
  let clampedAny = false;
  for (let i = 0; i < skinIdxArr.length; i++) {
    if (skinIdxArr[i] > maxBoneIdx) {
      skinIdxArr[i] = 0;
      clampedAny = true;
    }
  }
  if (clampedAny) skinIdxAttr.needsUpdate = true;

  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();

  const skinnedMesh = new THREE.SkinnedMesh(geometry, materials);
  skinnedMesh.castShadow = !isStage;
  skinnedMesh.receiveShadow = isStage;
  skinnedMesh.frustumCulled = false;

  const root = new THREE.Group();
  root.name = modelName || fileName;
  rootBones.forEach((rb) => skinnedMesh.add(rb));
  skinnedMesh.updateMatrixWorld(true);
  skinnedMesh.bind(new THREE.Skeleton(bones));
  root.add(skinnedMesh);

  const safeMinY = isFinite(minY) ? minY : 0;
  const height = isFinite(maxY - safeMinY) && maxY > safeMinY ? maxY - safeMinY : 1.65;
  const baseY = isStage ? 0 : -safeMinY;
  root.position.y = baseY;
  const anatomy = computeAnatomyFromBones(bones, worldPositions, safeMinY, height);

  const torsoLowerY = anatomy.kneeY - 0.05 * height;
  const torsoUpperY = anatomy.chestMaxY + 0.05 * height;
  for (let m = 0; m < matRanges.length; m++) {
    const range = matRanges[m];
    const mat = materials[range.matIndex];
    let matMinY = Infinity;
    let matMaxY = -Infinity;
    const endIdx = Math.min(indices.length, range.start + range.count);
    for (let idxPos = range.start; idxPos < endIdx; idxPos++) {
      const vIdx = indices[idxPos];
      if (vIdx < vertexCount) {
        const vy = positions[vIdx * 3 + 1];
        if (vy < matMinY) matMinY = vy;
        if (vy > matMaxY) matMaxY = vy;
      }
    }
    const hasValidVerts = isFinite(matMinY) && isFinite(matMaxY);
    mat.userData.hasMorphTargets = false;
    mat.userData.inTorsoZone = hasValidVerts
      ? matMinY < torsoUpperY && matMaxY > torsoLowerY
      : false;
  }

  if (!isStage) {
    geometry.groups.sort((a, b) => {
      const matA = materials[a.materialIndex ?? 0];
      const matB = materials[b.materialIndex ?? 0];
      const tierA = matA.transparent ? 4 : matA.alphaTest > 0 ? 3 : matA.userData.isBodySkin ? 2 : matA.userData.isCloth ? 0 : 1;
      const tierB = matB.transparent ? 4 : matB.alphaTest > 0 ? 3 : matB.userData.isBodySkin ? 2 : matB.userData.isCloth ? 0 : 1;
      if (tierA !== tierB) return tierA - tierB;
      return (a.materialIndex ?? 0) - (b.materialIndex ?? 0);
    });
  }

  return {
    id: `pmd_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    name: translateMMDName((modelName || fileName).replace(/\.pmd$/i, ''), isStage ? 'Stage' : 'MMD Model'),
    source: 'pmd',
    root,
    skinnedMeshes: [skinnedMesh],
    bones,
    boneNames: bones.map((b) => b.name),
    morphNames: [],
    materialMetas,
    pmxRigidBodies: pmdRigidBodies.length > 0 ? pmdRigidBodies : undefined,
    pmxJoints: pmdJoints.length > 0 ? pmdJoints : undefined,
    parts: modelParts,
    iks: [],
    grants: [],
    movableBones,
    vertexCount,
    triangleCount: Math.floor(indexCount / 3),
    materialCount,
    chestCenterY: anatomy.chestCenterY,
    hipCenterY: anatomy.hipCenterY,
    modelHeight: height,
    baseY,
    anatomy,
    originalMaterials,
  };
}

// Helper to merge multiple sculpted body parts into one unified SkinnedMesh
function buildPart(
  geo: THREE.BufferGeometry,
  matIndex: number,
  boneA: number,
  boneB: number,
  weightA: number,
  offsetX = 0,
  offsetY = 0,
  offsetZ = 0,
  rotX = 0,
  rotY = 0,
  rotZ = 0
) {
  const g = geo;
  const m = new THREE.Matrix4().compose(
    new THREE.Vector3(offsetX, offsetY, offsetZ),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(rotX, rotY, rotZ)),
    new THREE.Vector3(1, 1, 1)
  );
  g.applyMatrix4(m);

  const count = g.attributes.position.count;
  const sIdx = new Uint16Array(count * 4);
  const sWgt = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) {
    sIdx[i * 4] = boneA;
    sIdx[i * 4 + 1] = boneB;
    sWgt[i * 4] = weightA;
    sWgt[i * 4 + 1] = 1 - weightA;
  }
  return { g, matIndex, sIdx, sWgt };
}

function createAnimeFaceTexture(): {
  tex: THREE.CanvasTexture;
  redraw: (blink: number, gazeX: number, gazeY: number) => void;
} {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.generateMipmaps = false;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;

  let lastBlink = -1;
  let lastGazeX = 99;
  let lastGazeY = 99;
  let lastDrawMs = -1000;

  const redraw = (blinkRaw: number, gazeXRaw: number, gazeYRaw: number) => {
    const blink = Math.max(0, Math.min(1, blinkRaw));
    const gazeX = Math.max(-1, Math.min(1, gazeXRaw));
    const gazeY = Math.max(-1, Math.min(1, gazeYRaw));
    const snappingEdge =
      (blink <= 0.01 && lastBlink > 0.01) ||
      (blink >= 0.99 && lastBlink < 0.99);
    if (
      !snappingEdge &&
      Math.abs(blink - lastBlink) < 0.055 &&
      Math.abs(gazeX - lastGazeX) < 0.055 &&
      Math.abs(gazeY - lastGazeY) < 0.055
    ) {
      return;
    }
    const nowMs = performance.now();
    if (!snappingEdge && lastDrawMs >= 0 && nowMs - lastDrawMs < 55) {
      return;
    }
    lastDrawMs = nowMs;
    lastBlink = blink;
    lastGazeX = gazeX;
    lastGazeY = gazeY;

    ctx.fillStyle = '#ffe2d1';
    ctx.fillRect(0, 0, 256, 256);

    // Soft cheek blush
    const blushGradL = ctx.createRadialGradient(84, 152, 2, 84, 152, 22);
    blushGradL.addColorStop(0, 'rgba(244, 114, 130, 0.45)');
    blushGradL.addColorStop(1, 'rgba(244, 114, 130, 0)');
    ctx.fillStyle = blushGradL;
    ctx.fillRect(54, 128, 60, 48);

    const blushGradR = ctx.createRadialGradient(172, 152, 2, 172, 152, 22);
    blushGradR.addColorStop(0, 'rgba(244, 114, 130, 0.45)');
    blushGradR.addColorStop(1, 'rgba(244, 114, 130, 0)');
    ctx.fillStyle = blushGradR;
    ctx.fillRect(142, 128, 60, 48);

    // Eye whites + moving iris/pupil + smooth blinking eyelid
    const dx = -gazeX * 5.2;
    const dy = -gazeY * 4.0;
    const openScale = Math.max(0.06, 1 - blink * 0.94);

    for (const cx of [90, 166]) {
      ctx.save();
      ctx.beginPath();
      ctx.ellipse(cx, 126 + blink * 4.5, 16, 19 * openScale, 0, 0, Math.PI * 2);
      ctx.clip();

      // Sclera & dark lash frame
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(cx - 18, 105, 36, 44);

      // Iris shifted toward camera gaze
      const ix = cx + dx;
      const iy = 128 + dy;
      ctx.fillStyle = '#181a28';
      ctx.beginPath();
      ctx.ellipse(ix, iy - 1, 13, 17, 0, 0, Math.PI * 2);
      ctx.fill();

      const iris = ctx.createLinearGradient(ix, iy - 16, ix, iy + 16);
      iris.addColorStop(0, '#0ea5e9');
      iris.addColorStop(1, '#22d3ee');
      ctx.fillStyle = iris;
      ctx.beginPath();
      ctx.ellipse(ix, iy, 10.5, 13.5, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#090b12';
      ctx.beginPath();
      ctx.arc(ix, iy + 1, 4.8, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(ix - 3.8, iy - 6.5, 3.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(ix + 3.8, iy + 6, 1.9, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // Upper eyelash arc (drops smoothly on blink)
      const lidY = 109 + blink * 22;
      ctx.strokeStyle = '#181a28';
      ctx.lineWidth = 3.2 + blink * 1.4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(cx - 16, lidY + (1 - blink) * 7);
      ctx.quadraticCurveTo(cx, lidY - (1 - blink * 1.55) * 6, cx + 16, lidY + (1 - blink) * 7);
      ctx.stroke();
    }

    // Soft mouth
    ctx.strokeStyle = '#d97777';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(128, 166, 7, 0.15 * Math.PI, 0.85 * Math.PI);
    ctx.stroke();

    tex.needsUpdate = true;
  };

  redraw(0, 0, 0);
  return { tex, redraw };
}

// Built-In Studio MMD Character with dedicated Breast L/R & Glute/Ass L/R bones + sculpted silhouette
export function createStudioMMDCharacter(
  variant: 'aria_idol' | 'luna_cyber',
  uniforms: MMDShaderUniforms
): LoadedMMDModel {
  const isAria = variant === 'aria_idol';

  // Bone indices (standard MMD hierarchy with Lower Body + Foot IK chains)
  // 0: 全ての親, 1: センター, 2: グルーブ, 3: 腰, 4: 下半身
  // 5: 上半身, 6: 上半身2, 7: 首, 8: 頭
  // 9: 左胸 (Breast L), 10: 右胸 (Breast R)
  // 11: 左尻 (Ass L), 12: 右尻 (Ass R)
  // 13: 左腕, 14: 左ひじ, 15: 右腕, 16: 右ひじ
  // 17: 左足, 18: 左ひざ, 19: 左足首
  // 20: 右足, 21: 右ひざ, 22: 右足首
  // 23: 左足ＩＫ, 24: 右足ＩＫ
  const boneSpecs: [string, number, [number, number, number], boolean][] = [
    ['全ての親', -1, [0, 0, 0], true],
    ['センター', 0, [0, 0.88, 0], true],
    ['グルーブ', 1, [0, 0, 0], true],
    ['腰', 2, [0, 0, 0], true],
    ['下半身', 3, [0, -0.02, 0], false],
    ['上半身', 3, [0, 0.1, 0], false],
    ['上半身2', 5, [0, 0.18, 0], false],
    ['首', 6, [0, 0.2, 0], false],
    ['頭', 7, [0, 0.1, 0], false],
    ['左胸', 6, [0.068, 0.055, 0.055], false],
    ['右胸', 6, [-0.068, 0.055, 0.055], false],
    ['左尻', 4, [0.058, -0.004, -0.008], false],
    ['右尻', 4, [-0.058, -0.004, -0.008], false],
    ['左腕', 6, [0.16, 0.14, 0], false],
    ['左ひじ', 13, [0.22, 0, 0], false],
    ['右腕', 6, [-0.16, 0.14, 0], false],
    ['右ひじ', 15, [-0.22, 0, 0], false],
    ['左足', 4, [0.09, -0.06, 0], false],
    ['左ひざ', 17, [0, -0.38, 0], false],
    ['左足首', 18, [0, -0.38, 0], false],
    ['右足', 4, [-0.09, -0.06, 0], false],
    ['右ひざ', 20, [0, -0.38, 0], false],
    ['右足首', 21, [0, -0.38, 0], false],
    ['左足ＩＫ', 0, [0.09, 0.04, 0], true],
    ['右足ＩＫ', 0, [-0.09, 0.04, 0], true],
  ];

  const movableBones = new Set<THREE.Bone>();
  const bones: THREE.Bone[] = boneSpecs.map(([name, , pos, movable]) => {
    const b = new THREE.Bone();
    b.name = name;
    b.position.set(pos[0], pos[1], pos[2]);
    if (movable) movableBones.add(b);
    return b;
  });
  boneSpecs.forEach(([, parent], idx) => {
    if (parent >= 0) bones[parent].add(bones[idx]);
  });

  const iks: PMXIKData[] = [
    {
      target: 23, // 左足ＩＫ
      effector: 19, // 左足首
      iteration: 20,
      maxAngle: 1.5,
      links: [
        {
          index: 18, // 左ひざ
          limitation: new THREE.Vector3(1, 0, 0),
          rotationMin: new THREE.Vector3(0.01, 0, 0),
          rotationMax: new THREE.Vector3(2.7, 0, 0),
        },
        { index: 17 }, // 左足
      ],
    },
    {
      target: 24, // 右足ＩＫ
      effector: 22, // 右足首
      iteration: 20,
      maxAngle: 1.5,
      links: [
        {
          index: 21, // 右ひざ
          limitation: new THREE.Vector3(1, 0, 0),
          rotationMin: new THREE.Vector3(0.01, 0, 0),
          rotationMax: new THREE.Vector3(2.7, 0, 0),
        },
        { index: 20 }, // 右足
      ],
    },
  ];

  // Materials: 0 Body Skin, 1 Shirt / Top, 2 Skirt, 3 Hair, 4 Face, 5 Boots
  const { tex: faceTex, redraw: redrawFace } = createAnimeFaceTexture();
  const skinCol = new THREE.Color('#ffe0cf');
  const shirtCol = new THREE.Color(isAria ? '#1e2436' : '#0f172a');
  const skirtCol = new THREE.Color(isAria ? '#f43f5e' : '#06b6d4');
  const hairCol = new THREE.Color(isAria ? '#2e1e3d' : '#1b3554');
  const trimCol = new THREE.Color('#0f111a');

  const shirtMat = createMMDShaderMaterial(shirtCol, null, false, 1, 0, THREE.DoubleSide, 0.45, 0.15, uniforms);
  shirtMat.userData.isCloth = true;
  shirtMat.polygonOffset = true;
  shirtMat.polygonOffsetFactor = -1.5;
  shirtMat.polygonOffsetUnits = -1.5;

  const skirtMat = createMMDShaderMaterial(skirtCol, null, false, 1, 0, THREE.DoubleSide, 0.32, 0.35, uniforms);
  skirtMat.userData.isCloth = true;
  skirtMat.polygonOffset = true;
  skirtMat.polygonOffsetFactor = -1.5;
  skirtMat.polygonOffsetUnits = -1.5;

  const mats: THREE.Material[] = [
    createMMDShaderMaterial(skinCol, null, false, 1, 0, THREE.FrontSide, 0.65, 0.02, uniforms),
    shirtMat,
    skirtMat,
    createMMDShaderMaterial(hairCol, null, false, 1, 0, THREE.DoubleSide, 0.38, 0.1, uniforms),
    createMMDShaderMaterial(new THREE.Color(1, 1, 1), faceTex, false, 1, 0, THREE.FrontSide, 0.68, 0.0, uniforms),
    createMMDShaderMaterial(trimCol, null, false, 1, 0, THREE.FrontSide, 0.25, 0.4, uniforms),
  ];

  const builtinRoles: MaterialRole[] = ['skin', 'cloth', 'cloth', 'hair', 'face', 'metal'];
  const builtinNames = ['Body Skin', 'Shirt', 'Skirt', 'Hair', 'Face', 'Boots'];
  const builtinMetas: PMXMaterialMeta[] = mats.map((m, i) => {
    const std = m as THREE.MeshStandardMaterial;
    const c = std.color;
    return {
      index: i,
      name: builtinNames[i] ?? `Part ${i}`,
      diffuse: [c.r, c.g, c.b, 1],
      specular: [0.35, 0.35, 0.35],
      specularPower: i === 5 ? 45 : i === 3 ? 28 : 16,
      ambient: [c.r * 0.45, c.g * 0.45, c.b * 0.45],
      edgeColor: [0.12, 0.08, 0.14, 1],
      edgeSize: i === 4 ? 0.6 : 0.9,
      sphereMode: 0,
      hasTexture: Boolean(std.map),
      hasSphereMap: false,
      isAutoLuminous: false,
      hasNeonHint: false,
      emissive: [0, 0, 0],
    };
  });

  const originalMaterials = new Map<THREE.Material, any>();
  mats.forEach((mat, matIdx) => {
    const std = mat as THREE.MeshStandardMaterial;
    std.userData.hasMorphTargets = false;
    std.userData.inTorsoZone = matIdx === 0 || matIdx === 1 || matIdx === 2;
    configureCharacterMaterialMeta(std, builtinRoles[matIdx] ?? 'cloth', builtinMetas[matIdx], null);
    originalMaterials.set(mat, {
      color: std.color.clone(),
      map: std.map,
      emissive: new THREE.Color(0, 0, 0),
      transparent: false,
      opacity: 1,
      alphaTest: 0,
      side: std.side,
      roughness: std.roughness,
      metalness: std.metalness,
    });
  });

  // Sculpted Anatomical Base Body (0) + Removable Shirt (1) & Skirt (2) layers
  const parts = [
    // Inner Sculpted Body Skin (Pelvis, Glutes, Torso, Breasts) so removing Skirt or Shirt leaves clean anatomy
    buildPart(new THREE.CylinderGeometry(0.098, 0.128, 0.22, 20), 0, 4, 3, 0.85, 0, 0.90, 0),
    buildPart(new THREE.SphereGeometry(0.094, 20, 16), 0, 11, 4, 0.88, 0.068, 0.83, -0.048),
    buildPart(new THREE.SphereGeometry(0.094, 20, 16), 0, 12, 4, 0.88, -0.068, 0.83, -0.048),
    buildPart(new THREE.CylinderGeometry(0.128, 0.096, 0.26, 20), 0, 5, 6, 0.5, 0, 1.12, 0),
    buildPart(new THREE.SphereGeometry(0.080, 20, 16), 0, 9, 6, 0.85, 0.070, 1.19, 0.072),
    buildPart(new THREE.SphereGeometry(0.080, 20, 16), 0, 10, 6, 0.85, -0.070, 1.19, 0.072),

    // Removable Shirt / Top (Material 1) — identical bone weights so it moves smoothly with body
    buildPart(new THREE.CylinderGeometry(0.138, 0.105, 0.25, 20, 1, false), 1, 5, 6, 0.5, 0, 1.12, 0),
    buildPart(new THREE.SphereGeometry(0.086, 20, 16), 1, 9, 6, 0.85, 0.070, 1.19, 0.073),
    buildPart(new THREE.SphereGeometry(0.086, 20, 16), 1, 10, 6, 0.85, -0.070, 1.19, 0.073),
    buildPart(new THREE.TorusGeometry(0.095, 0.015, 10, 24), 1, 6, 5, 0.9, 0, 1.29, 0.01, Math.PI / 2, 0, 0),

    // Removable Skirt & Waist Belt (Material 2)
    buildPart(new THREE.CylinderGeometry(0.132, 0.146, 0.06, 22, 1, false), 2, 4, 3, 0.85, 0, 0.92, 0),
    buildPart(new THREE.CylinderGeometry(0.144, 0.205, 0.22, 24, 1, true), 2, 4, 11, 0.72, 0, 0.80, 0),

    // Neck & Head (Face UV mapped forward)
    buildPart(new THREE.CylinderGeometry(0.044, 0.052, 0.11, 14), 0, 7, 6, 0.85, 0, 1.38, 0),
    buildPart(new THREE.SphereGeometry(0.132, 24, 20), 4, 8, 7, 0.95, 0, 1.52, 0.01, 0, -Math.PI / 2, 0),

    // Stylized Hair Crown & Twin Tails (Material 3)
    buildPart(new THREE.SphereGeometry(0.142, 20, 16, 0, Math.PI * 2, 0, Math.PI * 0.62), 3, 8, 7, 0.96, 0, 1.54, -0.01, -0.22, 0, 0),
    buildPart(new THREE.ConeGeometry(0.055, 0.42, 14), 3, 8, 6, 0.82, 0.14, 1.38, -0.05, 0.15, 0, -0.25),
    buildPart(new THREE.ConeGeometry(0.055, 0.42, 14), 3, 8, 6, 0.82, -0.14, 1.38, -0.05, 0.15, 0, 0.25),

    // Left Arm + Forearm + Hand
    buildPart(new THREE.CylinderGeometry(0.042, 0.036, 0.23, 12), 0, 13, 14, 0.78, 0.26, 1.28, 0, 0, 0, Math.PI / 2),
    buildPart(new THREE.CylinderGeometry(0.034, 0.028, 0.22, 12), 0, 14, 13, 0.88, 0.48, 1.28, 0, 0, 0, Math.PI / 2),
    buildPart(new THREE.SphereGeometry(0.035, 12, 10), 0, 14, 13, 0.95, 0.60, 1.28, 0),

    // Right Arm + Forearm + Hand
    buildPart(new THREE.CylinderGeometry(0.042, 0.036, 0.23, 12), 0, 15, 16, 0.78, -0.26, 1.28, 0, 0, 0, Math.PI / 2),
    buildPart(new THREE.CylinderGeometry(0.034, 0.028, 0.22, 12), 0, 16, 15, 0.88, -0.48, 1.28, 0, 0, 0, Math.PI / 2),
    buildPart(new THREE.SphereGeometry(0.035, 12, 10), 0, 16, 15, 0.95, -0.60, 1.28, 0),

    // Left Leg (Thigh + Calf + Boot)
    buildPart(new THREE.CylinderGeometry(0.072, 0.052, 0.39, 16), 0, 17, 18, 0.75, 0.09, 0.61, 0),
    buildPart(new THREE.CylinderGeometry(0.050, 0.036, 0.38, 14), 5, 18, 17, 0.9, 0.09, 0.23, 0),
    buildPart(new THREE.BoxGeometry(0.082, 0.065, 0.16), 5, 19, 18, 0.95, 0.09, 0.035, 0.04),

    // Right Leg (Thigh + Calf + Boot)
    buildPart(new THREE.CylinderGeometry(0.072, 0.052, 0.39, 16), 0, 20, 21, 0.75, -0.09, 0.61, 0),
    buildPart(new THREE.CylinderGeometry(0.050, 0.036, 0.38, 14), 5, 21, 20, 0.9, -0.09, 0.23, 0),
    buildPart(new THREE.BoxGeometry(0.082, 0.065, 0.16), 5, 22, 21, 0.95, -0.09, 0.035, 0.04),
  ];

  // Early-Z Occlusion Sort: draw clothes (1,2) & hair/boots (3,5) BEFORE inner body skin (0) & face (4)
  // so hardware Z-culling drops covered torso/chest/glute pixels before shading them.
  const builtinDrawRank = (matIdx: number) =>
    matIdx === 1 || matIdx === 2 ? 0 : matIdx === 0 || matIdx === 4 ? 2 : 1;
  parts.sort((a, b) => {
    const ra = builtinDrawRank(a.matIndex);
    const rb = builtinDrawRank(b.matIndex);
    return ra !== rb ? ra - rb : a.matIndex - b.matIndex;
  });

  let totalVerts = 0;
  let totalIndices = 0;
  for (let i = 0; i < parts.length; i++) {
    const p = parts[i];
    totalVerts += p.g.attributes.position.count;
    totalIndices += p.g.index ? p.g.index.count : p.g.attributes.position.count;
  }

  const posArr = new Float32Array(totalVerts * 3);
  const normArr = new Float32Array(totalVerts * 3);
  const uvArr = new Float32Array(totalVerts * 2);
  const idxArr = new Uint16Array(totalVerts * 4);
  const wgtArr = new Float32Array(totalVerts * 4);
  const geoIdxArr =
    totalVerts > 65535 ? new Uint32Array(totalIndices) : new Uint16Array(totalIndices);

  const mergedGeo = new THREE.BufferGeometry();
  let vCursor = 0;
  let iCursor = 0;
  let groupMat = parts[0].matIndex;
  let groupStart = 0;

  for (let pi = 0; pi < parts.length; pi++) {
    const p = parts[pi];
    if (p.matIndex !== groupMat) {
      mergedGeo.addGroup(groupStart, iCursor - groupStart, groupMat);
      groupMat = p.matIndex;
      groupStart = iCursor;
    }

    const count = p.g.attributes.position.count;
    posArr.set(p.g.attributes.position.array as Float32Array, vCursor * 3);
    normArr.set(p.g.attributes.normal.array as Float32Array, vCursor * 3);
    if (p.g.attributes.uv) {
      uvArr.set(p.g.attributes.uv.array as Float32Array, vCursor * 2);
    }
    idxArr.set(p.sIdx, vCursor * 4);
    wgtArr.set(p.sWgt, vCursor * 4);

    const srcIndex = p.g.index;
    if (srcIndex) {
      const srcArr = srcIndex.array;
      for (let k = 0, kLen = srcArr.length; k < kLen; k++) {
        geoIdxArr[iCursor + k] = srcArr[k] + vCursor;
      }
      iCursor += srcArr.length;
    } else {
      for (let k = 0; k < count; k++) {
        geoIdxArr[iCursor + k] = vCursor + k;
      }
      iCursor += count;
    }

    vCursor += count;
    p.g.dispose();
  }
  mergedGeo.addGroup(groupStart, iCursor - groupStart, groupMat);

  mergedGeo.setIndex(new THREE.BufferAttribute(geoIdxArr, 1));
  mergedGeo.setAttribute('position', new THREE.BufferAttribute(posArr, 3));
  mergedGeo.setAttribute('normal', new THREE.BufferAttribute(normArr, 3));
  mergedGeo.setAttribute('uv', new THREE.BufferAttribute(uvArr, 2));
  mergedGeo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(idxArr, 4));
  mergedGeo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(wgtArr, 4));
  mergedGeo.computeBoundingBox();
  mergedGeo.computeBoundingSphere();

  const mesh = new THREE.SkinnedMesh(mergedGeo, mats);
  mesh.castShadow = true;
  mesh.receiveShadow = false;
  mesh.frustumCulled = false;

  mesh.add(bones[0]);
  mesh.updateMatrixWorld(true);
  mesh.bind(new THREE.Skeleton(bones));

  const root = new THREE.Group();
  root.name = isAria ? 'Aria (Studio Idol)' : 'Luna (Cyber Rig)';
  root.userData.updateProceduralFace = redrawFace;
  root.add(mesh);

  const modelParts: ModelPartInfo[] = [
    { id: 'part_1', materialIndex: 1, meshIndex: 0, rawName: 'シャツ', name: 'Shirt', category: 'clothing', materialRole: 'cloth', visible: true },
    { id: 'part_2', materialIndex: 2, meshIndex: 0, rawName: 'スカート', name: 'Skirt', category: 'clothing', materialRole: 'cloth', visible: true },
    { id: 'part_3', materialIndex: 3, meshIndex: 0, rawName: '髪', name: 'Hair', category: 'hair', materialRole: 'hair', visible: true },
    { id: 'part_5', materialIndex: 5, meshIndex: 0, rawName: 'ブーツ', name: 'Boots', category: 'clothing', materialRole: 'metal', visible: true },
    { id: 'part_0', materialIndex: 0, meshIndex: 0, rawName: '肌', name: 'Body Skin', category: 'body', materialRole: 'skin', visible: true },
    { id: 'part_4', materialIndex: 4, meshIndex: 0, rawName: '顔', name: 'Face', category: 'face', materialRole: 'face', visible: true },
  ];

  return {
    id: `builtin_${variant}_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
    name: root.name,
    source: 'builtin',
    root,
    skinnedMeshes: [mesh],
    bones,
    boneNames: bones.map((b) => b.name),
    morphNames: [],
    materialMetas: builtinMetas,
    parts: modelParts,
    iks,
    grants: [],
    movableBones,
    vertexCount: totalVerts,
    triangleCount: Math.floor(totalIndices / 3),
    materialCount: mats.length,
    chestCenterY: 1.19,
    hipCenterY: 0.84,
    modelHeight: 1.66,
    baseY: 0,
    anatomy: {
      minY: 0,
      chestCenterY: 1.19,
      chestMaxY: 1.29,
      chestCenterZ: 0.072,
      chestHalfX: 0.070,
      waistY: 1.00,
      hipCenterY: 0.83,
      hipCenterZ: -0.048,
      hipHalfX: 0.068,
      thighTopY: 0.81,
      kneeY: 0.42,
      thighHalfX: 0.090,
      thighCenterZ: 0.0,
    },
    originalMaterials,
  };
}
