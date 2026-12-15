import { AnimatePresence, motion } from 'framer-motion';
import { useEffect, useState } from 'react';
import { playTap } from '../../utils/soundEngine';
import { useAppMotion } from '../motion/useAppMotion';
import { MaxMood } from './maxBrain';

interface SpriteSpec {
  base: string;
  blink?: string;
  alt: string;
}

const MAX_SPRITES: Record<MaxMood, SpriteSpec> = {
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
};

const ALL_SPRITE_URLS = [
  '/max/max-hero.webp',
  '/max/max-hero-blink.webp',
  '/max/max-calm.webp',
  '/max/max-calm-blink.webp',
  '/max/max-pitstop.webp',
  '/max/max-pitstop-blink.webp',
  '/max/max-celebrating.webp',
  '/max/max-privacy.webp',
];

let spritesPreloaded = false;
function preloadMaxSprites(): void {
  if (spritesPreloaded || typeof window === 'undefined') return;
  spritesPreloaded = true;
  for (const url of ALL_SPRITE_URLS) {
    const img = new Image();
    img.decoding = 'async';
    img.src = url;
  }
}

export type MaxAvatarSize = 'sm' | 'md' | 'lg';

interface MaxAvatarProps {
  mood: MaxMood;
  size?: MaxAvatarSize;
  asButton?: boolean;
  onClick?: () => void;
  className?: string;
}

const SIZE_CLASSES: Record<MaxAvatarSize, string> = {
  sm: 'w-9 h-9 sm:w-10 sm:h-10 rounded-full overflow-hidden bg-accent-soft/90 border border-line',
  md: 'w-[76px] h-[100px] sm:w-[86px] sm:h-[114px]',
  lg: 'w-[126px] h-[168px]',
};

/**
 * Mascote Max (Piloto & Guia) usando assets WebP reais, piscada natural por sprite
 * sobreposto (0ms flicker, 0px salto), respiração contínua e Squash & Stretch ao toque.
 */
export function MaxAvatar({
  mood,
  size = 'md',
  asButton = false,
  onClick,
  className = '',
}: MaxAvatarProps) {
  const { reducedMotion } = useAppMotion();
  const [isBlinking, setIsBlinking] = useState(false);
  const [tapBurstCount, setTapBurstCount] = useState(0);

  const sprite = MAX_SPRITES[mood];
  const isMini = size === 'sm';

  useEffect(() => {
    preloadMaxSprites();
  }, []);

  // Piscada real natural (3,2s - 5,5s) com duração de 130ms apenas quando não há reducedMotion
  useEffect(() => {
    setIsBlinking(false);
    if (reducedMotion || !sprite.blink) return;

    let openTimer: number | null = null;
    let blinkTimer: number | null = null;
    let active = true;

    const scheduleNextBlink = () => {
      const delayMs = 3200 + Math.random() * 2300;
      blinkTimer = window.setTimeout(() => {
        if (!active) return;
        setIsBlinking(true);
        openTimer = window.setTimeout(() => {
          if (!active) return;
          setIsBlinking(false);
          scheduleNextBlink();
        }, 130);
      }, delayMs);
    };

    scheduleNextBlink();

    return () => {
      active = false;
      if (blinkTimer !== null) window.clearTimeout(blinkTimer);
      if (openTimer !== null) window.clearTimeout(openTimer);
    };
  }, [mood, sprite.blink, reducedMotion]);

  const handleInteraction = () => {
    playTap();
    if (!reducedMotion) {
      setTapBurstCount((c) => c + 1);
    }
    onClick?.();
  };

  const innerVisual = (
    <div
      className={
        isMini
          ? `w-[210%] max-w-none aspect-[3/4] absolute -top-[8%] -translate-x-1/2 pointer-events-none select-none ${
              mood === 'pitstop' ? 'left-[57%]' : 'left-1/2'
            }`
          : 'w-full h-full relative'
      }
    >
      {/* Transição cinematográfica ao trocar humor (ex.: Modo Privacidade / Celebração) */}
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.div
          key={mood}
          initial={reducedMotion ? { opacity: 1 } : { opacity: 0, scale: 0.88 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={reducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.9 }}
          transition={
            reducedMotion
              ? { duration: 0 }
              : { type: 'spring', stiffness: 420, damping: 28 }
          }
          className="w-full h-full relative"
        >
          <img
            src={sprite.base}
            alt={sprite.alt}
            draggable={false}
            className="absolute inset-0 w-full h-full object-contain pointer-events-none select-none"
            style={{ opacity: sprite.blink && isBlinking ? 0 : 1 }}
          />
          {sprite.blink && (
            <img
              src={sprite.blink}
              alt=""
              aria-hidden="true"
              draggable={false}
              className="absolute inset-0 w-full h-full object-contain pointer-events-none select-none"
              style={{ opacity: isBlinking ? 1 : 0 }}
            />
          )}
        </motion.div>
      </AnimatePresence>
    </div>
  );

  const innerContent = (
    <div className={`relative select-none shrink-0 ${SIZE_CLASSES[size]} ${className}`}>
      {/* Sombra sutil no chão abaixo dos tênis */}
      {!isMini && (
        <motion.div
          aria-hidden="true"
          animate={
            reducedMotion
              ? undefined
              : {
                  scaleX: [1, 0.93, 1],
                  opacity: [0.22, 0.14, 0.22],
                }
          }
          transition={{ duration: 3.2, repeat: Infinity, ease: 'easeInOut' }}
          className="absolute bottom-0.5 left-1/2 -translate-x-1/2 w-[58%] h-2 rounded-full bg-ink/30 blur-[2px] pointer-events-none"
        />
      )}

      {/* Squash & Stretch elástico ao toque */}
      <motion.div
        key={`tap-${tapBurstCount}`}
        initial={false}
        animate={
          tapBurstCount > 0 && !reducedMotion
            ? {
                scaleX: [1, 1.08, 0.95, 1],
                scaleY: [1, 0.92, 1.06, 1],
                y: [0, -6, 0],
              }
            : undefined
        }
        transition={{ duration: 0.34, ease: [0.22, 1, 0.36, 1] }}
        className="w-full h-full relative"
      >
        {/* Respiração contínua suave */}
        <motion.div
          animate={
            reducedMotion || isMini
              ? undefined
              : {
                  y: [0, -3, 0],
                  scaleY: [1, 1.015, 1],
                }
          }
          transition={{ duration: 3.2, repeat: Infinity, ease: 'easeInOut' }}
          className="w-full h-full relative origin-bottom"
        >
          {innerVisual}
        </motion.div>
      </motion.div>
    </div>
  );

  if (asButton) {
    return (
      <button
        type="button"
        onClick={handleInteraction}
        className="shrink-0 focus:outline-none cursor-pointer"
        aria-label="Falar com Max"
        title="Toque no Max"
      >
        {innerContent}
      </button>
    );
  }

  return innerContent;
}
