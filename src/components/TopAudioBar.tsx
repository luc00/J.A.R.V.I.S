import { useEffect, useRef } from 'react';

interface TopAudioBarProps {
  audioData: number[];
}

export default function TopAudioBar({ audioData }: TopAudioBarProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const dataRef = useRef(audioData);

  useEffect(() => {
    dataRef.current = audioData;
  }, [audioData]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    const draw = () => {
      const width = canvas.width;
      const height = canvas.height;
      const values = dataRef.current;
      ctx.clearRect(0, 0, width, height);

      const barWidth = 4;
      const gap = 2;
      const totalBars = Math.floor(width / (barWidth + gap));
      const center = width / 2;

      for (let i = 0; i < totalBars / 2; i++) {
        const value = values[i % Math.max(1, values.length)] || 0;
        const percent = value / 255;
        const barHeight = Math.max(2, percent * height);
        ctx.fillStyle = `rgba(2, 132, 199, ${0.28 + percent * 0.72})`;
        ctx.fillRect(center + i * (barWidth + gap), (height - barHeight) / 2, barWidth, barHeight);
        ctx.fillRect(center - (i + 1) * (barWidth + gap), (height - barHeight) / 2, barWidth, barHeight);
      }

      rafId = requestAnimationFrame(draw);
    };

    rafId = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(rafId);
  }, []);

  return (
    <canvas
      ref={canvasRef}
      width={280}
      height={32}
      className="opacity-85 max-w-full"
      aria-label="Microphone Audio Waveform"
    />
  );
}
