import * as THREE from 'three';

export interface NeuralTract {
  curve: THREE.CatmullRomCurve3;
  kind: 'intra' | 'callosal' | 'brainstem' | 'cerebellar' | 'limbic';
  colorHex: number;
  speed: number;
  phaseOffset: number;
}

export interface AnatomicalBrainAssets {
  root: THREE.Group;
  cortexGroup: THREE.Group;
  cortexMaterials: THREE.MeshPhysicalMaterial[];
  tracts: NeuralTract[];
  tractMaterials: THREE.LineBasicMaterial[];
  trunkMaterial: THREE.MeshStandardMaterial;
  shadowTexture: THREE.CanvasTexture;
  dispose: () => void;
}

function seededRandom(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

/**
 * Sinuous multi-octave ridge field mimicking real cerebral gyri (rounded crowns)
 * and deep folded sulci (crisp winding valleys).
 * Returns value in [0, 1] where 1 = raised gyrus crown, 0 = deep sulcus valley.
 */
function corticalFoldField(x: number, y: number, z: number): number {
  const wx = x + 0.22 * Math.sin(y * 3.5 + z * 2.8) + 0.09 * Math.cos(z * 5.4 - x * 2.4);
  const wy = y + 0.22 * Math.sin(z * 3.2 + x * 2.9) + 0.09 * Math.cos(x * 5.1 + y * 2.6);
  const wz = z + 0.22 * Math.sin(x * 3.4 - y * 3.0) + 0.09 * Math.cos(y * 5.3 + z * 2.3);

  const g1 = Math.sin(wx * 7.2 + 0.92 * Math.sin(wy * 4.5 + wz * 4.0));
  const g2 = Math.sin(wz * 6.8 + 0.92 * Math.cos(wx * 4.8 - wy * 3.8));
  const g3 = Math.sin((wx + wy * 0.85 - wz * 0.72) * 6.0 + 0.75 * Math.sin(wz * 4.2));

  const f1 = Math.sin(wx * 13.0 - wy * 7.8 + wz * 6.4);
  const f2 = Math.cos(wy * 12.2 + wz * 8.6 - wx * 5.6);

  // Narrow deep valleys, broad plush bulbous gyri
  const r1 = 1 - Math.pow(Math.abs(g1), 0.58);
  const r2 = 1 - Math.pow(Math.abs(g2), 0.58);
  const r3 = 1 - Math.pow(Math.abs(g3), 0.58);
  const base = 1 - r1 * 0.52 - r2 * 0.36 - r3 * 0.30;

  const fine = Math.abs(f1) * 0.5 + Math.abs(f2) * 0.5;
  const raw = base * 0.84 + fine * 0.22;

  return Math.max(0, Math.min(1, raw));
}

function buildHemisphereGeometry(side: -1 | 1): THREE.BufferGeometry {
  const geo = new THREE.SphereGeometry(1, 88, 66);
  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);

  // Deep sculpted contrast built specifically to pop cleanly on pure #FFFFFF
  const crownColor = new THREE.Color(0xc5daf2);
  const upperMidColor = new THREE.Color(0x88abcf);
  const sulcusColor = new THREE.Color(0x23456e);
  const fissureColor = new THREE.Color(0x0f2747);
  const tmpColor = new THREE.Color();

  for (let i = 0; i < pos.count; i += 1) {
    const ux = pos.getX(i);
    const uy = pos.getY(i);
    const uz = pos.getZ(i);

    let x = ux * 0.68;
    let y = uy * 0.92;
    let z = uz * 1.48;

    const isMedial = ux * side < 0;
    if (isMedial) {
      x *= 0.24;
    }

    const frontalFactor = Math.max(0, uz);
    const occipitalFactor = Math.max(0, -uz);
    x *= 1.0 - frontalFactor * 0.13 - occipitalFactor * 0.21;
    y *= 1.0 - frontalFactor * 0.08 - occipitalFactor * 0.18;

    if (uy > 0) {
      y *= 0.95 + 0.08 * Math.cos(uz * 1.15);
    } else {
      if (uz < -0.15) {
        y += Math.pow(Math.abs(uy), 1.2) * Math.min(1, (-uz - 0.15) * 1.25) * 0.44;
      } else {
        y *= 0.72;
      }
    }

    // Temporal lobe lateral/inferior bulge
    const temporalMask =
      Math.exp(-Math.pow((uz - 0.12) / 0.56, 2)) *
      Math.exp(-Math.pow((uy + 0.36) / 0.42, 2)) *
      (isMedial ? 0.08 : 1.0);
    x += side * temporalMask * 0.25;
    y -= temporalMask * 0.27;

    // Iconic diagonal Sylvian (lateral) fissure
    const sylvianLineY = -0.16 + 0.30 * (0.28 - uz);
    const sylvianDist = Math.abs(uy - sylvianLineY);
    const sylvianMask =
      isMedial || uz > 0.74 || uz < -0.54
        ? 0
        : Math.exp(-Math.pow(sylvianDist / 0.09, 2)) *
          Math.exp(-Math.pow((uz - 0.08) / 0.60, 2)) *
          Math.max(0, Math.abs(ux) - 0.32);

    // Central sulcus running across parietal crown
    const centralDist = Math.abs(uz - (0.08 - uy * 0.16));
    const centralMask =
      uy > 0.15 && !isMedial
        ? Math.exp(-Math.pow(centralDist / 0.07, 2)) * Math.min(1, (uy - 0.15) * 1.8) * 0.65
        : 0;

    const worldX = x + side * 0.24;
    const foldRaw = corticalFoldField(worldX * 1.28, y * 1.28, z * 1.18);
    // Pronounced sculptural relief so gyri ribbons read unmistakably in 3D
    const foldStrength = isMedial ? 0.042 : 0.128;
    const displacement = (foldRaw - 0.5) * foldStrength - sylvianMask * 0.135 - centralMask * 0.048;

    const len = Math.max(0.001, Math.hypot(ux, uy, uz));
    x += (ux / len) * displacement + side * 0.23;
    y += (uy / len) * displacement;
    z += (uz / len) * displacement;

    if (side === -1 && x > -0.024) x = -0.024;
    if (side === 1 && x < 0.024) x = 0.024;

    pos.setXYZ(i, x, y + 0.16, z);

    // Rich ambient-occlusion-like sulcus coloring
    const shade = Math.max(0, Math.min(1, foldRaw - sylvianMask * 0.72 - centralMask * 0.38));
    if (shade > 0.58) {
      tmpColor.lerpColors(upperMidColor, crownColor, (shade - 0.58) / 0.42);
    } else if (shade > 0.28) {
      tmpColor.lerpColors(sulcusColor, upperMidColor, (shade - 0.28) / 0.30);
    } else {
      tmpColor.lerpColors(fissureColor, sulcusColor, shade / 0.28);
    }
    if (sylvianMask > 0.2 || isMedial) {
      const darkMix = isMedial ? 0.42 : Math.min(0.75, sylvianMask * 0.72);
      tmpColor.lerp(fissureColor, darkMix);
    }

    colors[i * 3] = tmpColor.r;
    colors[i * 3 + 1] = tmpColor.g;
    colors[i * 3 + 2] = tmpColor.b;
  }

  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  return geo;
}

