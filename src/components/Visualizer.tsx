import { useEffect, useRef } from 'react';
import { motion } from 'framer-motion';

interface VisualizerProps {
  audioData: number[];
  isListening: boolean;
  isSpeaking?: boolean;
  intensity?: number;
  width?: number;
  height?: number;
}

export default function Visualizer({
  audioData,
  isListening,
  isSpeaking = false,
  intensity = 0,
  width = 550,
  height = 350,
}: VisualizerProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const audioDataRef = useRef(audioData);
  const intensityRef = useRef(intensity);
  const isListeningRef = useRef(isListening);
  const isSpeakingRef = useRef(isSpeaking);

  useEffect(() => {
    audioDataRef.current = audioData;
    intensityRef.current = intensity;
    isListeningRef.current = isListening;
    isSpeakingRef.current = isSpeaking;
  }, [audioData, intensity, isListening, isSpeaking]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let animationId = 0;

    const draw = () => {
      const w = canvas.width;
      const h = canvas.height;
      const centerX = w / 2;
      const centerY = h / 2;
      const now = Date.now() / 1000;
      const amp = intensityRef.current;
      const active = isListeningRef.current || isSpeakingRef.current;
      const speaking = isSpeakingRef.current;
      const samples = audioDataRef.current;

      const baseRadius = Math.min(w, h) * 0.28;
      const breath = Math.sin(now * (speaking ? 4.5 : 2)) * (speaking ? 7 : 4.5);
      const radius = baseRadius + amp * 36 + (active ? breath * 0.5 : breath);

      ctx.clearRect(0, 0, w, h);

      // Subtle outer dashed telemetry ring
      ctx.save();
      ctx.translate(centerX, centerY);
      ctx.rotate(now * 0.14);
      ctx.beginPath();
      ctx.setLineDash([6, 12]);
      ctx.arc(0, 0, baseRadius + 38, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(6, 182, 212, 0.22)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.restore();

      // Inner subtle ring
      ctx.beginPath();
      ctx.arc(centerX, centerY, Math.max(20, radius - 14), 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(6, 182, 212, 0.16)';
      ctx.lineWidth = 2;
      ctx.stroke();

      // Radial frequency ticks
      const tickCount = 48;
      for (let i = 0; i < tickCount; i++) {
        const angle = (i / tickCount) * Math.PI * 2 - Math.PI / 2;
        const val = (samples[i % Math.max(1, samples.length)] || 0) / 255;
        const idleWave = 0.12 + Math.max(0, Math.sin(now * 2.4 + i * 0.45)) * 0.16;
        const barLen = (active ? Math.max(val, 0.08) : idleWave) * 26;
        const r0 = radius + 8;
        const r1 = r0 + barLen;

        ctx.beginPath();
        ctx.moveTo(centerX + Math.cos(angle) * r0, centerY + Math.sin(angle) * r0);
        ctx.lineTo(centerX + Math.cos(angle) * r1, centerY + Math.sin(angle) * r1);
        ctx.strokeStyle = speaking
          ? `rgba(103, 232, 249, ${0.35 + val * 0.65})`
          : `rgba(34, 211, 238, ${active ? 0.4 + val * 0.6 : 0.28})`;
        ctx.lineWidth = 2;
        ctx.stroke();
      }

      // Primary glowing ring (original A.D.A signature)
      ctx.beginPath();
      ctx.arc(centerX, centerY, radius, 0, Math.PI * 2);
      ctx.strokeStyle = speaking
        ? 'rgba(103, 232, 249, 0.95)'
        : active
          ? 'rgba(34, 211, 238, 0.85)'
          : 'rgba(34, 211, 238, 0.55)';
      ctx.lineWidth = 4;
      ctx.shadowBlur = active ? 24 : 18;
      ctx.shadowColor = '#22d3ee';
      ctx.stroke();
      ctx.shadowBlur = 0;

      // Secondary counter-arc
      ctx.save();
      ctx.translate(centerX, centerY);
      ctx.rotate(-now * 0.35);
      ctx.beginPath();
      ctx.arc(0, 0, radius - 22, 0.2, Math.PI * 0.72);
      ctx.strokeStyle = 'rgba(34, 211, 238, 0.38)';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, radius - 22, Math.PI + 0.2, Math.PI * 1.72);
      ctx.stroke();
      ctx.restore();

      animationId = requestAnimationFrame(draw);
    };

    animationId = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(animationId);
  }, [width, height]);

  return (
    <div className="relative flex items-center justify-center select-none" style={{ width, height }}>
      <div className="absolute inset-0 flex flex-col items-center justify-center z-10 pointer-events-none">
        <motion.div
          animate={{ scale: isSpeaking ? [1, 1.09, 1] : isListening ? [1, 1.05, 1] : 1 }}
          transition={{ duration: isSpeaking ? 0.9 : 2, repeat: Infinity, ease: 'easeInOut' }}
          className="text-cyan-100 font-bold tracking-[0.22em] pl-[0.22em] drop-shadow-[0_0_16px_rgba(34,211,238,0.85)]"
          style={{ fontSize: Math.max(24, Math.min(width, height) * 0.11) }}
        >
          A.D.A
        </motion.div>
        <div className="text-[10px] tracking-[0.28em] text-cyan-400/70 uppercase mt-1">
          {isSpeaking ? 'VOCALIZING' : isListening ? 'LISTENING' : 'STANDBY'}
        </div>
      </div>
      <canvas ref={canvasRef} className="w-full h-full block" aria-label="A.D.A Core Audio Visualizer" />
    </div>
  );
}
