import * as THREE from 'three';

function mergeGeometries(geos: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const nonIndexed = geos.map((g) => (g.index ? g.toNonIndexed() : g));
  let totalVerts = 0;
  for (const g of nonIndexed) {
    const pos = g.getAttribute('position');
    if (pos) totalVerts += pos.count;
  }

  const positions = new Float32Array(totalVerts * 3);
  const normals = new Float32Array(totalVerts * 3);
  const uvs = new Float32Array(totalVerts * 2);
  let offset = 0;

  for (let gi = 0; gi < nonIndexed.length; gi++) {
    const g = nonIndexed[gi];
    if (!g.getAttribute('normal')) {
      g.computeVertexNormals();
    }
    const pos = g.getAttribute('position') as THREE.BufferAttribute;
    const norm = g.getAttribute('normal') as THREE.BufferAttribute;
    const uv = g.getAttribute('uv') as THREE.BufferAttribute | undefined;
    for (let i = 0; i < pos.count; i++) {
      const dst3 = (offset + i) * 3;
      const dst2 = (offset + i) * 2;
      positions[dst3] = pos.getX(i);
      positions[dst3 + 1] = pos.getY(i);
      positions[dst3 + 2] = pos.getZ(i);
      if (norm) {
        normals[dst3] = norm.getX(i);
        normals[dst3 + 1] = norm.getY(i);
        normals[dst3 + 2] = norm.getZ(i);
      }
      if (uv) {
        uvs[dst2] = uv.getX(i);
        uvs[dst2 + 1] = uv.getY(i);
      }
    }
    offset += pos.count;
    if (g !== geos[gi]) {
      g.dispose();
    }
  }

  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  merged.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  merged.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  return merged;
}

function buildCurvedTube(
  points: THREE.Vector3[],
  radiusStart: number,
  radiusEnd: number,
  radialSegs = 14,
  uRepeat = 1.0,
  segsOverride?: number
): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(points);
  const segs = segsOverride ?? Math.max(18, points.length * 6);
  const frames = curve.computeFrenetFrames(segs, false);
  const pos: number[] = [];
  const norm: number[] = [];
  const uvArr: number[] = [];

  for (let i = 0; i < segs; i++) {
    const t0 = i / segs;
    const t1 = (i + 1) / segs;
    const c0 = curve.getPointAt(t0);
    const c1 = curve.getPointAt(t1);
    const r0 = THREE.MathUtils.lerp(radiusStart, radiusEnd, t0);
    const r1 = THREE.MathUtils.lerp(radiusStart, radiusEnd, t1);
    const n0 = frames.normals[i];
    const b0 = frames.binormals[i];
    const n1 = frames.normals[i + 1];
    const b1 = frames.binormals[i + 1];

    const u0 = t0 * uRepeat;
    const u1 = t1 * uRepeat;

    for (let s = 0; s < radialSegs; s++) {
      const vs0 = s / radialSegs;
      const vs1 = (s + 1) / radialSegs;
      const a0 = vs0 * Math.PI * 2;
      const a1 = vs1 * Math.PI * 2;
      const cos0 = Math.cos(a0);
      const sin0 = Math.sin(a0);
      const cos1 = Math.cos(a1);
      const sin1 = Math.sin(a1);

      const d00x = n0.x * cos0 + b0.x * sin0;
      const d00y = n0.y * cos0 + b0.y * sin0;
      const d00z = n0.z * cos0 + b0.z * sin0;

      const d01x = n0.x * cos1 + b0.x * sin1;
      const d01y = n0.y * cos1 + b0.y * sin1;
      const d01z = n0.z * cos1 + b0.z * sin1;

      const d10x = n1.x * cos0 + b1.x * sin0;
      const d10y = n1.y * cos0 + b1.y * sin0;
      const d10z = n1.z * cos0 + b1.z * sin0;

      const d11x = n1.x * cos1 + b1.x * sin1;
      const d11y = n1.y * cos1 + b1.y * sin1;
      const d11z = n1.z * cos1 + b1.z * sin1;

      const v00x = c0.x + d00x * r0;
      const v00y = c0.y + d00y * r0;
      const v00z = c0.z + d00z * r0;
      const v01x = c0.x + d01x * r0;
      const v01y = c0.y + d01y * r0;
      const v01z = c0.z + d01z * r0;
      const v10x = c1.x + d10x * r1;
      const v10y = c1.y + d10y * r1;
      const v10z = c1.z + d10z * r1;
      const v11x = c1.x + d11x * r1;
      const v11y = c1.y + d11y * r1;
      const v11z = c1.z + d11z * r1;

      pos.push(
        v00x, v00y, v00z,
        v10x, v10y, v10z,
        v11x, v11y, v11z,
        v00x, v00y, v00z,
        v11x, v11y, v11z,
        v01x, v01y, v01z
      );
      norm.push(
        d00x, d00y, d00z,
        d10x, d10y, d10z,
        d11x, d11y, d11z,
        d00x, d00y, d00z,
        d11x, d11y, d11z,
        d01x, d01y, d01z
      );
      uvArr.push(
        u0, vs0,
        u1, vs0,
        u1, vs1,
        u0, vs0,
        u1, vs1,
        u0, vs1
      );
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(norm, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvArr, 2));
  return geo;
}

