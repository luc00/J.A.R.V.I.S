import * as THREE from 'three';
import { STLExporter } from 'three/examples/jsm/exporters/STLExporter.js';
import type { CadPartSpec, CadPrimitiveType, CadSpec } from '../types/ada';

const VALID_TYPES = new Set<CadPrimitiveType>([
  'box',
  'cylinder',
  'cone',
  'sphere',
  'torus',
  'hex',
  'ring',
  'capsule',
]);

export const DEFAULT_CAD_SPEC: CadSpec = {
  name: 'Hex Flange Bolt M12',
  description: 'Parametric hex-head flange bolt with threaded shank visual bands and chamfered tip.',
  units: 'mm',
  version: 1,
  updatedAt: new Date(0).toISOString(),
  notes: 'Generated locally as starter CAD geometry. Use Generate or Iterate to create custom assemblies via Gemini.',
  parts: [
    {
      id: 'flange',
      name: 'Washer Flange',
      type: 'cylinder',
      dimensions: [26, 26, 2.6],
      position: [0, 12.2, 0],
      rotation: [0, 0, 0],
      color: '#22d3ee',
      metalness: 0.78,
      roughness: 0.25,
    },
    {
      id: 'head',
      name: 'Hex Head',
      type: 'hex',
      dimensions: [20, 20, 8.5],
      position: [0, 17.5, 0],
      rotation: [0, 0, 0],
      color: '#06b6d4',
      metalness: 0.82,
      roughness: 0.22,
    },
    {
      id: 'shank',
      name: 'Shaft',
      type: 'cylinder',
      dimensions: [12, 12, 34],
      position: [0, -6, 0],
      rotation: [0, 0, 0],
      color: '#38bdf8',
      metalness: 0.85,
      roughness: 0.28,
    },
    {
      id: 'thread_1',
      name: 'Thread Ring 1',
      type: 'torus',
      dimensions: [12.4, 1.1, 16],
      position: [0, -10, 0],
      rotation: [90, 0, 0],
      color: '#0e7490',
      metalness: 0.85,
      roughness: 0.3,
    },
    {
      id: 'thread_2',
      name: 'Thread Ring 2',
      type: 'torus',
      dimensions: [12.4, 1.1, 16],
      position: [0, -13.5, 0],
      rotation: [90, 0, 0],
      color: '#0e7490',
      metalness: 0.85,
      roughness: 0.3,
    },
    {
      id: 'thread_3',
      name: 'Thread Ring 3',
      type: 'torus',
      dimensions: [12.4, 1.1, 16],
      position: [0, -17, 0],
      rotation: [90, 0, 0],
      color: '#0e7490',
      metalness: 0.85,
      roughness: 0.3,
    },
    {
      id: 'thread_4',
      name: 'Thread Ring 4',
      type: 'torus',
      dimensions: [12.4, 1.1, 16],
      position: [0, -20.5, 0],
      rotation: [90, 0, 0],
      color: '#0e7490',
      metalness: 0.85,
      roughness: 0.3,
    },
    {
      id: 'tip',
      name: 'Chamfer Tip',
      type: 'cone',
      dimensions: [12, 12, 3.2],
      position: [0, -24.5, 0],
      rotation: [180, 0, 0],
      color: '#0891b2',
      metalness: 0.85,
      roughness: 0.25,
    },
  ],
};

function finiteOr(val: unknown, fallback: number): number {
  const n = typeof val === 'number' ? val : Number(val);
  return Number.isFinite(n) ? n : fallback;
}

function clampDim(val: unknown, fallback = 10): number {
  const n = finiteOr(val, fallback);
  return Math.max(0.5, Math.min(250, Math.abs(n)));
}

function clampCoord(val: unknown): number {
  const n = finiteOr(val, 0);
  return Math.max(-200, Math.min(200, n));
}

