import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import {
  MAX_BRAIN_NODES,
  type BrainSourceCategory,
  type BrainSourceNode,
} from '../features/jarvis_abilities/secondbrain';
import { buildAnatomicalBrain } from '../utils/brainGeometry';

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
  project: { hex: 0x0284c7, css: '#0284c7', label: 'PROGETTO' },
  folder: { hex: 0x0d9488, css: '#0d9488', label: 'CARTELLA' },
  app: { hex: 0x2563eb, css: '#2563eb', label: 'APP' },
  file: { hex: 0x059669, css: '#059669', label: 'FILE' },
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
  const radii = [2.95, 3.65, 4.32];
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

  useEffect(() => {
    rebuildNodesRef.current?.();
  }, [sources, activeNodeIds]);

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

      const pickableMeshes: Array<{ mesh: THREE.Mesh; node: BrainSourceNode }> = [];
      let labeledNodes: LabeledNodeRef[] = [];
      let externalAxons: ExternalAxonRecord[] = [];
      let externalPulseMesh: THREE.InstancedMesh | null = null;
      const nodeGeometries: THREE.BufferGeometry[] = [];
      const nodeMaterials: THREE.Material[] = [];

      const sphereNodeGeo = new THREE.SphereGeometry(0.11, 16, 12);
      const boxNodeGeo = new THREE.BoxGeometry(0.165, 0.165, 0.165);
      const octNodeGeo = new THREE.OctahedronGeometry(0.13, 0);
      const ringGeo = new THREE.TorusGeometry(0.16, 0.016, 8, 24);
      const extPulseGeo = new THREE.SphereGeometry(0.032, 8, 8);
      const extPulseMat = new THREE.MeshBasicMaterial({ color: 0xffffff });

      const clearNodes = () => {
        pickableMeshes.length = 0;
        labeledNodes = [];
        externalAxons = [];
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

      const rebuildNodes = () => {
        clearNodes();
        const { sources: list, activeNodeIds: activeIds } = propsRef.current;
        const visible = list.slice(0, MAX_BRAIN_NODES);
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
          const colorHex = !node.enabled ? 0x94a3b8 : node.readOnly ? 0xd97706 : meta.hex;

          const nodeMat = new THREE.MeshPhysicalMaterial({
            color: node.enabled ? meta.hex : 0xcbd5e1,
            emissive: isActive ? colorHex : 0x000000,
            emissiveIntensity: isActive ? 0.5 : 0,
            roughness: 0.25,
            metalness: 0.15,
            clearcoat: 0.65,
          });
          nodeMaterials.push(nodeMat);

          const baseGeo =
            node.category === 'project'
              ? boxNodeGeo
              : node.category === 'app'
                ? octNodeGeo
                : sphereNodeGeo;

          const mesh = new THREE.Mesh(baseGeo, nodeMat);
          const scale = slot.ring === 0 ? (isActive ? 1.25 : 1.0) : slot.ring === 1 ? 0.72 : 0.52;
          mesh.scale.setScalar(scale);
          mesh.position.copy(slot.basePos);
          nodesGroup.add(mesh);
          pickableMeshes.push({ mesh, node });

          if (node.readOnly || isActive) {
            const collarMat = new THREE.MeshBasicMaterial({
              color: node.readOnly ? 0xd97706 : 0x0284c7,
              transparent: true,
              opacity: 0.85,
            });
            nodeMaterials.push(collarMat);
            const collar = new THREE.Mesh(ringGeo, collarMat);
            collar.position.copy(slot.basePos);
            collar.lookAt(camera.position);
            collar.scale.setScalar(scale);
            nodesGroup.add(collar);
          }

          // Smooth curved axon connecting brain core -> orbiting node
          const mid = slot.basePos.clone().multiplyScalar(0.54);
          mid.y += (idx % 2 === 0 ? 1 : -1) * 0.34;
          const curve = new THREE.CatmullRomCurve3([origin.clone(), mid, slot.basePos.clone()]);
          const pts = curve.getPoints(24);
          const axonGeo = new THREE.BufferGeometry().setFromPoints(pts);
          nodeGeometries.push(axonGeo);
          const axonMat = new THREE.LineBasicMaterial({
            color: colorHex,
            transparent: true,
            opacity: !node.enabled ? 0.16 : isActive ? 0.9 : slot.ring === 0 ? 0.55 : 0.24,
          });
          nodeMaterials.push(axonMat);
          nodesGroup.add(new THREE.Line(axonGeo, axonMat));

          if (node.enabled && (slot.ring === 0 || isActive || idx % 2 === 0)) {
            externalAxons.push({
              curve,
              colorHex,
              active: isActive,
              speed: isActive ? 0.85 : 0.30 + (idx % 5) * 0.04,
              phase: (idx * 0.29) % 1,
            });
          }

          if (slot.ring === 0 || isActive) {
            labeledNodes.push({
              node,
              pos: slot.basePos.clone().add(new THREE.Vector3(0, 0.22, 0)),
              borderColor: node.readOnly ? '#d97706' : meta.css,
              active: isActive,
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
          const sx = (_proj.x * 0.5 + 0.5) * w;
          const sy = (-_proj.y * 0.5 + 0.5) * h;
          el.style.transform = `translate(-50%, -100%) translate(${sx.toFixed(1)}px, ${sy.toFixed(1)}px)`;
          el.style.opacity = ln.node.enabled ? '1' : '0.5';
          el.style.pointerEvents = 'auto';
        }
      };

      const onPointerMove = (e: PointerEvent) => {
        const rect = renderer.domElement.getBoundingClientRect();
        pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
        pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
        const now = performance.now();
        if (now - lastRaycastMs < 60) return;
        lastRaycastMs = now;
        raycaster.setFromCamera(pointer, camera);
        const hits = raycaster.intersectObjects(
          pickableMeshes.map((p) => p.mesh),
          false
        );
        if (hits.length > 0) {
          const hit = pickableMeshes.find((p) => p.mesh === hits[0].object);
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
          pickableMeshes.map((p) => p.mesh),
          false
        );
        if (hits.length > 0) {
          const hit = pickableMeshes.find((p) => p.mesh === hits[0].object);
          if (hit) propsRef.current.onSelectNode(hit.node);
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

        brain.root.position.y = Math.sin(elapsed * 0.85) * 0.05;
        const breath = 1.22 * (1 + Math.sin(elapsed * 1.7) * 0.011 + energy * 0.02);
        brain.root.scale.setScalar(breath);

        // Animate crisp electric synaptic sparks gliding along real anatomical curves
        const speedBoost = state.isThinking ? 2.1 : state.isSpeaking ? 1.65 : 1.0;
        let pulseIdx = 0;
        for (let i = 0; i < brain.tracts.length; i += 1) {
          const tract = brain.tracts[i];
          for (let k = 0; k < pulsesPerTract; k += 1) {
            const u = (elapsed * tract.speed * speedBoost + tract.phaseOffset + k / pulsesPerTract) % 1;
            tract.curve.getPointAt(u, _pos);
            const s = 0.65 + Math.sin(u * Math.PI) * (0.75 + energy * 0.55);
            _scale.setScalar(s);
            _mat4.compose(_pos, _quat, _scale);
            internalPulses.setMatrixAt(pulseIdx, _mat4);

            if (state.isThinking && (i + k) % 3 === 0) {
              _color.setHex(0xea580c);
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
        sphereNodeGeo.dispose();
        boxNodeGeo.dispose();
        octNodeGeo.dispose();
        ringGeo.dispose();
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
      };
    } catch {
      setWebglError('WebGL non disponibile in questo contesto browser.');
      return;
    }
  }, []);

  const activeCount = sources.filter((s) => s.enabled).length;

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
              if (found) onSelectNode(found);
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

      {/* Subtle corner status bar on pure white — NO backdrop-blur over WebGL */}
      <div className="pointer-events-none fixed top-[60px] left-4 right-4 z-[22] flex items-center justify-between text-[10px] tracking-[0.14em] text-slate-600">
        <div className="bg-white/95 border border-slate-200 px-2.5 py-1 rounded-full shadow-xs font-bold text-slate-800">
          RETE 3D • {activeCount}/{MAX_BRAIN_NODES} NODI
        </div>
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

      {/* Quiet color legend tucked cleanly under top-left badge on desktop so it never touches ChatModule */}
      <div className="pointer-events-none fixed top-[94px] left-4 z-[18] hidden xl:flex items-center gap-2.5 text-[9px] text-slate-500 bg-white/95 border border-slate-200 px-2.5 py-1 rounded-full shadow-xs">
        <span className="inline-flex items-center gap-1">
          <span className="w-2 h-2 rounded-xs bg-sky-600" /> Progetti
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="w-2 h-2 rounded-full bg-teal-600" /> Cartelle
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="w-2 h-2 rotate-45 bg-blue-600" /> App
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="w-2 h-2 rounded-full bg-emerald-600" /> File
        </span>
        <span className="inline-flex items-center gap-1 text-amber-700">
          <span className="w-2 h-2 rounded-full border border-amber-600" /> _raw
        </span>
        <span className="text-slate-400">• Trascina 3D</span>
      </div>
    </div>
  );
}
