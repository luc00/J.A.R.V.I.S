import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { AppWindow, FileText, Folder, FolderKanban, Lock } from 'lucide-react';
import {
  MAX_BRAIN_NODES,
  type BrainSourceCategory,
  type BrainSourceNode,
} from '../features/jarvis_abilities/secondbrain';
import { buildAnatomicalBrain } from '../utils/brainGeometry';
import {
  CATEGORY_LABELS,
  createNodeIconTexture,
  resolveNodeIconKind,
} from '../utils/nodeIconSprites';

interface NeuralBrain3DProps {
  sources: BrainSourceNode[];
  activeNodeIds: string[];
  audioData: number[];
  isListening: boolean;
  isSpeaking: boolean;
  isThinking: boolean;
  intensity: number;
  onSelectNode: (node: BrainSourceNode) => void;
  onOpenSources: () => void;
}

const CATEGORY_HEX: Record<BrainSourceCategory, { hex: number; css: string; label: string }> = {
  project: { hex: 0x0284c7, css: '#0284c7', label: CATEGORY_LABELS.project },
  folder: { hex: 0x0d9488, css: '#0d9488', label: CATEGORY_LABELS.folder },
  app: { hex: 0x2563eb, css: '#2563eb', label: CATEGORY_LABELS.app },
  file: { hex: 0x059669, css: '#059669', label: CATEGORY_LABELS.file },
};

const RING_CAPACITIES: readonly [number, number, number] = [12, 32, 56];

interface OrbitalSlot {
  ring: 0 | 1 | 2;
  basePos: THREE.Vector3;
  phase: number;
}

function createOrbitalSlots(): OrbitalSlot[] {
  const slots: OrbitalSlot[] = [];
  // Keep outer orbital constellation gracefully framing the giant sculpted brain
  const radii = [3.08, 3.74, 4.36];
  const tilts = [0.22, -0.32, 0.14];
  const ySpreads = [0.75, 0.92, 1.05];

  for (let r = 0; r < 3; r += 1) {
    const count = RING_CAPACITIES[r];
    const radius = radii[r];
    const tilt = tilts[r];
    const spread = ySpreads[r];
    for (let i = 0; i < count; i += 1) {
      // Shift angle offset so Ring 0 nodes spread cleanly left, top, right, back — never right in front of the camera lens
      const a = (i / count) * Math.PI * 2 + (r === 0 ? Math.PI * 0.18 : r * 0.35);
      const x = Math.cos(a) * radius * 0.98;
      const z = Math.sin(a) * radius * 0.68;
      const y = Math.sin(a * 2 + r) * spread * 0.52 + x * Math.sin(tilt) * 0.18 + 0.16;
      slots.push({
        ring: r as 0 | 1 | 2,
        basePos: new THREE.Vector3(x, y, z),
        phase: (i * 1.618 + r * 2.1) % (Math.PI * 2),
      });
    }
  }
  return slots;
}

const ORBITAL_SLOTS = createOrbitalSlots();

interface ProjectedLabel {
  id: string;
  name: string;
  x: number;
  y: number;
  visible: boolean;
  borderColor: string;
  readOnly: boolean;
  enabled: boolean;
  active: boolean;
}