export function sanitizeCadPart(raw: Partial<CadPartSpec>, index: number): CadPartSpec {
  const rawType = String(raw.type ?? 'box').toLowerCase() as CadPrimitiveType;
  const type: CadPrimitiveType = VALID_TYPES.has(rawType) ? rawType : 'box';
  const d = Array.isArray(raw.dimensions) ? raw.dimensions : [10, 10, 10];
  const p = Array.isArray(raw.position) ? raw.position : [0, 0, 0];
  const r = Array.isArray(raw.rotation) ? raw.rotation : [0, 0, 0];

  const colorStr =
    typeof raw.color === 'string' && /^#[0-9a-fA-F]{6}$/.test(raw.color)
      ? raw.color
      : '#06b6d4';

  return {
    id: typeof raw.id === 'string' && raw.id.trim() ? raw.id.trim() : `part_${index + 1}`,
    name: typeof raw.name === 'string' && raw.name.trim() ? raw.name.trim() : `Part ${index + 1}`,
    type,
    dimensions: [clampDim(d[0], 10), clampDim(d[1], 10), clampDim(d[2], 10)],
    position: [clampCoord(p[0]), clampCoord(p[1]), clampCoord(p[2])],
    rotation: [finiteOr(r[0], 0), finiteOr(r[1], 0), finiteOr(r[2], 0)],
    color: colorStr,
    metalness: Math.max(0, Math.min(1, finiteOr(raw.metalness, 0.8))),
    roughness: Math.max(0.05, Math.min(1, finiteOr(raw.roughness, 0.28))),
  };
}

export function sanitizeCadSpec(raw: unknown, fallbackVersion = 1): CadSpec {
  const obj = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const rawParts = Array.isArray(obj.parts) ? obj.parts : [];
  const parts = rawParts
    .slice(0, 64)
    .map((part, idx) => sanitizeCadPart(part as Partial<CadPartSpec>, idx));

  if (parts.length === 0) {
    parts.push(
      sanitizeCadPart(
        {
          id: 'base',
          name: 'Base Block',
          type: 'box',
          dimensions: [24, 16, 24],
          position: [0, 0, 0],
          rotation: [0, 0, 0],
        },
        0
      )
    );
  }

  return {
    name:
      typeof obj.name === 'string' && obj.name.trim()
        ? obj.name.trim().slice(0, 80)
        : 'Parametric Assembly',
    description:
      typeof obj.description === 'string' && obj.description.trim()
        ? obj.description.trim().slice(0, 400)
        : 'Generated 3D CAD assembly.',
    units: 'mm',
    parts,
    notes: typeof obj.notes === 'string' ? obj.notes.slice(0, 400) : undefined,
    version: Math.max(1, Math.round(finiteOr(obj.version, fallbackVersion))),
    updatedAt: new Date().toISOString(),
  };
}

export function computeSpecBounds(spec: CadSpec): {
  size: [number, number, number];
  center: [number, number, number];
  maxDimension: number;
} {
  let minX = Infinity;
  let minY = Infinity;
  let minZ = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  let maxZ = -Infinity;

  for (const part of spec.parts) {
    const [dx, dy, dz] = part.dimensions;
    const [px, py, pz] = part.position;
    const hx = dx / 2;
    const hy = (part.type === 'cylinder' || part.type === 'hex' || part.type === 'cone' ? dz : dy) / 2;
    const hz = (part.type === 'cylinder' || part.type === 'hex' || part.type === 'cone' ? dy : dz) / 2;

    minX = Math.min(minX, px - hx);
    maxX = Math.max(maxX, px + hx);
    minY = Math.min(minY, py - hy);
    maxY = Math.max(maxY, py + hy);
    minZ = Math.min(minZ, pz - hz);
    maxZ = Math.max(maxZ, pz + hz);
  }

  if (!Number.isFinite(minX)) {
    return { size: [10, 10, 10], center: [0, 0, 0], maxDimension: 10 };
  }

  const sx = Math.max(1, maxX - minX);
  const sy = Math.max(1, maxY - minY);
  const sz = Math.max(1, maxZ - minZ);

  return {
    size: [Number(sx.toFixed(1)), Number(sy.toFixed(1)), Number(sz.toFixed(1))],
    center: [
      Number(((minX + maxX) / 2).toFixed(2)),
      Number(((minY + maxY) / 2).toFixed(2)),
      Number(((minZ + maxZ) / 2).toFixed(2)),
    ],
    maxDimension: Math.max(sx, sy, sz),
  };
}