function buildCerebellumLobe(side: -1 | 1): THREE.BufferGeometry {
  const geo = new THREE.SphereGeometry(0.46, 46, 36);
  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);

  const crown = new THREE.Color(0xbad0ea);
  const groove = new THREE.Color(0x2a4569);
  const tmp = new THREE.Color();

  for (let i = 0; i < pos.count; i += 1) {
    const ux = pos.getX(i) / 0.46;
    const uy = pos.getY(i) / 0.46;
    const uz = pos.getZ(i) / 0.46;

    const folia = 0.5 + 0.5 * Math.sin(uy * 30.0 + Math.sin(ux * 3.8 + uz * 2.8) * 1.15);
    const disp = (folia - 0.5) * 0.042;

    const x = ux * 0.48 + side * 0.33 + ux * disp;
    const y = uy * 0.34 - 0.62 + uy * disp;
    const z = uz * 0.44 - 0.80 + uz * disp;
    pos.setXYZ(i, x, y, z);

    tmp.lerpColors(groove, crown, Math.pow(folia, 0.75));
    colors[i * 3] = tmp.r;
    colors[i * 3 + 1] = tmp.g;
    colors[i * 3 + 2] = tmp.b;
  }

  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  return geo;
}

function buildBrainstemGeometry(): THREE.BufferGeometry {
  const stemCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.02, -0.05),
    new THREE.Vector3(0, -0.34, -0.22),
    new THREE.Vector3(0, -0.78, -0.34),
    new THREE.Vector3(0, -1.28, -0.46),
    new THREE.Vector3(0, -1.62, -0.52),
  ]);

  const tubularSegments = 36;
  const radialSegments = 20;
  const geo = new THREE.TubeGeometry(stemCurve, tubularSegments, 0.16, radialSegments, false);
  const pos = geo.attributes.position;
  const center = new THREE.Vector3();
  const v = new THREE.Vector3();

  for (let i = 0; i <= tubularSegments; i += 1) {
    const t = i / tubularSegments;
    stemCurve.getPointAt(t, center);
    const pons = Math.exp(-Math.pow((t - 0.28) / 0.16, 2)) * 0.45;
    const scaleXZ = 1.08 - t * 0.42 + pons;
    for (let j = 0; j <= radialSegments; j += 1) {
      const idx = i * (radialSegments + 1) + j;
      v.fromBufferAttribute(pos, idx).sub(center);
      if (v.z > 0) v.z *= 1 + pons * 0.55;
      v.x *= scaleXZ;
      v.z *= scaleXZ;
      v.add(center);
      pos.setXYZ(idx, v.x, v.y, v.z);
    }
  }

  geo.computeVertexNormals();
  return geo;
}