export const ROAD_LAMP_HEAD_Z = 0.54;
export const ROAD_LAMP_BULB_Y = 2.12;

export interface OutlineOrbPath {
  points: THREE.Vector3[];
  closed: boolean;
  speedMul: number;
  sizeScale: number;
}

export interface RoadLampGeometries {
  postGeo: THREE.BufferGeometry;
  outlineGeo: THREE.BufferGeometry;
  outlineBloomGeo: THREE.BufferGeometry;
  bulbGeo: THREE.BufferGeometry;
  beamGeo: THREE.BufferGeometry;
  orbPaths: OutlineOrbPath[];
}

function sampleHorizontalRing(cx: number, cy: number, cz: number, radius: number, steps = 40): THREE.Vector3[] {
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i < steps; i++) {
    const a = (i / steps) * Math.PI * 2;
    pts.push(new THREE.Vector3(cx + Math.cos(a) * radius, cy, cz + Math.sin(a) * radius));
  }
  return pts;
}

/**
 * Smooth, high-segment architectural lantern lamp post (LatheGeometry stepped plinth,
 * gracefully arched gooseneck brass arm, sculpted dome shade, opal glass globe).
 */
export function buildRoadLampGeometries(): RoadLampGeometries {
  const postParts: THREE.BufferGeometry[] = [];
  const outlineParts: THREE.BufferGeometry[] = [];
  const outlineBloomParts: THREE.BufferGeometry[] = [];
  const orbPaths: OutlineOrbPath[] = [];

  // 1. Turned architectural pedestal base via smooth 28-segment LatheGeometry
  const baseProfile = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.185, 0.0),
    new THREE.Vector2(0.182, 0.025),
    new THREE.Vector2(0.155, 0.048),
    new THREE.Vector2(0.145, 0.072),
    new THREE.Vector2(0.115, 0.098),
    new THREE.Vector2(0.092, 0.145),
    new THREE.Vector2(0.078, 0.24),
    new THREE.Vector2(0.068, 0.285),
    new THREE.Vector2(0.078, 0.305),
    new THREE.Vector2(0.060, 0.325),
    new THREE.Vector2(0.042, 0.355),
    new THREE.Vector2(0.0, 0.355),
  ];
  postParts.push(new THREE.LatheGeometry(baseProfile, 28));

  // 2. Smooth tapered curved gooseneck pole (14 radial segs, 42 curve samples)
  const spinePts = [
    new THREE.Vector3(0, 0.32, 0),
    new THREE.Vector3(0, 1.05, 0),
    new THREE.Vector3(0, 1.88, 0.01),
    new THREE.Vector3(0, 2.28, 0.12),
    new THREE.Vector3(0, 2.46, 0.34),
    new THREE.Vector3(0, 2.40, ROAD_LAMP_HEAD_Z),
    new THREE.Vector3(0, 2.28, ROAD_LAMP_HEAD_Z),
  ];
  postParts.push(buildCurvedTube(spinePts, 0.036, 0.022, 14, 1.0, 42));

  // Turned decorative collar ring near arm transition
  const collarProfile = [
    new THREE.Vector2(0.030, 1.82),
    new THREE.Vector2(0.052, 1.85),
    new THREE.Vector2(0.056, 1.875),
    new THREE.Vector2(0.048, 1.90),
    new THREE.Vector2(0.028, 1.92),
  ];
  postParts.push(new THREE.LatheGeometry(collarProfile, 24));

  // 3. Sculpted dome parasol shade & brass finial sitting above opal glass globe
  const shadeProfile = [
    new THREE.Vector2(0.0, 2.34),
    new THREE.Vector2(0.036, 2.33),
    new THREE.Vector2(0.056, 2.295),
    new THREE.Vector2(0.115, 2.275),
    new THREE.Vector2(0.168, 2.235),
    new THREE.Vector2(0.196, 2.19),
    new THREE.Vector2(0.204, 2.178),
    new THREE.Vector2(0.190, 2.172),
    new THREE.Vector2(0.160, 2.198),
    new THREE.Vector2(0.088, 2.215),
    new THREE.Vector2(0.0, 2.215),
  ];
  const shadeGeo = new THREE.LatheGeometry(shadeProfile, 32);
  shadeGeo.translate(0, 0, ROAD_LAMP_HEAD_Z);
  postParts.push(shadeGeo);

  // Delicate brass finial cap underneath globe
  const finialProfile = [
    new THREE.Vector2(0.0, 1.93),
    new THREE.Vector2(0.018, 1.95),
    new THREE.Vector2(0.048, 1.98),
    new THREE.Vector2(0.056, 2.005),
    new THREE.Vector2(0.0, 2.005),
  ];
  const finialGeo = new THREE.LatheGeometry(finialProfile, 24);
  finialGeo.translate(0, 0, ROAD_LAMP_HEAD_Z);
  postParts.push(finialGeo);

  // 4. Delicate architectural glowing trim rings (thin satin halo, NOT loud plastic pipes)
  const addOutlineTorus = (
    radius: number,
    tube: number,
    radialSegs: number,
    tubularSegs: number,
    setup: (g: THREE.BufferGeometry) => void
  ) => {
    const core = new THREE.TorusGeometry(radius, tube, radialSegs, tubularSegs);
    setup(core);
    outlineParts.push(core);

    const bloom = new THREE.TorusGeometry(radius, tube * 2.5, radialSegs, tubularSegs);
    setup(bloom);
    outlineBloomParts.push(bloom);
  };

  addOutlineTorus(0.198, 0.006, 10, 36, (g) => {
    g.rotateX(Math.PI / 2);
    g.translate(0, 0.012, 0);
  });
  orbPaths.push({
    points: sampleHorizontalRing(0, 0.018, 0, 0.20, 36),
    closed: true,
    speedMul: 0.45,
    sizeScale: 0.72,
  });

  addOutlineTorus(0.198, 0.007, 10, 36, (g) => {
    g.rotateX(Math.PI / 2);
    g.translate(0, 2.176, ROAD_LAMP_HEAD_Z);
  });
  orbPaths.push({
    points: sampleHorizontalRing(0, 2.178, ROAD_LAMP_HEAD_Z, 0.20, 36),
    closed: true,
    speedMul: 0.65,
    sizeScale: 0.78,
  });

  // Subtle curved accent rib along the inner curve of the gooseneck arm
  const innerRibPts = spinePts.slice(2).map((p) => new THREE.Vector3(p.x, p.y - 0.025, p.z + 0.015));
  outlineParts.push(buildCurvedTube(innerRibPts, 0.0045, 0.004, 8, 1.4, 24));
  outlineBloomParts.push(buildCurvedTube(innerRibPts, 0.012, 0.011, 8, 1.4, 24));

  // 5. Smooth Blown Opal Glass Lantern Globe (ZERO faceted polygon cylinder!)
  const globeProfile = [
    new THREE.Vector2(0.0, 1.995),
    new THREE.Vector2(0.056, 2.008),
    new THREE.Vector2(0.105, 2.036),
    new THREE.Vector2(0.132, 2.088),
    new THREE.Vector2(0.134, 2.138),
    new THREE.Vector2(0.112, 2.182),
    new THREE.Vector2(0.064, 2.208),
    new THREE.Vector2(0.0, 2.212),
  ];
  const bulbOuter = new THREE.LatheGeometry(globeProfile, 30);
  bulbOuter.translate(0, 0, ROAD_LAMP_HEAD_Z);

  // 6. Smooth Soft Volumetric Light Cone
  const beamGeo = new THREE.CylinderGeometry(0.12, 1.24, 2.16, 40, 1, true);
  beamGeo.translate(0, 1.08, ROAD_LAMP_HEAD_Z);

  const postGeo = mergeGeometries(postParts);
  const outlineGeo = mergeGeometries(outlineParts);
  const outlineBloomGeo = mergeGeometries(outlineBloomParts);

  postParts.forEach((g) => g.dispose());
  outlineParts.forEach((g) => g.dispose());
  outlineBloomParts.forEach((g) => g.dispose());

  return { postGeo, outlineGeo, outlineBloomGeo, bulbGeo: bulbOuter, beamGeo, orbPaths };
}

