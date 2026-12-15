import { TargetAndTransition, Transition } from 'framer-motion';

export type MaxMood =
  | 'hero'
  | 'calm'
  | 'focused'
  | 'pitstop'
  | 'celebrating'
  | 'privacy'
  | 'frustrated'
  | 'alert'
  | 'thinking';

export interface MaxSpriteSpec {
  base: string;
  blink?: string;
  fallbackBase?: string;
  fallbackBlink?: string;
  alt: string;
}

export const MAX_SPRITE_CONFIG: Record<MaxMood, MaxSpriteSpec> = {
  hero: {
    base: '/max/max-hero.webp',
    blink: '/max/max-hero-blink.webp',
    alt: 'Max piloto dando boas-vindas',
  },
  calm: {
    base: '/max/max-calm.webp',
    blink: '/max/max-calm-blink.webp',
    alt: 'Max piloto tranquilo com sinal de positivo',
  },
  focused: {
    base: '/max/max-pitstop.webp',
    blink: '/max/max-pitstop-blink.webp',
    alt: 'Max piloto focado acompanhando a telemetria',
  },
  pitstop: {
    base: '/max/max-pitstop.webp',
    blink: '/max/max-pitstop-blink.webp',
    alt: 'Max piloto analisando o painel de controle',
  },
  celebrating: {
    base: '/max/max-celebrating.webp',
    alt: 'Max piloto comemorando conquista',
  },
  privacy: {
    base: '/max/max-privacy.webp',
    alt: 'Max piloto com capacete e viseira fechada',
  },
  frustrated: {
    base: '/max/max-frustrated.webp',
    blink: '/max/max-frustrated-blink.webp',
    fallbackBase: '/max/max-pitstop.webp',
    fallbackBlink: '/max/max-pitstop-blink.webp',
    alt: 'Max piloto ajustando o carro após volta fora da meta',
  },
  alert: {
    base: '/max/max-alert.webp',
    blink: '/max/max-alert-blink.webp',
    fallbackBase: '/max/max-pitstop.webp',
    fallbackBlink: '/max/max-pitstop-blink.webp',
    alt: 'Max piloto em alerta para vencimento no box',
  },
  thinking: {
    base: '/max/max-thinking.webp',
    blink: '/max/max-thinking-blink.webp',
    fallbackBase: '/max/max-hero.webp',
    fallbackBlink: '/max/max-hero-blink.webp',
    alt: 'Max piloto analisando os dados do extrato',
  },
};

const PRELOAD_KNOWN_SPRITES = [
  '/max/max-hero.webp',
  '/max/max-hero-blink.webp',
  '/max/max-calm.webp',
  '/max/max-calm-blink.webp',
  '/max/max-pitstop.webp',
  '/max/max-pitstop-blink.webp',
  '/max/max-celebrating.webp',
  '/max/max-privacy.webp',
  '/max/max-frustrated.webp',
  '/max/max-frustrated-blink.webp',
  '/max/max-thinking.webp',
  '/max/max-thinking-blink.webp',
  '/max/max-alert.webp',
  '/max/max-alert-blink.webp',
];

const FAILED_SPRITE_URLS = new Set<string>();
let spritesPreloaded = false;

export function hasSpriteFailed(url?: string): boolean {
  return Boolean(url && FAILED_SPRITE_URLS.has(url));
}

export function markSpriteFailed(url?: string): void {
  if (url) {
    FAILED_SPRITE_URLS.add(url);
  }
}

export function preloadMaxSprites(): void {
  if (spritesPreloaded || typeof window === 'undefined') return;
  spritesPreloaded = true;

  for (const url of PRELOAD_KNOWN_SPRITES) {
    const img = new Image();
    img.decoding = 'async';
    img.onerror = () => {
      FAILED_SPRITE_URLS.add(url);
    };
    img.src = url;
  }
}

// Parâmetros da piscada orgânica em 2 camadas (pálpebra fecha rápido, segura ~45ms, abre suave)
export const BLINK_CLOSE_S = 0.055;
export const BLINK_CLOSED_TOTAL_MS = 105;
export const BLINK_OPEN_S = 0.11;
export const BLINK_MIN_INTERVAL_MS = 2800;
export const BLINK_MAX_INTERVAL_MS = 6200;
export const DOUBLE_BLINK_CHANCE = 0.22;
export const DOUBLE_BLINK_GAP_MS = 140;