function buildCorpusCallosumGeometry(): THREE.BufferGeometry {
  const arch = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.34, 0.24, 0.48),
    new THREE.Vector3(-0.18, 0.42, 0.18),
    new THREE.Vector3(0, 0.47, -0.05),
    new THREE.Vector3(0.18, 0.42, 0.18),
    new THREE.Vector3(0.34, 0.24, 0.48),
  ]);
  return new THREE.TubeGeometry(arch, 28, 0.085, 14, false);
}

function buildNeuralTracts(): NeuralTract[] {
  const rand = seededRandom(8841);
  const tracts: NeuralTract[] = [];

  const sampleInHemisphere = (side: -1 | 1): THREE.Vector3 => {
    const theta = rand() * Math.PI * 2;
    const phi = Math.acos(2 * rand() - 1);
    const r = 0.34 + Math.pow(rand(), 0.7) * 0.48;
    const x = side * (0.20 + Math.abs(Math.sin(phi) * Math.cos(theta)) * 0.52 * r);
    const y = 0.16 + Math.cos(phi) * 0.70 * r;
    const z = Math.sin(phi) * Math.sin(theta) * 1.15 * r;
    return new THREE.Vector3(x, y, z);
  };

  for (const side of [-1, 1] as const) {
    for (let i = 0; i < 16; i += 1) {
      const p0 = sampleInHemisphere(side);
      const p3 = sampleInHemisphere(side);
      p0.z = 0.38 + rand() * 0.88;
      p3.z = -0.38 - rand() * 0.84;
      const mid1 = new THREE.Vector3(
        side * (0.30 + rand() * 0.34),
        0.18 + (p0.y + p3.y) * 0.35 + (rand() - 0.5) * 0.35,
        p0.z * 0.4 + p3.z * 0.15
      );
      const mid2 = new THREE.Vector3(
        side * (0.28 + rand() * 0.36),
        0.16 + (p0.y + p3.y) * 0.35 + (rand() - 0.5) * 0.35,
        p3.z * 0.4 + p0.z * 0.15
      );
      tracts.push({
        curve: new THREE.CatmullRomCurve3([p0, mid1, mid2, p3]),
        kind: 'intra',
        colorHex: i % 3 === 0 ? 0x0284c7 : i % 3 === 1 ? 0x0f766e : 0x1d4ed8,
        speed: 0.24 + rand() * 0.22,
        phaseOffset: rand(),
      });
    }
  }

  for (let i = 0; i < 20; i += 1) {
    const zSpan = -0.68 + (i / 19) * 1.48;
    const archH = 0.36 + rand() * 0.46;
    const spanX = 0.56 + rand() * 0.24;
    const yEdge = 0.04 + rand() * 0.56;
    tracts.push({
      curve: new THREE.CatmullRomCurve3([
        new THREE.Vector3(-spanX, yEdge, zSpan + (rand() - 0.5) * 0.25),
        new THREE.Vector3(-spanX * 0.38, archH, zSpan * 0.85),
        new THREE.Vector3(0, archH + 0.1, zSpan * 0.8),
        new THREE.Vector3(spanX * 0.38, archH, zSpan * 0.85),
        new THREE.Vector3(spanX, yEdge, zSpan + (rand() - 0.5) * 0.25),
      ]),
      kind: 'callosal',
      colorHex: i % 2 === 0 ? 0x0284c7 : 0x1d4ed8,
      speed: 0.32 + rand() * 0.22,
      phaseOffset: rand(),
    });
  }

  for (const side of [-1, 1] as const) {
    for (let i = 0; i < 8; i += 1) {
      const topZ = -0.4 + rand() * 1.05;
      const topX = side * (0.34 + rand() * 0.32);
      const topY = 0.55 + rand() * 0.32;
      tracts.push({
        curve: new THREE.CatmullRomCurve3([
          new THREE.Vector3(topX, topY, topZ),
          new THREE.Vector3(side * (0.18 + rand() * 0.14), 0.16, topZ * 0.35 - 0.04),
          new THREE.Vector3(side * 0.09, -0.35, -0.22 + (rand() - 0.5) * 0.08),
          new THREE.Vector3(side * 0.05, -0.92, -0.38 + (rand() - 0.5) * 0.06),
          new THREE.Vector3(side * 0.03, -1.55, -0.50),
        ]),
        kind: 'brainstem',
        colorHex: 0x0369a1,
        speed: 0.26 + rand() * 0.18,
        phaseOffset: rand(),
      });
    }
  }

  for (const side of [-1, 1] as const) {
    for (let i = 0; i < 6; i += 1) {
      tracts.push({
        curve: new THREE.CatmullRomCurve3([
          new THREE.Vector3(side * (0.28 + rand() * 0.26), -0.68 + (rand() - 0.5) * 0.18, -0.86 + (rand() - 0.5) * 0.18),
          new THREE.Vector3(side * 0.20, -0.32, -0.52),
          new THREE.Vector3(side * 0.38, 0.18, -0.48 - rand() * 0.48),
          new THREE.Vector3(side * (0.26 + rand() * 0.32), 0.42, 0.15 + rand() * 0.58),
        ]),
        kind: 'cerebellar',
        colorHex: 0x0d9488,
        speed: 0.22 + rand() * 0.2,
        phaseOffset: rand(),
      });
    }
  }

  for (let i = 0; i < 8; i += 1) {
    const side = i % 2 === 0 ? -1 : 1;
    tracts.push({
      curve: new THREE.CatmullRomCurve3([
        new THREE.Vector3(side * 0.18, 0.12, 0.42),
        new THREE.Vector3(side * 0.26, 0.38, 0.05),
        new THREE.Vector3(side * 0.22, 0.24, -0.38),
        new THREE.Vector3(side * 0.16, -0.05, -0.18),
        new THREE.Vector3(side * 0.18, 0.12, 0.42),
      ]),
      kind: 'limbic',
      colorHex: 0x0284c7,
      speed: 0.36 + rand() * 0.22,
      phaseOffset: rand(),
    });
  }

  return tracts;
}