export interface NeonBenchGeometries {
  frameGeo: THREE.BufferGeometry;
  cushionGeo: THREE.BufferGeometry;
  neonGeo: THREE.BufferGeometry;
  neonBloomGeo: THREE.BufferGeometry;
  orbPaths: OutlineOrbPath[];
}

function makeRoundedRectShape(w: number, h: number, r: number): THREE.Shape {
  const s = new THREE.Shape();
  const hw = w * 0.5;
  const hh = h * 0.5;
  const rad = Math.min(r, hw * 0.9, hh * 0.9);
  s.moveTo(-hw + rad, -hh);
  s.lineTo(hw - rad, -hh);
  s.quadraticCurveTo(hw, -hh, hw, -hh + rad);
  s.lineTo(hw, hh - rad);
  s.quadraticCurveTo(hw, hh, hw - rad, hh);
  s.lineTo(-hw + rad, hh);
  s.quadraticCurveTo(-hw, hh, -hw, hh - rad);
  s.lineTo(-hw, -hh + rad);
  s.quadraticCurveTo(-hw, -hh, -hw + rad, -hh);
  return s;
}

/**
 * Smooth luxury contemporary gallery bench (beveled rounded velvet cushions,
 * sculpted tubular brushed-brass legs & armrests, whisper-thin recessed under-glow).
 */