export const MOOD_CROSSFADE_TRANSITION: Transition = {
  duration: 0.22,
  ease: [0.22, 1, 0.36, 1],
};

export interface MaxIdleAnimationSpec {
  animate: TargetAndTransition;
  transition: Transition;
  shadowAnimate: TargetAndTransition;
  shadowTransition: Transition;
}

export const MAX_IDLE_MOTION: Record<MaxMood, MaxIdleAnimationSpec> = {
  calm: {
    animate: {
      y: [0, -2.5, 0],
      rotate: [0, 0.8, 0, -0.8, 0],
      scaleY: [1, 1.012, 1],
    },
    transition: { duration: 3.8, repeat: Infinity, ease: 'easeInOut' },
    shadowAnimate: { scaleX: [1, 0.94, 1], opacity: [0.22, 0.15, 0.22] },
    shadowTransition: { duration: 3.8, repeat: Infinity, ease: 'easeInOut' },
  },
  hero: {
    animate: {
      y: [0, -3, 0],
      scaleY: [1, 1.015, 1],
    },
    transition: { duration: 3.2, repeat: Infinity, ease: 'easeInOut' },
    shadowAnimate: { scaleX: [1, 0.93, 1], opacity: [0.22, 0.14, 0.22] },
    shadowTransition: { duration: 3.2, repeat: Infinity, ease: 'easeInOut' },
  },
  focused: {
    animate: {
      y: [0, -2.5, 0],
      scaleY: [1, 1.018, 1],
      rotate: [0, -0.7, 0],
    },
    transition: { duration: 2.5, repeat: Infinity, ease: 'easeInOut' },
    shadowAnimate: { scaleX: [1, 0.94, 1], opacity: [0.22, 0.16, 0.22] },
    shadowTransition: { duration: 2.5, repeat: Infinity, ease: 'easeInOut' },
  },
  pitstop: {
    animate: {
      y: [0, -2, 0],
      scaleY: [1, 1.016, 1],
      rotate: [-0.6, 0.6, -0.6],
    },
    transition: { duration: 2.7, repeat: Infinity, ease: 'easeInOut' },
    shadowAnimate: { scaleX: [1, 0.95, 1], opacity: [0.22, 0.16, 0.22] },
    shadowTransition: { duration: 2.7, repeat: Infinity, ease: 'easeInOut' },
  },
  celebrating: {
    animate: {
      y: [0, -7, 0, -4, 0],
      scaleY: [1, 1.03, 0.97, 1.02, 1],
      scaleX: [1, 0.98, 1.02, 0.99, 1],
      rotate: [0, -2.5, 0, 2.5, 0],
    },
    transition: { duration: 1.7, repeat: Infinity, ease: 'easeInOut' },
    shadowAnimate: { scaleX: [1, 0.85, 1.03, 0.9, 1], opacity: [0.22, 0.1, 0.24, 0.13, 0.22] },
    shadowTransition: { duration: 1.7, repeat: Infinity, ease: 'easeInOut' },
  },
  frustrated: {
    // Suspiro orgânico: inspira subindo levemente e depois "murcha" suave
    animate: {
      y: [0, -2.5, 1.8, 1.8, 0],
      scaleY: [1, 1.015, 0.955, 0.955, 1],
      scaleX: [1, 0.99, 1.03, 1.03, 1],
      rotate: [0, 0.5, -3, -2.5, 0],
    },
    transition: {
      duration: 3.4,
      repeat: Infinity,
      ease: 'easeInOut',
      times: [0, 0.25, 0.58, 0.78, 1],
    },
    shadowAnimate: { scaleX: [1, 0.96, 1.05, 1.04, 1], opacity: [0.22, 0.17, 0.26, 0.25, 0.22] },
    shadowTransition: {
      duration: 3.4,
      repeat: Infinity,
      ease: 'easeInOut',
      times: [0, 0.25, 0.58, 0.78, 1],
    },
  },
  alert: {
    animate: {
      y: [0, -3.5, 0],
      rotate: [-1.4, 1.4, -1.4],
      scale: [1, 1.02, 1],
    },
    transition: { duration: 1.9, repeat: Infinity, ease: 'easeInOut' },
    shadowAnimate: { scaleX: [1, 0.91, 1], opacity: [0.22, 0.14, 0.22] },
    shadowTransition: { duration: 1.9, repeat: Infinity, ease: 'easeInOut' },
  },
  thinking: {
    animate: {
      y: [0, -3.5, 0],
      rotate: [-2.5, 2.5, -2.5],
    },
    transition: { duration: 4.2, repeat: Infinity, ease: 'easeInOut' },
    shadowAnimate: { scaleX: [1, 0.92, 1], opacity: [0.2, 0.13, 0.2] },
    shadowTransition: { duration: 4.2, repeat: Infinity, ease: 'easeInOut' },
  },
  privacy: {
    animate: {
      y: [0, -2, 0],
      scaleY: [1, 1.01, 1],
    },
    transition: { duration: 3.6, repeat: Infinity, ease: 'easeInOut' },
    shadowAnimate: { scaleX: [1, 0.95, 1], opacity: [0.22, 0.16, 0.22] },
    shadowTransition: { duration: 3.6, repeat: Infinity, ease: 'easeInOut' },
  },
};