function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(size / 2, size / 2, 10, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(15, 23, 42, 0.20)');
  grad.addColorStop(0.45, 'rgba(30, 58, 138, 0.08)');
  grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function buildAnatomicalBrain(): AnatomicalBrainAssets {
  const root = new THREE.Group();
  const cortexGroup = new THREE.Group();
  root.add(cortexGroup);

  const geometriesToDispose: THREE.BufferGeometry[] = [];
  const materialsToDispose: THREE.Material[] = [];

  // Translucent sculpted porcelain-slate cortex with depthWrite:false so ALL internal neural flows shine brightly through
  const cortexMat = new THREE.MeshPhysicalMaterial({
    vertexColors: true,
    roughness: 0.34,
    metalness: 0.08,
    clearcoat: 0.55,
    clearcoatRoughness: 0.22,
    transparent: true,
    opacity: 0.52,
    depthWrite: false,
    envMapIntensity: 0.32,
  });
  materialsToDispose.push(cortexMat);

  const leftGeo = buildHemisphereGeometry(-1);
  const rightGeo = buildHemisphereGeometry(1);
  geometriesToDispose.push(leftGeo, rightGeo);

  cortexGroup.add(new THREE.Mesh(leftGeo, cortexMat), new THREE.Mesh(rightGeo, cortexMat));

  // Glowing deep neural core hub
  const coreGeo = new THREE.IcosahedronGeometry(0.22, 2);
  const coreMat = new THREE.MeshPhysicalMaterial({
    color: 0x0284c7,
    emissive: 0x0369a1,
    emissiveIntensity: 0.75,
    roughness: 0.2,
    metalness: 0.15,
    transparent: true,
    opacity: 0.65,
  });
  geometriesToDispose.push(coreGeo);
  materialsToDispose.push(coreMat);
  const coreMesh = new THREE.Mesh(coreGeo, coreMat);
  coreMesh.position.set(0, 0.14, 0.02);
  cortexGroup.add(coreMesh);

  // Cerebellum (dual striated lobes)
  const cerebellumMat = new THREE.MeshPhysicalMaterial({
    vertexColors: true,
    roughness: 0.48,
    metalness: 0.05,
    clearcoat: 0.28,
    transparent: true,
    opacity: 0.88,
    depthWrite: true,
    envMapIntensity: 0.55,
  });
  materialsToDispose.push(cerebellumMat);

  const leftCbGeo = buildCerebellumLobe(-1);
  const rightCbGeo = buildCerebellumLobe(1);
  geometriesToDispose.push(leftCbGeo, rightCbGeo);
  cortexGroup.add(new THREE.Mesh(leftCbGeo, cerebellumMat), new THREE.Mesh(rightCbGeo, cerebellumMat));

  // Brainstem (pons + medulla)
  const stemGeo = buildBrainstemGeometry();
  const stemMat = new THREE.MeshPhysicalMaterial({
    color: 0x6f92b8,
    roughness: 0.44,
    metalness: 0.05,
    clearcoat: 0.3,
    transparent: true,
    opacity: 0.58,
    depthWrite: false,
    envMapIntensity: 0.35,
  });
  geometriesToDispose.push(stemGeo);
  materialsToDispose.push(stemMat);
  cortexGroup.add(new THREE.Mesh(stemGeo, stemMat));

  // Corpus callosum bridge inside center
  const ccGeo = buildCorpusCallosumGeometry();
  const ccMat = new THREE.MeshPhysicalMaterial({
    color: 0x3b82f6,
    emissive: 0x0284c7,
    emissiveIntensity: 0.35,
    roughness: 0.28,
    metalness: 0.1,
    transparent: true,
    opacity: 0.78,
  });
  geometriesToDispose.push(ccGeo);
  materialsToDispose.push(ccMat);
  cortexGroup.add(new THREE.Mesh(ccGeo, ccMat));

  // Real continuous 3D white-matter neural fiber tracts
  const tracts = buildNeuralTracts();
  const tractMaterials: THREE.LineBasicMaterial[] = [];
  const trunkMaterial = new THREE.MeshStandardMaterial({
    color: 0x0284c7,
    emissive: 0x0369a1,
    emissiveIntensity: 0.65,
    roughness: 0.22,
    metalness: 0.2,
    transparent: true,
    opacity: 0.78,
  });
  materialsToDispose.push(trunkMaterial);

  const fiberGroup = new THREE.Group();
  root.add(fiberGroup);

  tracts.forEach((tract, idx) => {
    const pts = tract.curve.getPoints(36);
    const lineGeo = new THREE.BufferGeometry().setFromPoints(pts);
    geometriesToDispose.push(lineGeo);

    const lineMat = new THREE.LineBasicMaterial({
      color: tract.colorHex,
      transparent: true,
      opacity: tract.kind === 'callosal' ? 0.82 : tract.kind === 'brainstem' ? 0.78 : 0.62,
    });
    tractMaterials.push(lineMat);
    materialsToDispose.push(lineMat);
    fiberGroup.add(new THREE.Line(lineGeo, lineMat));

    // Volumetric glowing fiber bundles running visibly inside the translucent brain
    if (idx % 2 === 0) {
      const tubeGeo = new THREE.TubeGeometry(tract.curve, 24, 0.012, 6, false);
      geometriesToDispose.push(tubeGeo);
      fiberGroup.add(new THREE.Mesh(tubeGeo, trunkMaterial));
    }
  });

  // Soft studio contact shadow underneath brainstem
  const shadowTexture = createContactShadowTexture();
  const shadowGeo = new THREE.PlaneGeometry(5.6, 5.2);
  const shadowMat = new THREE.MeshBasicMaterial({
    map: shadowTexture,
    transparent: true,
    depthWrite: false,
    opacity: 0.9,
  });
  geometriesToDispose.push(shadowGeo);
  materialsToDispose.push(shadowMat);
  const shadowPlane = new THREE.Mesh(shadowGeo, shadowMat);
  shadowPlane.rotation.x = -Math.PI / 2;
  shadowPlane.position.y = -1.96;
  root.add(shadowPlane);

  const dispose = () => {
    geometriesToDispose.forEach((g) => g.dispose());
    materialsToDispose.forEach((m) => m.dispose());
    shadowTexture.dispose();
  };

  return {
    root,
    cortexGroup,
    cortexMaterials: [cortexMat, cerebellumMat, stemMat, ccMat, coreMat],
    tracts,
    tractMaterials,
    trunkMaterial,
    shadowTexture,
    dispose,
  };
}