export function buildNeonBenchGeometries(): NeonBenchGeometries {
  const frameParts: THREE.BufferGeometry[] = [];
  const cushionParts: THREE.BufferGeometry[] = [];
  const neonParts: THREE.BufferGeometry[] = [];
  const neonBloomParts: THREE.BufferGeometry[] = [];
  const orbPaths: OutlineOrbPath[] = [];

  // Plush beveled seat cushion (continuous sculpted bolster, zero blocky slats!)
  const seatShape = makeRoundedRectShape(1.32, 0.48, 0.08);
  const seatGeo = new THREE.ExtrudeGeometry(seatShape, {
    depth: 0.09,
    bevelEnabled: true,
    bevelThickness: 0.036,
    bevelSize: 0.032,
    bevelSegments: 5,
    curveSegments: 16,
  });
  seatGeo.rotateX(-Math.PI / 2);
  seatGeo.translate(0, 0.355, 0.01);
  cushionParts.push(seatGeo);

  // Softly reclined rounded velvet backrest bolster
  const backShape = makeRoundedRectShape(1.26, 0.30, 0.11);
  const backGeo = new THREE.ExtrudeGeometry(backShape, {
    depth: 0.068,
    bevelEnabled: true,
    bevelThickness: 0.038,
    bevelSize: 0.030,
    bevelSegments: 5,
    curveSegments: 16,
  });
  backGeo.rotateX(-0.18);
  backGeo.translate(0, 0.67, -0.255);
  cushionParts.push(backGeo);

  // Sculpted tubular brass/anodized under-frame & tapered splayed legs
  const legPositions: [number, number, number, number][] = [
    [-0.56, 0.18, -0.06, -0.07],
    [-0.56, -0.18, -0.06, 0.08],
    [0.56, 0.18, 0.06, -0.07],
    [0.56, -0.18, 0.06, 0.08],
  ];
  for (const [lx, lz, tiltZ, tiltX] of legPositions) {
    const leg = new THREE.CylinderGeometry(0.020, 0.013, 0.365, 16);
    leg.rotateZ(tiltZ);
    leg.rotateX(tiltX);
    leg.translate(lx, 0.182, lz);
    frameParts.push(leg);

    const footCap = new THREE.CylinderGeometry(0.016, 0.018, 0.016, 16);
    footCap.translate(lx + tiltZ * 0.18, 0.008, lz - tiltX * 0.18);
    frameParts.push(footCap);
  }

  // Smooth curved side armrests wrapping gracefully from rear frame to front support
  for (const sx of [-1, 1]) {
    const armX = sx * 0.64;
    const armPts = [
      new THREE.Vector3(sx * 0.56, 0.34, 0.18),
      new THREE.Vector3(armX, 0.38, 0.17),
      new THREE.Vector3(armX, 0.535, 0.14),
      new THREE.Vector3(armX, 0.545, -0.18),
      new THREE.Vector3(sx * 0.56, 0.65, -0.24),
    ];
    frameParts.push(buildCurvedTube(armPts, 0.014, 0.014, 12, 1.0, 28));
  }

  // Sleek slim metal seat chassis apron under cushion
  const chassisShape = makeRoundedRectShape(1.24, 0.41, 0.05);
  const chassis = new THREE.ExtrudeGeometry(chassisShape, {
    depth: 0.028,
    bevelEnabled: true,
    bevelThickness: 0.008,
    bevelSize: 0.008,
    bevelSegments: 3,
    curveSegments: 12,
  });
  chassis.rotateX(-Math.PI / 2);
  chassis.translate(0, 0.312, 0.005);
  frameParts.push(chassis);

  // Subtle recessed LED strip hugging under front/rear apron
  const frontPts = [new THREE.Vector3(-0.56, 0.312, 0.215), new THREE.Vector3(0.56, 0.312, 0.215)];
  neonParts.push(buildCurvedTube(frontPts, 0.006, 0.006, 8, 1.6, 16));
  neonBloomParts.push(buildCurvedTube(frontPts, 0.018, 0.018, 8, 1.6, 16));
  orbPaths.push({
    points: frontPts,
    closed: false,
    speedMul: 0.48,
    sizeScale: 0.65,
  });

  const backPts = [new THREE.Vector3(-0.52, 0.312, -0.205), new THREE.Vector3(0.52, 0.312, -0.205)];
  neonParts.push(buildCurvedTube(backPts, 0.0055, 0.0055, 8, 1.4, 14));
  neonBloomParts.push(buildCurvedTube(backPts, 0.016, 0.016, 8, 1.4, 14));

  const frameGeo = mergeGeometries(frameParts);
  const cushionGeo = mergeGeometries(cushionParts);
  const neonGeo = mergeGeometries(neonParts);
  const neonBloomGeo = mergeGeometries(neonBloomParts);

  frameParts.forEach((g) => g.dispose());
  cushionParts.forEach((g) => g.dispose());
  neonParts.forEach((g) => g.dispose());
  neonBloomParts.forEach((g) => g.dispose());

  return { frameGeo, cushionGeo, neonGeo, neonBloomGeo, orbPaths };
}
