import { THEME_MAP } from '../data/initialData';
import { ThemeKey } from '../types';
import { playCelebration } from './soundEngine';

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  rotation: number;
  vr: number;
  color: string;
  alpha: number;
}

/**
 * Dispara som elegante de conquista + micro-partículas em canvas temporário
 * nas cores do tema ativo (respeitando prefers-reduced-motion).
 */
export function triggerCelebration(
  theme: ThemeKey,
  options?: { silent?: boolean }
): void {
  if (!options?.silent) {
    playCelebration();
  }

  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  if (reducedMotion) return;

  const canvas = document.createElement('canvas');
  canvas.style.position = 'fixed';
  canvas.style.inset = '0';
  canvas.style.width = '100%';
  canvas.style.height = '100%';
  canvas.style.pointerEvents = 'none';
  canvas.style.zIndex = '9999';

  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const width = window.innerWidth;
  const height = window.innerHeight;
  canvas.width = Math.round(width * dpr);
  canvas.height = Math.round(height * dpr);

  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  document.body.appendChild(canvas);
  ctx.scale(dpr, dpr);

  const palette = [...THEME_MAP[theme].investmentPalette, '#10B981'];
  const originX = width * 0.5;
  const originY = height * 0.28;

  const particles: Particle[] = Array.from({ length: 32 }, (_, idx) => {
    const angle = -Math.PI + (idx / 32) * Math.PI * 2 + (Math.random() - 0.5) * 0.25;
    const speed = 2.6 + Math.random() * 4.4;
    return {
      x: originX + (Math.random() - 0.5) * 24,
      y: originY + (Math.random() - 0.5) * 16,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - 2.1,
      size: 4 + Math.random() * 4,
      rotation: Math.random() * Math.PI * 2,
      vr: (Math.random() - 0.5) * 0.22,
      color: palette[idx % palette.length],
      alpha: 1,
    };
  });

  const start = performance.now();
  const durationMs = 1050;

  const frame = (now: number) => {
    const elapsed = now - start;
    const progress = Math.min(1, elapsed / durationMs);

    ctx.clearRect(0, 0, width, height);

    for (const p of particles) {
      p.x += p.vx;
      p.y += p.vy;
      p.vy += 0.16; // gravidade leve
      p.vx *= 0.985;
      p.rotation += p.vr;
      p.alpha = progress > 0.55 ? Math.max(0, 1 - (progress - 0.55) / 0.45) : 1;

      ctx.save();
      ctx.globalAlpha = p.alpha;
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rotation);
      ctx.fillStyle = p.color;
      ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size * 0.65);
      ctx.restore();
    }

    if (progress < 1) {
      window.requestAnimationFrame(frame);
    } else {
      canvas.remove();
    }
  };

  window.requestAnimationFrame(frame);
}
