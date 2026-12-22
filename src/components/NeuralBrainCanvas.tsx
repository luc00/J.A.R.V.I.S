import { useEffect, useRef, useState, type MouseEvent } from 'react';
import {
  MAX_BRAIN_NODES,
  type BrainSourceCategory,
  type BrainSourceNode,
} from '../features/jarvis_abilities/secondbrain';

interface NeuralBrainCanvasProps {
  sources: BrainSourceNode[];
  activeNodeIds: string[];
  audioData: number[];
  isListening: boolean;
  isSpeaking: boolean;
  isThinking: boolean;
  intensity: number;
  width: number;
  height: number;
  onSelectNode: (node: BrainSourceNode) => void;
  onOpenSources: () => void;
}

interface CortexNeuron {
  nx: number;
  ny: number;
  phase: number;
  size: number;
  hemisphere: 'L' | 'R';
}

interface RenderedNode {
  node: BrainSourceNode;
  x: number;
  y: number;
  r: number;
  ring: 0 | 1 | 2;
}

const CATEGORY_COLORS: Record<BrainSourceCategory, { stroke: string; fill: string; glow: string; label: string }> = {
  project: { stroke: '#22d3ee', fill: '#083344', glow: 'rgba(34,211,238,0.65)', label: 'PROGETTO' },
  folder: { stroke: '#2dd4bf', fill: '#042f2e', glow: 'rgba(45,212,191,0.55)', label: 'CARTELLA' },
  app: { stroke: '#60a5fa', fill: '#172554', glow: 'rgba(96,165,250,0.6)', label: 'APP' },
  file: { stroke: '#34d399', fill: '#022c22', glow: 'rgba(52,211,153,0.6)', label: 'FILE' },
};

