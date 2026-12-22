import { useEffect, useMemo, useRef, useState, type MouseEvent } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { Box, Download, Layers, Printer, RotateCw, Sparkles, X } from 'lucide-react';
import type { CadRetryInfo, CadSpec, Position } from '../types/ada';
import { buildThreeGroupFromSpec, computeSpecBounds, downloadCadStl } from '../utils/cadBuilder';

interface CadWindowProps {
  spec: CadSpec;
  isGenerating: boolean;
  thoughts: string[];
  error: string | null;
  retryInfo: CadRetryInfo;
  position: Position;
  width: number;
  height: number;
  zIndex: number;
  onMouseDown: (e: MouseEvent<HTMLDivElement>) => void;
  onClose: () => void;
  onGenerate: (prompt: string) => void;
  onIterate: (prompt: string) => void;
  onSendToPrinter: (spec: CadSpec) => void;
}

export default function CadWindow({
  spec,
  isGenerating,
  thoughts,
  error,
  retryInfo,
  position,
  width,
  height,
  zIndex,
  onMouseDown,
  onClose,
  onGenerate,
  onIterate,
  onSendToPrinter,
}: CadWindowProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const thoughtsEndRef = useRef<HTMLDivElement | null>(null);
  const [modalMode, setModalMode] = useState<'none' | 'new' | 'iterate'>('none');
  const [prompt, setPrompt] = useState('');
  const [wireframe, setWireframe] = useState(false);
  const [autoRotate, setAutoRotate] = useState(true);
  const [webglError, setWebglError] = useState<string | null>(null);
  const [exportNotice, setExportNotice] = useState<string | null>(null);

  const controlsRef = useRef<OrbitControls | null>(null);
  const modelRootRef = useRef<THREE.Group | null>(null);
  const loadingMeshRef = useRef<THREE.Mesh | null>(null);
  const renderRef = useRef<(() => void) | null>(null);
  const isGeneratingRef = useRef(isGenerating);
  const autoRotateRef = useRef(autoRotate);

  useEffect(() => {
    isGeneratingRef.current = isGenerating;
    if (loadingMeshRef.current) loadingMeshRef.current.visible = isGenerating;
    if (modelRootRef.current) modelRootRef.current.visible = !isGenerating;
    renderRef.current?.();
  }, [isGenerating]);

  useEffect(() => {
    autoRotateRef.current = autoRotate;
    if (controlsRef.current) controlsRef.current.autoRotate = autoRotate;
  }, [autoRotate]);

  useEffect(() => {
    thoughtsEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [thoughts]);

  const bounds = useMemo(() => computeSpecBounds(spec), [spec]);

  // Mount Three.js scene once
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'low-power' });
    } catch {
      setWebglError('WebGL unavailable in this browser context. Parametric STL export still works.');
      return;
    }

    const w = Math.max(100, container.clientWidth);
    const h = Math.max(100, container.clientHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    renderer.setSize(w, h);
    renderer.setClearColor('#f8fafc', 1);
    renderer.shadowMap.enabled = false;
    renderer.domElement.setAttribute('data-testid', 'cad-webgl-canvas');
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.fog = new THREE.Fog('#f8fafc', 100, 230);

    const camera = new THREE.PerspectiveCamera(42, w / h, 0.5, 500);
    camera.position.set(42, 34, 48);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.autoRotate = autoRotateRef.current;
    controls.autoRotateSpeed = 1.4;
    controls.target.set(0, 12, 0);
    controlsRef.current = controls;

    // Clean studio lighting (zero external HDR network fetches)
    const hemi = new THREE.HemisphereLight('#ffffff', '#cbd5e1', 1.25);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight('#fffaf0', 1.55);
    keyLight.position.set(35, 60, 40);
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight('#0284c7', 0.75);
    rimLight.position.set(-40, 20, -35);
    scene.add(rimLight);

    const grid = new THREE.GridHelper(120, 24, '#94a3b8', '#e2e8f0');
    (grid.material as THREE.Material).opacity = 0.85;
    (grid.material as THREE.Material).transparent = true;
    scene.add(grid);

    const modelRoot = new THREE.Group();
    scene.add(modelRoot);
    modelRootRef.current = modelRoot;

    const loadingGeo = new THREE.BoxGeometry(16, 16, 16);
    const loadingMat = new THREE.MeshStandardMaterial({
      color: '#22d3ee',
      wireframe: true,
      emissive: '#06b6d4',
      emissiveIntensity: 0.7,
    });
    const loadingMesh = new THREE.Mesh(loadingGeo, loadingMat);
    loadingMesh.position.set(0, 12, 0);
    loadingMesh.visible = isGeneratingRef.current;
    scene.add(loadingMesh);
    loadingMeshRef.current = loadingMesh;

    const renderFrame = () => {
      renderer.render(scene, camera);
    };
    renderRef.current = renderFrame;

    let rafId = 0;
    let lastTick = 0;
    const isSoftwareGl = /swiftshader|llvmpipe|software/i.test(
      (() => {
        try {
          const gl = renderer.getContext();
          const dbg = gl.getExtension('WEBGL_debug_renderer_info');
          return dbg ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL)) : '';
        } catch {
          return '';
        }
      })()
    );

    const animate = (ts: number) => {
      rafId = requestAnimationFrame(animate);
      // Throttle software WebGL lightly so headless screenshots never stall
      if (isSoftwareGl && ts - lastTick < 50) return;
      lastTick = ts;

      if (loadingMesh.visible) {
        loadingMesh.rotation.x += 0.025;
        loadingMesh.rotation.y += 0.032;
      }
      controls.update();
      renderFrame();
    };
    rafId = requestAnimationFrame(animate);

    const resizeObserver = new ResizeObserver(() => {
      if (!container) return;
      const nw = Math.max(100, container.clientWidth);
      const nh = Math.max(100, container.clientHeight);
      camera.aspect = nw / nh;
      camera.updateProjectionMatrix();
      renderer.setSize(nw, nh);
      renderFrame();
    });
    resizeObserver.observe(container);

    return () => {
      cancelAnimationFrame(rafId);
      resizeObserver.disconnect();
      controls.dispose();
      loadingGeo.dispose();
      loadingMat.dispose();
      renderer.dispose();
      modelRootRef.current = null;
      loadingMeshRef.current = null;
      controlsRef.current = null;
      renderRef.current = null;
    };
  }, []);

  // Rebuild 3D geometry whenever spec or wireframe changes
  useEffect(() => {
    const root = modelRootRef.current;
    if (!root) return;

    while (root.children.length > 0) {
      const child = root.children[0];
      root.remove(child);
      child.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.geometry.dispose();
          if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
          else obj.material.dispose();
        }
      });
    }

    const assembled = buildThreeGroupFromSpec(spec, wireframe);
    root.add(assembled);
    root.visible = !isGenerating;

    if (controlsRef.current) {
      const box = new THREE.Box3().setFromObject(assembled);
      const sphere = new THREE.Sphere();
      box.getBoundingSphere(sphere);
      const center = sphere.center;
      const radius = Math.max(8, sphere.radius);
      const fovRad = THREE.MathUtils.degToRad(42);
      const dist = (radius / Math.sin(fovRad / 2)) * 1.28;
      controlsRef.current.target.set(center.x, center.y, center.z);
      controlsRef.current.object.position.set(
        center.x + dist * 0.62,
        center.y + dist * 0.42,
        center.z + dist * 0.72
      );
      controlsRef.current.update();
    }
    renderRef.current?.();
  }, [spec, wireframe, isGenerating, bounds]);

  const submitPrompt = () => {
    const clean = prompt.trim();
    if (!clean) return;
    if (modalMode === 'new') onGenerate(clean);
    else if (modalMode === 'iterate') onIterate(clean);
    setPrompt('');
    setModalMode('none');
  };

  const handleDownloadStl = () => {
    const filename = downloadCadStl(spec);
    setExportNotice(`Exported ${filename}`);
    setTimeout(() => setExportNotice(null), 2600);
  };

  return (
    <section
      id="cad"
      aria-label="3D CAD Prototype Window"
      onMouseDown={onMouseDown}
      className="absolute flex flex-col bg-white border border-slate-200 shadow-[0_14px_45px_rgba(15,23,42,0.12)] overflow-hidden rounded-2xl pointer-events-auto max-w-[calc(100vw-20px)] max-h-[calc(100vh-90px)]"
      style={{
        left: position.x,
        top: position.y,
        transform: 'translate(-50%, -50%)',
        width,
        height,
        zIndex,
      }}
    >
      {/* Drag Handle Header */}
      <div
        data-drag-handle
        className="h-9 bg-slate-50 border-b border-slate-200 flex items-center justify-between px-3 cursor-grab active:cursor-grabbing shrink-0 select-none"
      >
        <div className="flex items-center gap-2 text-xs font-bold tracking-widest text-slate-900">
          <Box size={14} className="text-sky-600" />
          <span>CAD PROTOTYPE</span>
          <span className="text-[10px] text-slate-500 font-normal">v{spec.version}</span>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setWireframe((v) => !v)}
            title="Toggle Wireframe"
            aria-label="Toggle CAD Wireframe"
            className={`px-1.5 py-1 rounded text-[10px] border transition-colors cursor-pointer ${
              wireframe
                ? 'border-sky-500 bg-sky-50 text-sky-700'
                : 'border-slate-200 bg-white text-slate-500 hover:text-sky-700'
            }`}
          >
            <Layers size={12} />
          </button>
          <button
            type="button"
            onClick={() => setAutoRotate((v) => !v)}
            title="Toggle Auto-Rotate"
            aria-label="Toggle CAD Auto-Rotate"
            className={`px-1.5 py-1 rounded text-[10px] border transition-colors cursor-pointer ${
              autoRotate
                ? 'border-sky-500 bg-sky-50 text-sky-700'
                : 'border-slate-200 bg-white text-slate-500 hover:text-sky-700'
            }`}
          >
            <RotateCw size={12} />
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close CAD window"
            className="text-slate-500 hover:text-red-600 hover:bg-red-50 p-1 rounded transition-colors cursor-pointer"
          >
            <X size={14} />
          </button>
        </div>
      </div>

      {/* Main 3D Viewport */}
      <div className="relative flex-1 min-h-0 bg-slate-50">
        <div ref={mountRef} className="w-full h-full" />

        {webglError && (
          <div className="absolute inset-0 flex items-center justify-center p-6 bg-white/95 text-center">
            <div className="text-xs text-slate-600 space-y-2 max-w-xs">
              <Box className="mx-auto text-sky-600" size={28} />
              <p>{webglError}</p>
            </div>
          </div>
        )}

        {/* Top action toolbar */}
        <div className="absolute top-2.5 left-2.5 z-10 flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => setModalMode('new')}
            className="bg-white/95 hover:bg-sky-50 text-sky-700 text-[11px] font-bold px-2.5 py-1 rounded border border-slate-200 flex items-center gap-1 cursor-pointer shadow-xs"
          >
            <Sparkles size={11} /> NEW
          </button>
          <button
            type="button"
            onClick={() => setModalMode('iterate')}
            className="bg-white/95 hover:bg-sky-50 text-sky-700 text-[11px] font-bold px-2.5 py-1 rounded border border-slate-200 cursor-pointer shadow-xs"
          >
            ITERATE
          </button>
          <button
            type="button"
            onClick={handleDownloadStl}
            className="bg-white/95 hover:bg-slate-100 text-slate-700 text-[11px] font-bold px-2.5 py-1 rounded border border-slate-200 flex items-center gap-1 cursor-pointer shadow-xs"
          >
            <Download size={11} /> STL
          </button>
          <button
            type="button"
            onClick={() => onSendToPrinter(spec)}
            className="bg-emerald-50 hover:bg-emerald-100 text-emerald-700 text-[11px] font-bold px-2.5 py-1 rounded border border-emerald-200 flex items-center gap-1 cursor-pointer shadow-xs"
          >
            <Printer size={11} /> PRINT
          </button>
        </div>

        {/* Export / error badges */}
        {exportNotice && (
          <div className="absolute top-11 left-2.5 z-10 text-[11px] px-2.5 py-1 rounded bg-emerald-50 border border-emerald-200 text-emerald-700">
            {exportNotice}
          </div>
        )}

        {error && !isGenerating && (
          <div className="absolute bottom-9 left-2.5 right-2.5 z-10 text-[11px] px-3 py-2 rounded bg-red-50 border border-red-200 text-red-700">
            {error}
          </div>
        )}

        {/* Designer Thinking Stream Panel */}
        {isGenerating && (
          <div className="absolute inset-y-0 right-0 w-[44%] min-w-[180px] p-3 bg-white/95 border-l border-emerald-200 flex flex-col z-20">
            <div className="flex items-center justify-between mb-2">
              <h4 className="text-emerald-700 text-[10px] font-mono tracking-widest uppercase font-bold">
                Designer Thinking...
              </h4>
              <span className="text-[10px] px-1.5 py-0.5 rounded bg-sky-50 text-sky-700 font-bold">
                {retryInfo.attempt}/{retryInfo.maxAttempts}
              </span>
            </div>
            <div className="flex-1 overflow-y-auto text-slate-700 text-[11px] font-mono space-y-1.5 custom-scrollbar">
              {thoughts.map((line, idx) => (
                <div key={idx} className="leading-snug border-l border-emerald-400 pl-2">
                  {line}
                </div>
              ))}
              <div ref={thoughtsEndRef} />
            </div>
          </div>
        )}

        {/* New / Iterate Prompt Modal */}
        {modalMode !== 'none' && (
          <div className="absolute inset-0 z-30 bg-white/85 flex items-center justify-center p-4">
            <div className="bg-white border border-slate-200 rounded-xl p-4 w-full max-w-sm shadow-lg">
              <h3 className="text-slate-900 text-xs font-bold tracking-widest uppercase mb-2">
                {modalMode === 'new' ? 'New Parametric Design' : `Refine: ${spec.name}`}
              </h3>
              <label htmlFor="cad-prompt-textarea" className="sr-only">
                CAD Design Prompt
              </label>
              <textarea
                id="cad-prompt-textarea"
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                placeholder={
                  modalMode === 'new'
                    ? 'e.g., Planetary gear housing with mounting ears...'
                    : 'e.g., Make the hex head thinner and widen the flange...'
                }
                className="w-full bg-slate-50 border border-slate-200 rounded-lg p-2.5 text-slate-900 text-xs mb-3 focus:outline-none focus:border-sky-500 h-24 resize-none"
                autoFocus
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    submitPrompt();
                  }
                }}
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setModalMode('none')}
                  className="text-slate-500 hover:text-slate-900 text-xs px-3 py-1.5 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={submitPrompt}
                  disabled={!prompt.trim()}
                  className="bg-sky-600 hover:bg-sky-700 disabled:opacity-40 text-white text-xs font-bold px-3.5 py-1.5 rounded-lg cursor-pointer"
                >
                  {modalMode === 'new' ? 'Generate' : 'Update'}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Bottom HUD readout */}
        <div className="absolute bottom-0 inset-x-0 px-3 py-1.5 bg-white/90 border-t border-slate-200 flex items-center justify-between text-[10px] font-mono pointer-events-none">
          <span className="text-slate-800 font-bold truncate max-w-[60%]">
            {spec.name} • {spec.parts.length} parts
          </span>
          <span className="text-slate-500">
            {bounds.size[0]}×{bounds.size[1]}×{bounds.size[2]} mm
          </span>
        </div>
      </div>
    </section>
  );
}