function createGeometryForPart(part: CadPartSpec): THREE.BufferGeometry {
  const [dx, dy, dz] = part.dimensions;
  switch (part.type) {
    case 'box':
      return new THREE.BoxGeometry(dx, dy, dz);
    case 'cylinder':
      return new THREE.CylinderGeometry(dx / 2, dy / 2, dz, 32);
    case 'hex':
      return new THREE.CylinderGeometry(dx / 2, dy / 2, dz, 6);
    case 'cone':
      return new THREE.ConeGeometry(dx / 2, dz, 32);
    case 'sphere': {
      const geo = new THREE.SphereGeometry(dx / 2, 28, 20);
      if (dx !== dy || dx !== dz) {
        geo.scale(1, dy / dx, dz / dx);
      }
      return geo;
    }
    case 'torus':
      return new THREE.TorusGeometry(dx / 2, Math.max(0.4, dy), 16, Math.max(16, Math.round(dz * 2)));
    case 'ring': {
      const outer = Math.max(dx / 2, 1.5);
      const inner = Math.max(0.5, Math.min(outer - 0.5, dy / 2));
      const shape = new THREE.Shape();
      shape.absarc(0, 0, outer, 0, Math.PI * 2, false);
      const hole = new THREE.Path();
      hole.absarc(0, 0, inner, 0, Math.PI * 2, true);
      shape.holes.push(hole);
      const geo = new THREE.ExtrudeGeometry(shape, {
        depth: dz,
        bevelEnabled: true,
        bevelThickness: Math.min(0.4, dz * 0.1),
        bevelSize: Math.min(0.3, (outer - inner) * 0.1),
        bevelSegments: 2,
      });
      geo.center();
      return geo;
    }
    case 'capsule':
      return new THREE.CapsuleGeometry(dx / 2, Math.max(0.5, dz), 10, 20);
    default:
      return new THREE.BoxGeometry(dx, dy, dz);
  }
}

export function buildThreeGroupFromSpec(spec: CadSpec, wireframe = false): THREE.Group {
  const group = new THREE.Group();
  group.name = spec.name;

  for (const part of spec.parts) {
    const geometry = createGeometryForPart(part);
    const material = new THREE.MeshStandardMaterial({
      color: new THREE.Color(part.color || '#06b6d4'),
      metalness: wireframe ? 0.2 : part.metalness ?? 0.8,
      roughness: wireframe ? 0.5 : part.roughness ?? 0.28,
      wireframe,
      emissive: new THREE.Color(wireframe ? '#0891b2' : '#022c38'),
      emissiveIntensity: wireframe ? 0.55 : 0.22,
    });

    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = part.name;
    mesh.position.set(part.position[0], part.position[1], part.position[2]);
    mesh.rotation.set(
      THREE.MathUtils.degToRad(part.rotation[0]),
      THREE.MathUtils.degToRad(part.rotation[1]),
      THREE.MathUtils.degToRad(part.rotation[2])
    );
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
  }

  // Center the assembly at origin and sit bottom on Y=0
  const box = new THREE.Box3().setFromObject(group);
  const center = new THREE.Vector3();
  box.getCenter(center);
  group.position.set(-center.x, -box.min.y, -center.z);

  const wrapper = new THREE.Group();
  wrapper.name = `${spec.name}_wrapper`;
  wrapper.add(group);
  return wrapper;
}

export function exportSpecToBinaryStl(spec: CadSpec): ArrayBuffer {
  const group = buildThreeGroupFromSpec(spec, false);
  const exporter = new STLExporter();
  const result = exporter.parse(group, { binary: true });

  // Dispose temporary geometries/materials
  group.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      obj.geometry.dispose();
      if (Array.isArray(obj.material)) {
        obj.material.forEach((m) => m.dispose());
      } else {
        obj.material.dispose();
      }
    }
  });

  if (result instanceof DataView) {
    return result.buffer.slice(result.byteOffset, result.byteOffset + result.byteLength) as ArrayBuffer;
  }
  const enc = new TextEncoder();
  return enc.encode(String(result)).buffer as ArrayBuffer;
}

export function downloadCadStl(spec: CadSpec): string {
  const buffer = exportSpecToBinaryStl(spec);
  const safeName = spec.name
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '') || 'ada_model';
  const filename = `${safeName}.stl`;
  const blob = new Blob([buffer], { type: 'application/octet-stream' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return filename;
}
