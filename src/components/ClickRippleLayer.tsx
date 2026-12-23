import { useEffect, useRef } from 'react';

/**
 * Lightweight, zero-re-render global click ripple effect for every enabled button.
 * Uses pure compositor-only CSS transform/opacity animations and respects reduced motion.
 */
export default function ClickRippleLayer() {
  const hostRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) return;

    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as HTMLElement | null;
      const btn = target?.closest('button');
      if (!btn || btn.disabled || btn.getAttribute('aria-disabled') === 'true') return;
      const host = hostRef.current;
      if (!host) return;

      const ring = document.createElement('span');
      ring.className = 'jarvis-click-ripple';
      const size = Math.max(36, Math.min(72, Math.max(btn.offsetWidth, btn.offsetHeight) * 0.72));
      ring.style.width = `${size}px`;
      ring.style.height = `${size}px`;
      ring.style.left = `${e.clientX}px`;
      ring.style.top = `${e.clientY}px`;
      host.appendChild(ring);

      const cleanup = () => {
        ring.remove();
      };
      ring.addEventListener('animationend', cleanup, { once: true });
      window.setTimeout(cleanup, 520);
    };

    document.addEventListener('pointerdown', onPointerDown, { passive: true });
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
    };
  }, []);

  return (
    <div
      ref={hostRef}
      aria-hidden="true"
      className="fixed inset-0 pointer-events-none overflow-hidden z-[220]"
    />
  );
}