function seededRandom(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function generateCortexNeurons(): CortexNeuron[] {
  const rand = seededRandom(4207);
  const neurons: CortexNeuron[] = [];
  const perSide = 28; // 56 dense neurons inside central dual-lobe cortex

  for (const side of ['L', 'R'] as const) {
    const sign = side === 'L' ? -1 : 1;
    for (let i = 0; i < perSide; i += 1) {
      const angle = rand() * Math.PI * 2;
      const dist = 0.18 + Math.sqrt(rand()) * 0.8;
      const rx = 0.56 * dist * Math.cos(angle) + sign * 0.42;
      const ry = 0.88 * dist * Math.sin(angle) * (0.9 + 0.14 * Math.sin(angle * 2));
      neurons.push({
        nx: rx,
        ny: ry,
        phase: rand() * Math.PI * 2,
        size: 1.3 + rand() * 1.9,
        hemisphere: side,
      });
    }
  }
  return neurons;
}

const CORTEX_NEURONS = generateCortexNeurons();

const CORTEX_EDGES: Array<[number, number]> = (() => {
  const edges: Array<[number, number]> = [];
  for (let i = 0; i < CORTEX_NEURONS.length; i += 1) {
    const a = CORTEX_NEURONS[i];
    const dists: Array<{ j: number; d: number }> = [];
    for (let j = i + 1; j < CORTEX_NEURONS.length; j += 1) {
      const b = CORTEX_NEURONS[j];
      const d = Math.hypot(a.nx - b.nx, a.ny - b.ny);
      if (d < 0.48) dists.push({ j, d });
    }
    dists.sort((x, y) => x.d - y.d);
    for (const item of dists.slice(0, 3)) {
      edges.push([i, item.j]);
    }
  }
  return edges;
})();

// Precompute 100 orbital topology slots across 3 adaptive concentric rings:
// Ring 0 (inner): 12 priority slots with full labels
// Ring 1 (mid): 32 slots
// Ring 2 (outer): 56 slots  (12 + 32 + 56 = 100 total nodes)
const RING_CAPACITIES: readonly [number, number, number] = [12, 32, 56];

const SYNAPTIC_SLOTS = (() => {
  const rand = seededRandom(10029);
  const slots: Array<{
    ring: 0 | 1 | 2;
    angle: number;
    phase: number;
    driftSpeed: number;
  }> = [];

  for (let r = 0; r < 3; r += 1) {
    const count = RING_CAPACITIES[r];
    const angleOffset = r === 0 ? -Math.PI / 2 : r === 1 ? -Math.PI / 2 + 0.12 : -Math.PI / 2 + 0.05;
    for (let i = 0; i < count; i += 1) {
      slots.push({
        ring: r as 0 | 1 | 2,
        angle: angleOffset + (i / count) * Math.PI * 2,
        phase: rand() * Math.PI * 2,
        driftSpeed: (r === 0 ? 0.012 : r === 1 ? -0.01 : 0.008) * (0.8 + rand() * 0.4),
      });
    }
  }
  return slots;
})();

export default function NeuralBrainCanvas({
  sources,
  activeNodeIds,
  audioData,
  isListening,
  isSpeaking,
  isThinking,
  intensity,
  width,
  height,
  onSelectNode,
  onOpenSources,
}: NeuralBrainCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const renderedNodesRef = useRef<RenderedNode[]>([]);
  const [hoveredNode, setHoveredNode] = useState<BrainSourceNode | null>(null);

  const propsRef = useRef({
    sources,
    activeNodeIds,
    audioData,
    isListening,
    isSpeaking,
    isThinking,
    intensity,
    hoveredId: null as string | null,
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
      hoveredId: hoveredNode?.id ?? null,
    };
  }, [sources, activeNodeIds, audioData, isListening, isSpeaking, isThinking, intensity, hoveredNode]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.max(1, Math.floor(width * dpr));
    canvas.height = Math.max(1, Math.floor(height * dpr));
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;

    let rafId = 0;

    const draw = (timeMs: number) => {
      const t = timeMs * 0.001;
      const state = propsRef.current;

      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.clearRect(0, 0, width, height);

      const cx = width / 2;
      const cy = height / 2 - 4;
      const minDim = Math.min(width, height);
      const brainRadius = minDim * 0.21;

      const avgAudio =
        state.audioData.length > 0
          ? state.audioData.reduce((acc, v) => acc + v, 0) / state.audioData.length / 255
          : 0;
      const energy = Math.min(
        1,
        Math.max(
          state.isThinking ? 0.68 : state.isSpeaking ? 0.56 : state.isListening ? 0.36 : 0.16,
          avgAudio * 0.9 + state.intensity * 0.35
        )
      );

      // Deep radial aura
      const aura = ctx.createRadialGradient(cx, cy, brainRadius * 0.15, cx, cy, minDim * 0.62);
      if (state.isThinking) {
        aura.addColorStop(0, 'rgba(34,211,238,0.34)');
        aura.addColorStop(0.45, 'rgba(20,184,166,0.13)');
        aura.addColorStop(1, 'rgba(0,0,0,0)');
      } else if (state.isSpeaking) {
        aura.addColorStop(0, 'rgba(56,189,248,0.32)');
        aura.addColorStop(0.48, 'rgba(8,145,178,0.12)');
        aura.addColorStop(1, 'rgba(0,0,0,0)');
      } else {
        aura.addColorStop(0, 'rgba(34,211,238,0.22)');
        aura.addColorStop(0.5, 'rgba(6,78,99,0.08)');
        aura.addColorStop(1, 'rgba(0,0,0,0)');
      }
      ctx.fillStyle = aura;
      ctx.fillRect(0, 0, width, height);

      // 3 concentric orbital ellipses supporting up to 100 dynamic nodes
      const ringRadii: Array<{ rx: number; ry: number }> = [
        { rx: Math.min(width * 0.34, brainRadius * 2.45), ry: Math.min(height * 0.31, brainRadius * 1.72) },
        { rx: Math.min(width * 0.415, brainRadius * 3.15), ry: Math.min(height * 0.375, brainRadius * 2.1) },
        { rx: Math.min(width * 0.465, brainRadius * 3.72), ry: Math.min(height * 0.425, brainRadius * 2.38) },
      ];

      for (let r = 0; r < ringRadii.length; r += 1) {
        ctx.save();
        ctx.setLineDash(r === 0 ? [4, 7] : [2, 8]);
        ctx.strokeStyle = `rgba(34,211,238,${(r === 0 ? 0.16 : r === 1 ? 0.09 : 0.06) + energy * 0.08})`;
        ctx.lineWidth = r === 0 ? 1 : 0.75;
        ctx.beginPath();
        ctx.ellipse(cx, cy, ringRadii[r].rx, ringRadii[r].ry, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.restore();
      }

      // Compute all 100 neural slot screen coordinates
      const slotCoords = SYNAPTIC_SLOTS.map((slot) => {
        const rr = ringRadii[slot.ring];
        const a = slot.angle + t * slot.driftSpeed;
        const wob = Math.sin(t * 0.55 + slot.phase) * (slot.ring === 0 ? 0.018 : 0.012);
        return {
          x: cx + Math.cos(a) * rr.rx * (1 + wob),
          y: cy + Math.sin(a) * rr.ry * (1 + wob),
          ring: slot.ring,
          phase: slot.phase,
        };
      });

      // Draw crisp ambient synaptic lattice across the 100 slots (subtle, zero clutter)
      ctx.strokeStyle = 'rgba(34,211,238,0.065)';
      ctx.lineWidth = 0.65;
      for (let i = 0; i < slotCoords.length; i += 1) {
        const p = slotCoords[i];
        const nextIdx = i < 12 ? (i + 1) % 12 : i < 44 ? 12 + ((i - 12 + 1) % 32) : 44 + ((i - 44 + 1) % 56);
        const q = slotCoords[nextIdx];
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(q.x, q.y);
        ctx.stroke();

        // Cross-ring synaptic bridges
        if (i < 12) {
          const midTarget = slotCoords[12 + ((i * 3) % 32)];
          ctx.beginPath();
          ctx.moveTo(p.x, p.y);
          ctx.lineTo(midTarget.x, midTarget.y);
          ctx.stroke();
        } else if (i < 44 && i % 2 === 0) {
          const outerTarget = slotCoords[44 + (((i - 12) * 2) % 56)];
          ctx.beginPath();
          ctx.moveTo(p.x, p.y);
          ctx.lineTo(outerTarget.x, outerTarget.y);
          ctx.stroke();
        }
      }

      // Draw standby neural capacity dots across all 100 slots
      const visibleSources = state.sources.slice(0, MAX_BRAIN_NODES);
      const occupiedSlotSet = new Set<number>();
      const sourceSlotIndices: number[] = [];

      if (visibleSources.length <= 12) {
        // Space Ring-0 nodes evenly all around the brain for visual balance
        const count = Math.max(1, visibleSources.length);
        for (let i = 0; i < visibleSources.length; i += 1) {
          const slotIdx = Math.round((i / count) * 12) % 12;
          occupiedSlotSet.add(slotIdx);
          sourceSlotIndices.push(slotIdx);
        }
      } else {
        for (let i = 0; i < visibleSources.length; i += 1) {
          occupiedSlotSet.add(i);
          sourceSlotIndices.push(i);
        }
      }

      for (let i = 0; i < slotCoords.length; i += 1) {
        if (occupiedSlotSet.has(i)) continue;
        const sc = slotCoords[i];
        const blink = (Math.sin(t * 2.1 + sc.phase) + 1) * 0.5;
        ctx.beginPath();
        ctx.fillStyle = `rgba(34,211,238,${0.14 + blink * (0.28 + energy * 0.28)})`;
        ctx.arc(sc.x, sc.y, sc.ring === 0 ? 2.6 : sc.ring === 1 ? 1.8 : 1.35, 0, Math.PI * 2);
        ctx.fill();
      }

      // Map authorized sources onto orbital slots (up to 100 nodes)
      const rendered: RenderedNode[] = [];
      for (let i = 0; i < visibleSources.length; i += 1) {
        const node = visibleSources[i];
        const sc = slotCoords[sourceSlotIndices[i]];
        const isActive = state.activeNodeIds.includes(node.id);
        const isHovered = state.hoveredId === node.id;
        const baseR = sc.ring === 0 ? 9.5 : sc.ring === 1 ? 6.2 : 4.2;
        rendered.push({
          node,
          x: sc.x,
          y: sc.y,
          r: isHovered ? baseR + 3.5 : isActive ? baseR + 2.5 : baseR,
          ring: sc.ring,
        });
      }
      renderedNodesRef.current = rendered;

      // Curved synaptic axons linking brain core -> authorized nodes
      for (let i = 0; i < rendered.length; i += 1) {
        const rn = rendered[i];
        const style = CATEGORY_COLORS[rn.node.category];
        const isActive = state.activeNodeIds.includes(rn.node.id);
        const isHovered = state.hoveredId === rn.node.id;
        const midX = (cx + rn.x) / 2;
        const midY = (cy + rn.y) / 2;
        const dx = rn.x - cx;
        const dy = rn.y - cy;
        const curveSign = i % 2 === 0 ? 1 : -1;
        const ctrlX = midX - dy * 0.12 * curveSign;
        const ctrlY = midY + dx * 0.12 * curveSign;

        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.quadraticCurveTo(ctrlX, ctrlY, rn.x, rn.y);
        if (!rn.node.enabled) {
          ctx.strokeStyle = 'rgba(100,116,139,0.22)';
          ctx.lineWidth = 0.8;
          ctx.setLineDash([3, 5]);
        } else if (isActive || isHovered) {
          ctx.strokeStyle = style.stroke;
          ctx.lineWidth = 2;
          ctx.setLineDash([]);
        } else {
          ctx.strokeStyle = rn.ring === 0 ? `${style.stroke}52` : `${style.stroke}28`;
          ctx.lineWidth = rn.ring === 0 ? 1.05 : 0.7;
          ctx.setLineDash([]);
        }
        ctx.stroke();
        ctx.setLineDash([]);

        // Traveling synaptic impulse (all ring-0 nodes + any active/hovered node + sampled outer nodes)
        if (rn.node.enabled && (rn.ring === 0 || isActive || isHovered || i % 3 === 0)) {
          const speed = isActive ? 1.05 : state.isThinking ? 0.65 : 0.28;
          const u = (t * speed + i * 0.23) % 1;
          const inv = 1 - u;
          const px = inv * inv * cx + 2 * inv * u * ctrlX + u * u * rn.x;
          const py = inv * inv * cy + 2 * inv * u * ctrlY + u * u * rn.y;

          ctx.beginPath();
          ctx.fillStyle = rn.node.readOnly ? '#f59e0b' : style.stroke;
          ctx.shadowColor = rn.node.readOnly ? 'rgba(245,158,11,0.9)' : style.glow;
          ctx.shadowBlur = isActive ? 14 : 7;
          ctx.arc(px, py, isActive ? 3 : rn.ring === 0 ? 2 : 1.5, 0, Math.PI * 2);
          ctx.fill();
          ctx.shadowBlur = 0;
        }
      }

      // Central reasoning brain cortex (two organic hemispheres, 56 neurons)
      const pulseScale = 1 + Math.sin(t * 2.4) * 0.03 + energy * 0.07;
      const proj = CORTEX_NEURONS.map((n) => ({
        x: cx + n.nx * brainRadius * pulseScale + Math.sin(t * 1.4 + n.phase) * 1.25,
        y: cy + n.ny * brainRadius * pulseScale + Math.cos(t * 1.2 + n.phase) * 1.25,
        size: n.size,
        phase: n.phase,
      }));

      for (const sign of [-1, 1]) {
        ctx.beginPath();
        ctx.ellipse(
          cx + sign * brainRadius * 0.42 * pulseScale,
          cy,
          brainRadius * 0.56 * pulseScale,
          brainRadius * 0.84 * pulseScale,
          sign * 0.08,
          0,
          Math.PI * 2
        );
        ctx.fillStyle = 'rgba(8,51,68,0.38)';
        ctx.strokeStyle = `rgba(34,211,238,${0.34 + energy * 0.28})`;
        ctx.lineWidth = 1.2;
        ctx.fill();
        ctx.stroke();
      }

      for (let i = 0; i < CORTEX_EDGES.length; i += 1) {
        const [ai, bi] = CORTEX_EDGES[i];
        const a = proj[ai];
        const b = proj[bi];
        const fire = (Math.sin(t * 3.1 + i * 0.65) + 1) * 0.5;
        const alpha = 0.13 + fire * (0.28 + energy * 0.34);
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.strokeStyle =
          fire > 0.86 && (state.isThinking || state.isSpeaking)
            ? `rgba(165,243,252,${Math.min(0.95, alpha + 0.25)})`
            : `rgba(34,211,238,${alpha})`;
        ctx.lineWidth = fire > 0.85 ? 1.3 : 0.68;
        ctx.stroke();
      }

      for (let i = 0; i < proj.length; i += 1) {
        const p = proj[i];
        const glow = (Math.sin(t * 3.4 + p.phase) + 1) * 0.5;
        ctx.beginPath();
        ctx.fillStyle = glow > 0.78 ? '#e0f2fe' : '#22d3ee';
        ctx.shadowColor = 'rgba(34,211,238,0.85)';
        ctx.shadowBlur = glow * (6 + energy * 9);
        ctx.arc(p.x, p.y, p.size * (0.85 + glow * 0.35), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.shadowBlur = 0;

      // Central core ring
      const coreR = brainRadius * (0.29 + energy * 0.1);
      ctx.beginPath();
      ctx.arc(cx, cy, coreR, 0, Math.PI * 2);
      ctx.strokeStyle = state.isThinking
        ? 'rgba(245,158,11,0.75)'
        : state.isSpeaking
          ? 'rgba(125,211,252,0.9)'
          : 'rgba(34,211,238,0.75)';
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(cx, cy, coreR + 6, t * 1.4, t * 1.4 + Math.PI * 0.65);
      ctx.strokeStyle = state.isThinking ? 'rgba(251,191,36,0.75)' : 'rgba(45,212,191,0.75)';
      ctx.lineWidth = 1.6;
      ctx.stroke();

      // Render authorized nodes (with smart anti-clutter labeling)
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      for (const rn of rendered) {
        const style = CATEGORY_COLORS[rn.node.category];
        const isActive = state.activeNodeIds.includes(rn.node.id);
        const isHovered = state.hoveredId === rn.node.id;

        if (!rn.node.enabled) {
          ctx.beginPath();
          ctx.arc(rn.x, rn.y, rn.r, 0, Math.PI * 2);
          ctx.fillStyle = '#0f172a';
          ctx.strokeStyle = '#475569';
          ctx.lineWidth = 1.1;
          ctx.fill();
          ctx.stroke();
        } else {
          ctx.beginPath();
          ctx.arc(rn.x, rn.y, rn.r, 0, Math.PI * 2);
          ctx.fillStyle = style.fill;
          ctx.strokeStyle = rn.node.readOnly ? '#f59e0b' : style.stroke;
          ctx.lineWidth = isActive || isHovered ? 2.3 : rn.ring === 0 ? 1.7 : 1.25;
          ctx.shadowColor = rn.node.readOnly ? 'rgba(245,158,11,0.6)' : style.glow;
          ctx.shadowBlur = isActive || isHovered ? 15 : rn.ring === 0 ? 8 : 5;
          ctx.fill();
          ctx.stroke();
          ctx.shadowBlur = 0;

          if (rn.ring === 0 || isHovered || isActive) {
            ctx.fillStyle = rn.node.readOnly ? '#fcd34d' : style.stroke;
            ctx.beginPath();
            if (rn.node.category === 'project') {
              ctx.rect(rn.x - 3, rn.y - 3, 6, 6);
            } else if (rn.node.category === 'folder') {
              ctx.rect(rn.x - 4, rn.y - 2.5, 8, 5);
            } else if (rn.node.category === 'app') {
              ctx.moveTo(rn.x, rn.y - 4.2);
              ctx.lineTo(rn.x + 4.2, rn.y);
              ctx.lineTo(rn.x, rn.y + 4.2);
              ctx.lineTo(rn.x - 4.2, rn.y);
              ctx.closePath();
            } else {
              ctx.arc(rn.x, rn.y, 3.2, 0, Math.PI * 2);
            }
            ctx.fill();
          }
        }

        // Permanent labels only on Ring 0 (inner 12) + any hovered/active node to prevent overlap at 100 nodes
        if (rn.ring === 0 || isHovered || isActive) {
          const shortName = rn.node.name.length > 22 ? `${rn.node.name.slice(0, 21)}…` : rn.node.name;
          ctx.font = isHovered || isActive ? 'bold 10px "Share Tech Mono", monospace' : '10px "Share Tech Mono", monospace';
          ctx.fillStyle = !rn.node.enabled ? '#64748b' : rn.node.readOnly ? '#fde68a' : '#e0f2fe';
          ctx.fillText(shortName, rn.x, rn.y + rn.r + 4);
        }
      }

      // Core label
      ctx.font = 'bold 9px "Share Tech Mono", monospace';
      ctx.fillStyle = state.isThinking ? '#fbbf24' : '#67e8f9';
      ctx.textBaseline = 'middle';
      ctx.fillText(
        state.isThinking ? 'RAGIONO' : state.isSpeaking ? 'VOCE' : state.isListening ? 'ASCOLTO' : 'JARVIS',
        cx,
        cy
      );

      ctx.restore();
      rafId = requestAnimationFrame(draw);
    };

    rafId = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(rafId);
  }, [width, height]);

  const findHitNode = (e: MouseEvent<HTMLCanvasElement>): BrainSourceNode | null => {
    const rect = e.currentTarget.getBoundingClientRect();
    const mx = e.clientX - rect.left;
    const my = e.clientY - rect.top;
    for (let i = renderedNodesRef.current.length - 1; i >= 0; i -= 1) {
      const rn = renderedNodesRef.current[i];
      if (Math.hypot(mx - rn.x, my - rn.y) <= rn.r + 9) {
        return rn.node;
      }
    }
    return null;
  };

  const activeCount = sources.filter((s) => s.enabled).length;

  return (
    <div className="relative w-full h-full flex flex-col items-center justify-center select-none">
      <canvas
        ref={canvasRef}
        onMouseMove={(e) => setHoveredNode(findHitNode(e))}
        onMouseLeave={() => setHoveredNode(null)}
        onClick={(e) => {
          const hit = findHitNode(e);
          if (hit) onSelectNode(hit);
        }}
        className={`w-full h-full ${hoveredNode ? 'cursor-pointer' : 'cursor-default'}`}
        aria-label="Rete neurale J.A.R.V.I.S fino a 100 nodi autorizzati"
      />

      {/* Top micro status inside neural viewport */}
      <div className="pointer-events-none absolute top-2.5 left-3.5 right-3.5 flex items-center justify-between text-[10px] tracking-widest">
        <span className="text-cyan-300/90 font-bold">
          RETE NEURALE • {activeCount}/{MAX_BRAIN_NODES} NODI
        </span>
        <span className="text-cyan-500/80 hidden sm:inline">
          {isThinking ? 'ELABORAZIONE SINAPTICA' : isSpeaking ? 'VOCE MASCHILE ATTIVA' : isListening ? 'MICROFONO ATTIVO' : 'CAPACITÀ 100 NODI'}
        </span>
      </div>

      {/* Hover tooltip */}
      {hoveredNode && (
        <div className="pointer-events-none absolute top-8 left-1/2 -translate-x-1/2 px-2.5 py-1 rounded bg-black/92 border border-cyan-400/50 text-[10px] text-cyan-100 shadow-lg whitespace-nowrap z-20">
          <span className="font-bold text-cyan-300">{hoveredNode.name}</span>
          <span className="mx-1.5 text-cyan-700">|</span>
          <span>{CATEGORY_COLORS[hoveredNode.category].label}</span>
          {hoveredNode.readOnly && <span className="ml-1.5 text-amber-400">• _raw SOLA LETTURA</span>}
          {!hoveredNode.enabled && <span className="ml-1.5 text-slate-400">• DISATTIVO</span>}
        </div>
      )}

      {/* Legend + quick add button */}
      <div className="absolute bottom-2 left-3 right-3 flex items-center justify-between gap-2 text-[9px] text-cyan-200/75">
        <div className="flex items-center gap-2.5 flex-wrap pointer-events-none">
          <span className="inline-flex items-center gap-1">
            <span className="w-2 h-2 rounded-xs bg-cyan-400" /> Progetti
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="w-2 h-2 rounded-xs bg-teal-400" /> Cartelle
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="w-2 h-2 rotate-45 bg-blue-400" /> App
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="w-2 h-2 rounded-full bg-emerald-400" /> File
          </span>
          <span className="inline-flex items-center gap-1 text-amber-300">
            <span className="w-2 h-2 rounded-full border border-amber-400" /> _raw
          </span>
        </div>
        <button
          type="button"
          onClick={onOpenSources}
          className="pointer-events-auto px-2 py-0.5 rounded border border-cyan-500/40 bg-cyan-950/70 hover:bg-cyan-900/70 text-cyan-200 text-[9px] tracking-wider uppercase transition-colors cursor-pointer"
        >
          + Gestisci Fonti
        </button>
      </div>
    </div>
  );
}