export const MAX_BURST_MOTION: Record<MaxMood, TargetAndTransition> = {
  hero: { scaleX: [1, 1.08, 0.95, 1], scaleY: [1, 0.92, 1.06, 1], y: [0, -6, 0] },
  calm: { scaleX: [1, 1.07, 0.96, 1], scaleY: [1, 0.93, 1.05, 1], y: [0, -5, 0] },
  focused: { scaleX: [1, 1.06, 0.96, 1], scaleY: [1, 0.94, 1.04, 1], y: [0, -4, 0] },
  pitstop: { scaleX: [1, 1.07, 0.96, 1], scaleY: [1, 0.93, 1.05, 1], y: [0, -5, 0] },
  celebrating: {
    scaleX: [1, 0.93, 1.09, 0.97, 1],
    scaleY: [1, 1.08, 0.92, 1.04, 1],
    y: [0, -10, 0, -4, 0],
  },
  privacy: { scaleX: [1, 1.05, 0.97, 1], scaleY: [1, 0.95, 1.03, 1], y: [0, -3, 0] },
  frustrated: {
    // Balanço curto de cabeça no eixo x + rotação ao entrar no estado ou clicar
    x: [0, -4, 4, -2.5, 2, 0],
    rotate: [0, -3.5, 3, -2, 1.5, 0],
    scaleY: [1, 0.96, 0.97, 1],
  },
  alert: {
    y: [0, -6, 0, -3, 0],
    rotate: [0, -2.5, 2.5, 0],
    scale: [1, 1.04, 1],
  },
  thinking: {
    y: [0, -4, 0],
    rotate: [0, -3, 3, 0],
  },
};

export interface MaxMoodUiMeta {
  badgeLabel: string;
  pillClass: string;
  dotClass: string | null;
}

export const MAX_MOOD_META: Record<MaxMood, MaxMoodUiMeta> = {
  hero: {
    badgeLabel: 'MAX • Seu piloto',
    pillClass: 'text-accent-soft-ink bg-accent-soft',
    dotClass: null,
  },
  calm: {
    badgeLabel: 'MAX • Ritmo firme',
    pillClass: 'text-emerald-500 bg-emerald-500/15',
    dotClass: null,
  },
  focused: {
    badgeLabel: 'MAX • Foco na volta',
    pillClass: 'text-accent-soft-ink bg-accent-soft',
    dotClass: null,
  },
  pitstop: {
    badgeLabel: 'MAX • Box & Ajuste',
    pillClass: 'text-amber-500 bg-amber-500/15',
    dotClass: 'bg-amber-500',
  },
  celebrating: {
    badgeLabel: 'MAX • Pódio!',
    pillClass: 'text-emerald-500 bg-emerald-500/15',
    dotClass: null,
  },
  privacy: {
    badgeLabel: 'MAX • Viseira fechada',
    pillClass: 'text-accent-soft-ink bg-accent-soft',
    dotClass: null,
  },
  frustrated: {
    badgeLabel: 'MAX • Ajuste de setup',
    pillClass: 'text-rose-500 bg-rose-500/15',
    dotClass: 'bg-rose-500',
  },
  alert: {
    badgeLabel: 'MAX • Alerta no rádio',
    pillClass: 'text-amber-500 bg-amber-500/15',
    dotClass: 'bg-amber-500',
  },
  thinking: {
    badgeLabel: 'MAX • Analisando pista',
    pillClass: 'text-sky-500 bg-sky-500/15',
    dotClass: null,
  },
};