export default function NeuralBrain3D({
  sources,
  activeNodeIds,
  audioData,
  isListening,
  isSpeaking,
  isThinking,
  intensity,
  onSelectNode,
  onOpenSources,
}: NeuralBrain3DProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const labelElsRef = useRef<Map<string, HTMLButtonElement>>(new Map());
  const [hoveredNode, setHoveredNode] = useState<BrainSourceNode | null>(null);
  const [projectedLabels, setProjectedLabels] = useState<ProjectedLabel[]>([]);
  const [webglError, setWebglError] = useState<string | null>(null);

  const propsRef = useRef({
    sources,
    activeNodeIds,
    audioData,
    isListening,
    isSpeaking,
    isThinking,
    intensity,
    onSelectNode,
  });

  useEffect(() => {
    propsRef.current = {
      sources,
      activeNodeIds,
      audioData,
      isListening,
      isSpeaking,
      isThinking,
      intensity,
      onSelectNode,
    };
  }, [sources, activeNodeIds, audioData, isListening, isSpeaking, isThinking, intensity, onSelectNode]);

  const rebuildNodesRef = useRef<(() => void) | null>(null);
  const updateLabelsRef = useRef<(() => void) | null>(null);
  const knownNodeIdsRef = useRef<Set<string> | null>(null);
  const triggerNodeClickRef = useRef<((id: string) => void) | null>(null);

  useEffect(() => {
    rebuildNodesRef.current?.();
  }, [sources, activeNodeIds]);

  useEffect(() => {
    const id = requestAnimationFrame(() => updateLabelsRef.current?.());
    return () => cancelAnimationFrame(id);
  }, [projectedLabels]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer;
    try {
      const probe = document.createElement('canvas');
      const glProbe = probe.getContext('webgl2') || probe.getContext('webgl');
      let softProbe = false;
      if (glProbe) {
        const dbg = glProbe.getExtension('WEBGL_debug_renderer_info');
        const rendererName = dbg ? String(glProbe.getParameter(dbg.UNMASKED_RENDERER_WEBGL)) : '';
        softProbe = /swiftshader|llvmpipe|softpipe|software|basic render/i.test(rendererName);
      }

      renderer = new THREE.WebGLRenderer({
        antialias: !softProbe,
        alpha: false,
        powerPreference: softProbe ? 'low-power' : 'high-performance',
      });
      renderer.setPixelRatio(softProbe ? 1 : Math.min(window.devicePixelRatio || 1, 2));
      renderer.shadowMap.enabled = false;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.0;
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.setClearColor(0xffffff, 1);

      const gl = renderer.getContext();
      const dbg = gl.getExtension('WEBGL_debug_renderer_info');
      const glName = dbg ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL)) : '';
      const isSoftwareGl = softProbe || /swiftshader|llvmpipe|softpipe|software|basic render/i.test(glName);

      const width = Math.max(200, container.clientWidth);
      const height = Math.max(200, container.clientHeight);
      renderer.setSize(width, height);
      renderer.domElement.setAttribute('data-testid', 'jarvis-brain-3d-canvas');
      renderer.domElement.style.display = 'block';
      renderer.domElement.style.width = '100%';
      renderer.domElement.style.height = '100%';
      container.innerHTML = '';
      container.appendChild(renderer.domElement);

      const scene = new THREE.Scene();
      scene.background = new THREE.Color(0xffffff);
      scene.fog = new THREE.Fog(0xffffff, 14, 30);

      // RoomEnvironment PMREM for crisp porcelain-slate specular definition on pure white
      const pmrem = new THREE.PMREMGenerator(renderer);
      const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
      scene.environment = envTex;

      // Iconic 3/4 lateral-anterior view with adaptive distance for desktop vs mobile portrait
      const camera = new THREE.PerspectiveCamera(35, width / height, 0.2, 60);
      const setCameraForAspect = (w: number, h: number) => {
        const aspect = w / h;
        const distScale = aspect < 0.75 ? 1.55 : aspect < 1.1 ? 1.25 : 1.0;
        camera.position.set(5.35 * distScale, 1.35 * distScale, 4.35 * distScale);
      };
      setCameraForAspect(width, height);

      const controls = new OrbitControls(camera, renderer.domElement);
      controls.target.set(0, -0.35, 0);
      controls.enableDamping = !isSoftwareGl;
      controls.dampingFactor = 0.06;
      controls.enablePan = false;
      controls.minDistance = 4.2;
      controls.maxDistance = 15;
      controls.maxPolarAngle = Math.PI * 0.72;
      controls.minPolarAngle = Math.PI * 0.16;
      controls.autoRotate = !isSoftwareGl;
      controls.autoRotateSpeed = 0.42;
      controls.update();

      // Balanced studio lighting that preserves deep sulcus contrast on pure #FFFFFF
      const hemi = new THREE.HemisphereLight(0xf1f5f9, 0x64748b, 0.85);
      scene.add(hemi);

      const keyLight = new THREE.DirectionalLight(0xfffaf0, 1.55);
      keyLight.position.set(6, 7.5, 5.5);
      scene.add(keyLight);

      const coolFill = new THREE.DirectionalLight(0x93c5fd, 0.82);
      coolFill.position.set(-6.5, 2.5, -3.5);
      scene.add(coolFill);

      const rimLight = new THREE.DirectionalLight(0x0284c7, 0.75);
      rimLight.position.set(-2, -3.0, 6.0);
      scene.add(rimLight);

      // Build enormous anatomical 3D brain
      const brain = buildAnatomicalBrain();
      brain.root.scale.setScalar(1.22);
      scene.add(brain.root);

      // Sleek luminous neural sparks gliding along all 84 real 3D pathways
      const pulsesPerTract = 4;
      const totalInternalPulses = brain.tracts.length * pulsesPerTract;
      const pulseGeo = new THREE.SphereGeometry(0.023, 8, 8);
      const pulseMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
      const internalPulses = new THREE.InstancedMesh(pulseGeo, pulseMat, totalInternalPulses);
      internalPulses.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      internalPulses.renderOrder = 10;
      brain.root.add(internalPulses);

      // Subtle standby orbital capacity dots (up to 100 slots)
      const standbyGeo = new THREE.BufferGeometry();
      const standbyArr = new Float32Array(ORBITAL_SLOTS.length * 3);
      ORBITAL_SLOTS.forEach((slot, idx) => {
        standbyArr[idx * 3] = slot.basePos.x;
        standbyArr[idx * 3 + 1] = slot.basePos.y;
        standbyArr[idx * 3 + 2] = slot.basePos.z;
      });
      standbyGeo.setAttribute('position', new THREE.BufferAttribute(standbyArr, 3));
      const standbyMat = new THREE.PointsMaterial({
        color: 0x94a3b8,
        size: 0.055,
        transparent: true,
        opacity: 0.42,
      });
      const standbyPoints = new THREE.Points(standbyGeo, standbyMat);
      scene.add(standbyPoints);

      const nodesGroup = new THREE.Group();
      scene.add(nodesGroup);

      interface ExternalAxonRecord {
        curve: THREE.CatmullRomCurve3;
        colorHex: number;
        active: boolean;
        speed: number;
        phase: number;
      }

      interface LabeledNodeRef {
        node: BrainSourceNode;
        pos: THREE.Vector3;
        borderColor: string;
        active: boolean;
      }

      interface SpawnAnim {
        sprite: THREE.Sprite;
        baseSize: number;
        ringInner: THREE.Mesh;
        ringOuter: THREE.Mesh;
        sparks: THREE.Mesh[];
        curve: THREE.CatmullRomCurve3;
        startedAt: number;
        duration: number;
        done: boolean;
      }

      interface ClickPop {
        sprite: THREE.Sprite;
        baseSize: number;
        startedAt: number;
        duration: number;
      }

      const pickableSprites: Array<{ sprite: THREE.Sprite; node: BrainSourceNode; baseSize: number }> = [];
      let labeledNodes: LabeledNodeRef[] = [];
      let externalAxons: ExternalAxonRecord[] = [];
      let externalPulseMesh: THREE.InstancedMesh | null = null;
      let spawnAnims: SpawnAnim[] = [];
      let clickPops: ClickPop[] = [];
      let spawnBoostUntil = 0;
      const nodeGeometries: THREE.BufferGeometry[] = [];
      const nodeMaterials: THREE.Material[] = [];
      const iconTextureCache = new Map<string, THREE.CanvasTexture>();

      const shockRingGeo = new THREE.RingGeometry(0.285, 0.305, 48);
      const spawnSparkGeo = new THREE.SphereGeometry(0.032, 8, 8);

      const getIconTexture = (node: BrainSourceNode, active: boolean) => {
        const kind = resolveNodeIconKind(node);
        const key = `${kind}:${node.enabled ? 1 : 0}:${active ? 1 : 0}`;
        let tex = iconTextureCache.get(key);
        if (!tex) {
          tex = createNodeIconTexture(kind, node.enabled, active);
          iconTextureCache.set(key, tex);
        }
        return tex;
      };

      const extPulseGeo = new THREE.SphereGeometry(0.032, 8, 8);
      const extPulseMat = new THREE.MeshBasicMaterial({ color: 0xffffff });

      const clearNodes = () => {
        pickableSprites.length = 0;
        labeledNodes = [];
        externalAxons = [];
        spawnAnims = [];
        clickPops = [];
        if (externalPulseMesh) {
          nodesGroup.remove(externalPulseMesh);
          externalPulseMesh.dispose();
          externalPulseMesh = null;
        }
        nodeGeometries.forEach((g) => g.dispose());
        nodeGeometries.length = 0;
        nodeMaterials.forEach((m) => m.dispose());
        nodeMaterials.length = 0;
        nodesGroup.clear();
      };

      triggerNodeClickRef.current = (nodeId: string) => {
        const found = pickableSprites.find((p) => p.node.id === nodeId);
        if (!found) return;
        clickPops.push({
          sprite: found.sprite,
          baseSize: found.baseSize,
          startedAt: performance.now(),
          duration: 360,
        });
      };

      const rebuildNodes = () => {
        clearNodes();
        const { sources: list, activeNodeIds: activeIds } = propsRef.current;
        const visible = list.slice(0, MAX_BRAIN_NODES);

        const prevKnown = knownNodeIdsRef.current;
        const newlyAdded = new Set<string>();
        if (prevKnown !== null) {
          for (const item of visible) {
            if (!prevKnown.has(item.id)) newlyAdded.add(item.id);
          }
        }
        knownNodeIdsRef.current = new Set(visible.map((s) => s.id));
        const nowMs = performance.now();
        if (newlyAdded.size > 0) {
          spawnBoostUntil = nowMs + 1200;
        }

        const slotIndices: number[] = [];

        if (visible.length <= 12) {
          const n = Math.max(1, visible.length);
          for (let i = 0; i < visible.length; i += 1) {
            slotIndices.push(Math.round((i / n) * 12) % 12);
          }
        } else {
          for (let i = 0; i < visible.length; i += 1) {
            slotIndices.push(i);
          }
        }

        const origin = new THREE.Vector3(0, 0.14, 0.02);
        const tmpColor = new THREE.Color();

        visible.forEach((node, idx) => {
          const slot = ORBITAL_SLOTS[slotIndices[idx]];
          const meta = CATEGORY_HEX[node.category];
          const isActive = activeIds.includes(node.id);
          const isNew = newlyAdded.has(node.id);
          const colorHex = !node.enabled ? 0x94a3b8 : node.readOnly ? 0xd97706 : meta.hex;

          const iconTex = getIconTexture(node, isActive || isNew);
          const spriteMat = new THREE.SpriteMaterial({
            map: iconTex,
            transparent: true,
            depthTest: true,
            depthWrite: false,
            toneMapped: false,
          });
          nodeMaterials.push(spriteMat);

          const sprite = new THREE.Sprite(spriteMat);
          const spriteSize = slot.ring === 0 ? (isActive ? 0.62 : 0.52) : slot.ring === 1 ? 0.38 : 0.27;
          sprite.scale.set(isNew ? 0.04 : spriteSize, isNew ? 0.04 : spriteSize, 1);
          sprite.position.copy(slot.basePos);
          sprite.renderOrder = isActive || isNew ? 15 : 12;
          nodesGroup.add(sprite);
          pickableSprites.push({ sprite, node, baseSize: spriteSize });

          // Smooth curved axon connecting brain core -> orbiting icon
          const mid = slot.basePos.clone().multiplyScalar(0.54);
          mid.y += (idx % 2 === 0 ? 1 : -1) * 0.34;
          const curve = new THREE.CatmullRomCurve3([origin.clone(), mid, slot.basePos.clone()]);
          const pts = curve.getPoints(24);
          const axonGeo = new THREE.BufferGeometry().setFromPoints(pts);
          nodeGeometries.push(axonGeo);
          const axonMat = new THREE.LineBasicMaterial({
            color: colorHex,
            transparent: true,
            opacity: !node.enabled ? 0.16 : isActive || isNew ? 0.92 : slot.ring === 0 ? 0.55 : 0.24,
          });
          nodeMaterials.push(axonMat);
          nodesGroup.add(new THREE.Line(axonGeo, axonMat));

          // Spawn celebration: elastic pop-in, dual shockwave rings, axon burst
          if (isNew) {
            const innerMat = new THREE.MeshBasicMaterial({
              color: colorHex,
              transparent: true,
              opacity: 0.92,
              side: THREE.DoubleSide,
              depthWrite: false,
            });
            const outerMat = new THREE.MeshBasicMaterial({
              color: 0x38bdf8,
              transparent: true,
              opacity: 0.65,
              side: THREE.DoubleSide,
              depthWrite: false,
            });
            nodeMaterials.push(innerMat, outerMat);

            const ringInner = new THREE.Mesh(shockRingGeo, innerMat);
            const ringOuter = new THREE.Mesh(shockRingGeo, outerMat);
            ringInner.position.copy(slot.basePos);
            ringOuter.position.copy(slot.basePos);
            ringInner.renderOrder = 16;
            ringOuter.renderOrder = 15;
            nodesGroup.add(ringInner, ringOuter);

            const sparks: THREE.Mesh[] = [];
            for (let s = 0; s < 5; s += 1) {
              const sMat = new THREE.MeshBasicMaterial({
                color: s % 2 === 0 ? colorHex : 0x38bdf8,
                transparent: true,
                opacity: 1,
                depthWrite: false,
              });
              nodeMaterials.push(sMat);
              const spark = new THREE.Mesh(spawnSparkGeo, sMat);
              spark.position.copy(origin);
              spark.renderOrder = 17;
              nodesGroup.add(spark);
              sparks.push(spark);
            }

            spawnAnims.push({
              sprite,
              baseSize: spriteSize,
              ringInner,
              ringOuter,
              sparks,
              curve,
              startedAt: nowMs,
              duration: 980,
              done: false,
            });
          }

          if (node.enabled && (slot.ring === 0 || isActive || isNew || idx % 2 === 0)) {
            externalAxons.push({
              curve,
              colorHex,
              active: isActive || isNew,
              speed: isActive || isNew ? 0.92 : 0.30 + (idx % 5) * 0.04,
              phase: (idx * 0.29) % 1,
            });
          }

          if (slot.ring === 0 || isActive || isNew) {
            labeledNodes.push({
              node,
              pos: slot.basePos.clone().add(new THREE.Vector3(0, spriteSize * 0.60, 0)),
              borderColor: node.readOnly ? '#d97706' : meta.css,
              active: isActive || isNew,
            });
          }
        });

        if (externalAxons.length > 0) {
          externalPulseMesh = new THREE.InstancedMesh(extPulseGeo, extPulseMat, externalAxons.length);
          externalPulseMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
          externalAxons.forEach((ax, idx) => {
            tmpColor.setHex(ax.colorHex);
            externalPulseMesh!.setColorAt(idx, tmpColor);
          });
          if (externalPulseMesh.instanceColor) externalPulseMesh.instanceColor.needsUpdate = true;
          nodesGroup.add(externalPulseMesh);
        }

        // Seed React HTML label nodes cleanly once on rebuild
        setProjectedLabels(
          labeledNodes.map((ln) => ({
            id: ln.node.id,
            name: ln.node.name,
            x: 50,
            y: 50,
            visible: false,
            borderColor: ln.borderColor,
            readOnly: ln.node.readOnly,
            enabled: ln.node.enabled,
            active: ln.active,
          }))
        );
      };

      rebuildNodesRef.current = rebuildNodes;
      rebuildNodes();

      // Zero-GC animation helpers
      const _pos = new THREE.Vector3();
      const _proj = new THREE.Vector3();
      const _quat = new THREE.Quaternion();
      const _scale = new THREE.Vector3();
      const _mat4 = new THREE.Matrix4();
      const _color = new THREE.Color();
      const raycaster = new THREE.Raycaster();
      const pointer = new THREE.Vector2(-10, -10);
      let lastRaycastMs = 0;

      const updateHtmlLabelPositions = () => {
        const w = container.clientWidth;
        const h = container.clientHeight;
        for (let i = 0; i < labeledNodes.length; i += 1) {
          const ln = labeledNodes[i];
          const el = labelElsRef.current.get(ln.node.id);
          if (!el) continue;
          _proj.copy(ln.pos).project(camera);
          const onScreen = _proj.z < 1 && _proj.x > -0.94 && _proj.x < 0.94 && _proj.y > -0.82 && _proj.y < 0.90;
          if (!onScreen) {
            el.style.opacity = '0';
            el.style.pointerEvents = 'none';
            continue;
          }
          const rawSx = (_proj.x * 0.5 + 0.5) * w;
          const sx = Math.max(82, Math.min(w - 110, rawSx));
          const sy = (-_proj.y * 0.5 + 0.5) * h;
          el.style.transform = `translate(-50%, -100%) translate(${sx.toFixed(1)}px, ${sy.toFixed(1)}px)`;
          el.style.opacity = ln.node.enabled ? '1' : '0.5';
          el.style.pointerEvents = 'auto';
        }
      };
      updateLabelsRef.current = updateHtmlLabelPositions;

      const onPointerMove = (e: PointerEvent) => {
        const rect = renderer.domElement.getBoundingClientRect();
        pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
        pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
        const now = performance.now();
        if (now - lastRaycastMs < 60) return;
        lastRaycastMs = now;
        raycaster.setFromCamera(pointer, camera);
        const hits = raycaster.intersectObjects(
          pickableSprites.map((p) => p.sprite),
          false
        );
        if (hits.length > 0) {
          const hit = pickableSprites.find((p) => p.sprite === hits[0].object);
          setHoveredNode(hit ? hit.node : null);
          renderer.domElement.style.cursor = 'pointer';
        } else {
          setHoveredNode(null);
          renderer.domElement.style.cursor = 'grab';
        }
      };

      const onPointerClick = (e: MouseEvent) => {
        const rect = renderer.domElement.getBoundingClientRect();
        const px = ((e.clientX - rect.left) / rect.width) * 2 - 1;
        const py = -((e.clientY - rect.top) / rect.height) * 2 + 1;
        raycaster.setFromCamera(new THREE.Vector2(px, py), camera);
        const hits = raycaster.intersectObjects(
          pickableSprites.map((p) => p.sprite),
          false
        );
        if (hits.length > 0) {
          const hit = pickableSprites.find((p) => p.sprite === hits[0].object);
          if (hit) {
            triggerNodeClickRef.current?.(hit.node.id);
            propsRef.current.onSelectNode(hit.node);
          }
        }
      };

      renderer.domElement.addEventListener('pointermove', onPointerMove);
      renderer.domElement.addEventListener('click', onPointerClick);

      let disposed = false;
      let rafId = 0;
      let pendingTimer: number | null = null;
      const startTime = performance.now();

      const afterDraw = (next: () => void) => {
        if (!isSoftwareGl) {
          rafId = requestAnimationFrame(next);
          return;
        }
        if (gl instanceof WebGL2RenderingContext) {
          const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
          gl.flush();
          const poll = () => {
            if (disposed) {
              if (sync) gl.deleteSync(sync);
              return;
            }
            const status = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
            if (status === gl.SIGNALED) {
              if (sync) gl.deleteSync(sync);
              pendingTimer = window.setTimeout(next, 90);
            } else {
              pendingTimer = window.setTimeout(poll, 30);
            }
          };
          pendingTimer = window.setTimeout(poll, 30);
        } else {
          pendingTimer = window.setTimeout(next, 120);
        }
      };

      const renderFrame = () => {
        if (disposed) return;
        const elapsed = (performance.now() - startTime) * 0.001;
        const state = propsRef.current;

        const avgAudio =
          state.audioData.length > 0
            ? state.audioData.reduce((a, b) => a + b, 0) / state.audioData.length / 255
            : 0;
        const energy = Math.min(
          1,
          Math.max(
            state.isThinking ? 0.85 : state.isSpeaking ? 0.65 : state.isListening ? 0.42 : 0.24,
            avgAudio + state.intensity * 0.3
          )
        );

        const nowMs = performance.now();
        const spawnBoost = nowMs < spawnBoostUntil ? (spawnBoostUntil - nowMs) / 1200 : 0;

        brain.root.position.y = Math.sin(elapsed * 0.85) * 0.05;
        const breath = 1.22 * (1 + Math.sin(elapsed * 1.7) * 0.011 + energy * 0.02 + spawnBoost * 0.032);
        brain.root.scale.setScalar(breath);

        // Animate crisp electric synaptic sparks gliding along real anatomical curves
        const speedBoost = (state.isThinking ? 2.1 : state.isSpeaking ? 1.65 : 1.0) + spawnBoost * 1.15;
        let pulseIdx = 0;
        for (let i = 0; i < brain.tracts.length; i += 1) {
          const tract = brain.tracts[i];
          for (let k = 0; k < pulsesPerTract; k += 1) {
            const u = (elapsed * tract.speed * speedBoost + tract.phaseOffset + k / pulsesPerTract) % 1;
            tract.curve.getPointAt(u, _pos);
            const s = 0.65 + Math.sin(u * Math.PI) * (0.75 + energy * 0.55 + spawnBoost * 0.4);
            _scale.setScalar(s);
            _mat4.compose(_pos, _quat, _scale);
            internalPulses.setMatrixAt(pulseIdx, _mat4);

            if ((state.isThinking || spawnBoost > 0.2) && (i + k) % 3 === 0) {
              _color.setHex(spawnBoost > 0.2 ? 0x0ea5e9 : 0xea580c);
            } else if (tract.kind === 'callosal') {
              _color.setHex(0x0284c7);
            } else if (tract.kind === 'cerebellar') {
              _color.setHex(0x0d9488);
            } else {
              _color.setHex(tract.colorHex);
            }
            internalPulses.setColorAt(pulseIdx, _color);
            pulseIdx += 1;
          }
        }
        internalPulses.instanceMatrix.needsUpdate = true;
        if (internalPulses.instanceColor) internalPulses.instanceColor.needsUpdate = true;

        if (externalPulseMesh && externalAxons.length > 0) {
          for (let i = 0; i < externalAxons.length; i += 1) {
            const ax = externalAxons[i];
            const u = (elapsed * ax.speed * (state.isThinking ? 1.7 : 1) + ax.phase) % 1;
            ax.curve.getPointAt(u, _pos);
            const s = (ax.active ? 1.45 : 0.95) * (0.65 + Math.sin(u * Math.PI) * 0.55);
            _scale.setScalar(s);
            _mat4.compose(_pos, _quat, _scale);
            externalPulseMesh.setMatrixAt(i, _mat4);
          }
          externalPulseMesh.instanceMatrix.needsUpdate = true;
        }

        // Update 3D spawn animations for newly added folders/nodes
        for (let i = spawnAnims.length - 1; i >= 0; i -= 1) {
          const anim = spawnAnims[i];
          const t = Math.min(1, (nowMs - anim.startedAt) / anim.duration);
          // Elastic ease-out overshoot for the new folder icon
          const pop =
            t < 0.45
              ? (t / 0.45) * 1.22
              : t < 0.72
                ? 1.22 - ((t - 0.45) / 0.27) * 0.27
                : 0.95 + ((t - 0.72) / 0.28) * 0.05;
          anim.sprite.scale.set(anim.baseSize * pop, anim.baseSize * pop, 1);

          // Dual crisp shockwave rings radiating outward
          const innerScale = 0.6 + t * 2.15;
          anim.ringInner.scale.setScalar(innerScale);
          anim.ringInner.lookAt(camera.position);
          (anim.ringInner.material as THREE.MeshBasicMaterial).opacity = Math.max(0, (1 - t) * 0.78);

          const outerT = Math.max(0, Math.min(1, (t - 0.14) / 0.86));
          anim.ringOuter.scale.setScalar(0.65 + outerT * 2.9);
          anim.ringOuter.lookAt(camera.position);
          (anim.ringOuter.material as THREE.MeshBasicMaterial).opacity = Math.max(0, (1 - outerT) * 0.52);

          // Energy burst flying along the curved axon from brain core -> new icon
          for (let s = 0; s < anim.sparks.length; s += 1) {
            const spark = anim.sparks[s];
            const st = Math.max(0, Math.min(1, t * 1.45 - s * 0.11));
            anim.curve.getPointAt(st, _pos);
            spark.position.copy(_pos);
            spark.scale.setScalar(st > 0 && st < 1 ? 1.15 - st * 0.45 : 0.001);
            (spark.material as THREE.MeshBasicMaterial).opacity = st > 0 && st < 1 ? 1 - st * 0.4 : 0;
          }

          if (t >= 1 && !anim.done) {
            anim.done = true;
            anim.sprite.scale.set(anim.baseSize, anim.baseSize, 1);
            nodesGroup.remove(anim.ringInner, anim.ringOuter, ...anim.sparks);
            spawnAnims.splice(i, 1);
          }
        }

        // Update quick tactile click-pop on clicked 3D icon sprites
        for (let i = clickPops.length - 1; i >= 0; i -= 1) {
          const cp = clickPops[i];
          const t = Math.min(1, (nowMs - cp.startedAt) / cp.duration);
          const factor = 1 + Math.sin(t * Math.PI) * 0.28;
          cp.sprite.scale.set(cp.baseSize * factor, cp.baseSize * factor, 1);
          if (t >= 1) {
            cp.sprite.scale.set(cp.baseSize, cp.baseSize, 1);
            clickPops.splice(i, 1);
          }
        }

        controls.update();
        renderer.render(scene, camera);
        updateHtmlLabelPositions();
        afterDraw(renderFrame);
      };

      renderFrame();

      const onResize = () => {
        if (!container || disposed) return;
        const nw = Math.max(200, container.clientWidth);
        const nh = Math.max(200, container.clientHeight);
        camera.aspect = nw / nh;
        camera.updateProjectionMatrix();
        setCameraForAspect(nw, nh);
        renderer.setSize(nw, nh);
      };
      const resizeObserver = new ResizeObserver(onResize);
      resizeObserver.observe(container);

      return () => {
        disposed = true;
        cancelAnimationFrame(rafId);
        if (pendingTimer !== null) window.clearTimeout(pendingTimer);
        resizeObserver.disconnect();
        renderer.domElement.removeEventListener('pointermove', onPointerMove);
        renderer.domElement.removeEventListener('click', onPointerClick);
        controls.dispose();
        clearNodes();
        iconTextureCache.forEach((tex) => tex.dispose());
        iconTextureCache.clear();
        shockRingGeo.dispose();
        spawnSparkGeo.dispose();
        extPulseGeo.dispose();
        extPulseMat.dispose();
        standbyGeo.dispose();
        standbyMat.dispose();
        pulseGeo.dispose();
        pulseMat.dispose();
        brain.dispose();
        envTex.dispose();
        pmrem.dispose();
        renderer.dispose();
        rebuildNodesRef.current = null;
        updateLabelsRef.current = null;
        triggerNodeClickRef.current = null;
      };
    } catch {
      setWebglError('WebGL non disponibile in questo contesto browser.');
      return;
    }
  }, []);

  return (
    <div className="relative w-full h-full bg-white select-none overflow-hidden">
      {/* Isolated empty mount container for WebGL canvas */}
      <div
        ref={mountRef}
        className="w-full h-full"
        aria-label="Cervello anatomico 3D J.A.R.V.I.S con flussi neurali reali"
      />

      {/* Razor-sharp fixed-pixel HTML node labels projected from 3D coordinates */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden z-[5] hidden sm:block">
        {projectedLabels.map((lbl) => (
          <button
            key={lbl.id}
            type="button"
            ref={(el) => {
              if (el) labelElsRef.current.set(lbl.id, el);
              else labelElsRef.current.delete(lbl.id);
            }}
            onClick={() => {
              const found = sources.find((s) => s.id === lbl.id);
              if (found) {
                triggerNodeClickRef.current?.(found.id);
                onSelectNode(found);
              }
            }}
            style={{
              position: 'absolute',
              left: 0,
              top: 0,
              borderColor: lbl.borderColor,
              opacity: 0,
            }}
            className="px-2 py-0.5 rounded-full bg-white/95 border shadow-xs text-[10px] font-bold text-slate-800 whitespace-nowrap hover:bg-sky-50 transition-colors cursor-pointer"
          >
            {lbl.name}
          </button>
        ))}
      </div>

      {webglError && (
        <div className="absolute inset-0 flex items-center justify-center bg-white text-slate-600 text-xs">
          {webglError}
        </div>
      )}

      {/* Subtle corner action bar on pure white — NO backdrop-blur over WebGL */}
      <div className="pointer-events-none fixed top-[60px] left-4 right-4 z-[22] flex items-center justify-end text-[10px] tracking-[0.14em] text-slate-600">
        <button
          type="button"
          onClick={onOpenSources}
          className="pointer-events-auto bg-white/95 hover:bg-sky-50 border border-slate-200 hover:border-sky-300 px-2.5 py-1 rounded-full shadow-xs text-[10px] font-bold text-sky-700 tracking-wider uppercase transition-colors cursor-pointer"
        >
          + Fonti
        </button>
      </div>

      {/* Hover tooltip (pure white solid card, no backdrop-filter) */}
      {hoveredNode && (
        <div className="pointer-events-none fixed top-[98px] left-1/2 -translate-x-1/2 z-[28] px-3 py-1.5 rounded-lg bg-white border border-slate-200 shadow-md text-[11px] text-slate-900 whitespace-nowrap">
          <span className="font-bold text-sky-700">{hoveredNode.name}</span>
          <span className="mx-1.5 text-slate-300">|</span>
          <span className="text-slate-600">{CATEGORY_HEX[hoveredNode.category].label}</span>
          {hoveredNode.readOnly && <span className="ml-1.5 text-amber-600 font-bold">• _raw SOLA LETTURA</span>}
          {!hoveredNode.enabled && <span className="ml-1.5 text-slate-400">• OFF</span>}
        </div>
      )}

      {/* Quiet icon legend matching orbiting 3D sprites */}
      <div className="pointer-events-none fixed top-[60px] left-4 z-[18] hidden xl:flex items-center gap-2.5 text-[9px] text-slate-600 bg-white/95 border border-slate-200 px-2.5 py-1 rounded-full shadow-xs">
        <span className="inline-flex items-center gap-1">
          <FolderKanban size={11} className="text-sky-600" /> Progetti
        </span>
        <span className="inline-flex items-center gap-1">
          <Folder size={11} className="text-teal-600" /> Cartelle
        </span>
        <span className="inline-flex items-center gap-1">
          <AppWindow size={11} className="text-blue-600" /> App
        </span>
        <span className="inline-flex items-center gap-1">
          <FileText size={11} className="text-emerald-600" /> File
        </span>
        <span className="inline-flex items-center gap-1 text-amber-700">
          <Lock size={10} className="text-amber-600" /> _raw
        </span>
        <span className="text-slate-400">• Trascina 3D</span>
      </div>
    </div>
  );
}
