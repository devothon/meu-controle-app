import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { useEffect, useRef, useState } from 'react';
import { playTap } from '../../utils/soundEngine';
import { useAppMotion } from '../motion/useAppMotion';
import {
  BLINK_CLOSE_S,
  BLINK_CLOSED_TOTAL_MS,
  BLINK_MAX_INTERVAL_MS,
  BLINK_MIN_INTERVAL_MS,
  BLINK_OPEN_S,
  DOUBLE_BLINK_CHANCE,
  DOUBLE_BLINK_GAP_MS,
  hasSpriteFailed,
  markSpriteFailed,
  MAX_BURST_MOTION,
  MAX_IDLE_MOTION,
  MAX_SPRITE_CONFIG,
  MaxMood,
  MOOD_CROSSFADE_TRANSITION,
  preloadMaxSprites,
} from './maxAnimations';

export type MaxAvatarSize = 'sm' | 'md' | 'lg';

interface MaxAvatarProps {
  mood: MaxMood;
  size?: MaxAvatarSize;
  asButton?: boolean;
  onClick?: () => void;
  className?: string;
}

const SIZE_CLASSES: Record<MaxAvatarSize, string> = {
  sm: 'w-9 h-9 sm:w-10 sm:h-10 rounded-full overflow-hidden bg-card border border-line [transform:translateZ(0)]',
  md: 'w-[76px] h-[100px] sm:w-[86px] sm:h-[114px]',
  lg: 'w-[126px] h-[168px]',
};

/**
 * Mascote Max (Piloto & Guia) com física orgânica por emoção, crossfade suave entre humores,
 * piscada em 2 camadas com curva assimétrica/double-blink e overlays SVG leves.
 */
export function MaxAvatar({
  mood,
  size = 'md',
  asButton = false,
  onClick,
  className = '',
}: MaxAvatarProps) {
  const { reducedMotion: appReducedMotion } = useAppMotion();
  const framerReducedMotion = useReducedMotion();
  const shouldReduceMotion = Boolean(framerReducedMotion || appReducedMotion);

  const [isBlinkClosed, setIsBlinkClosed] = useState(false);
  const [burstKey, setBurstKey] = useState(0);
  const [failedUrls, setFailedUrls] = useState<string[]>([]);
  const prevMoodRef = useRef<MaxMood>(mood);

  const sprite = MAX_SPRITE_CONFIG[mood];
  const isMini = size === 'sm';

  const isFailed = (url?: string) =>
    Boolean(url && (hasSpriteFailed(url) || failedUrls.includes(url)));

  const effectiveBase =
    isFailed(sprite.base) && sprite.fallbackBase ? sprite.fallbackBase : sprite.base;
  const effectiveBlink = sprite.blink
    ? isFailed(sprite.blink) && sprite.fallbackBlink
      ? sprite.fallbackBlink
      : sprite.blink
    : undefined;

  const handleSpriteError = (failedUrl: string) => {
    markSpriteFailed(failedUrl);
    setFailedUrls((prev) => (prev.includes(failedUrl) ? prev : [...prev, failedUrl]));
  };

  useEffect(() => {
    preloadMaxSprites();
  }, []);

  // Dispara micro reação contextual ao entrar em humores expressivos
  useEffect(() => {
    const prev = prevMoodRef.current;
    prevMoodRef.current = mood;
    if (shouldReduceMotion || prev === mood) return;
    if (mood === 'frustrated' || mood === 'alert' || mood === 'celebrating') {
      setBurstKey((c) => c + 1);
    }
  }, [mood, shouldReduceMotion]);

  // Piscada orgânica em 2 camadas (intervalo 2,8s-6,2s com 22% de chance de double-blink)
  useEffect(() => {
    setIsBlinkClosed(false);
    if (shouldReduceMotion || !effectiveBlink) return;

    const timers = new Set<number>();
    let active = true;

    const addTimer = (fn: () => void, ms: number) => {
      const id = window.setTimeout(() => {
        timers.delete(id);
        if (active) fn();
      }, ms);
      timers.add(id);
    };

    const runSingleBlink = (afterDone: () => void) => {
      setIsBlinkClosed(true);
      addTimer(() => {
        setIsBlinkClosed(false);
        addTimer(afterDone, Math.round(BLINK_OPEN_S * 1000) + 15);
      }, BLINK_CLOSED_TOTAL_MS);
    };

    const scheduleNext = () => {
      const delayMs =
        BLINK_MIN_INTERVAL_MS +
        Math.random() * (BLINK_MAX_INTERVAL_MS - BLINK_MIN_INTERVAL_MS);

      addTimer(() => {
        const doDouble = Math.random() < DOUBLE_BLINK_CHANCE;
        runSingleBlink(() => {
          if (doDouble) {
            addTimer(() => {
              runSingleBlink(scheduleNext);
            }, DOUBLE_BLINK_GAP_MS);
          } else {
            scheduleNext();
          }
        });
      }, delayMs);
    };

    scheduleNext();

    return () => {
      active = false;
      for (const id of timers) {
        window.clearTimeout(id);
      }
      timers.clear();
    };
  }, [mood, effectiveBlink, shouldReduceMotion]);

  const handleInteraction = () => {
    playTap();
    if (!shouldReduceMotion) {
      setBurstKey((c) => c + 1);
    }
    onClick?.();
  };

  const idleSpec = MAX_IDLE_MOTION[mood];
  const burstAnim = MAX_BURST_MOTION[mood];
  const usePitstopCrop = effectiveBase.includes('max-pitstop');

  const renderMoodOverlay = () => {
    if (isMini) return null;

    if (mood === 'frustrated') {
      return (
        <>
          {/* Halo radial avermelhado discreto atrás do avatar */}
          <motion.div
            aria-hidden="true"
            animate={
              shouldReduceMotion
                ? { opacity: 0.3 }
                : { opacity: [0.22, 0.42, 0.22], scale: [0.95, 1.04, 0.95] }
            }
            transition={{ duration: 2.8, repeat: Infinity, ease: 'easeInOut' }}
            className="absolute inset-1 rounded-full bg-rose-500/20 blur-xl pointer-events-none"
          />

          {/* Gota de suor sutil descendo no canto superior direito */}
          <motion.svg
            aria-hidden="true"
            viewBox="0 0 20 26"
            className="w-3.5 h-4.5 absolute top-1.5 right-1 pointer-events-none drop-shadow-sm"
            animate={
              shouldReduceMotion
                ? { opacity: 0.85, y: 2 }
                : { opacity: [0, 0.95, 0.95, 0], y: [-3, 1, 7, 10], scale: [0.85, 1, 1, 0.88] }
            }
            transition={{ duration: 2.4, repeat: Infinity, ease: 'easeInOut' }}
          >
            <path
              d="M10 1.5C10 1.5 17 10.5 17 16C17 20.14 13.87 23.5 10 23.5C6.13 23.5 3 20.14 3 16C3 10.5 10 1.5 10 1.5Z"
              fill="#38BDF8"
              stroke="#E0F2FE"
              strokeWidth="1.4"
            />
          </motion.svg>
        </>
      );
    }

    if (mood === 'alert') {
      return (
        <motion.div
          aria-hidden="true"
          animate={
            shouldReduceMotion
              ? { opacity: 0.3 }
              : { opacity: [0.2, 0.48, 0.2], scale: [0.94, 1.07, 0.94] }
          }
          transition={{ duration: 1.7, repeat: Infinity, ease: 'easeInOut' }}
          className="absolute inset-1 rounded-full bg-amber-500/20 blur-xl pointer-events-none"
        />
      );
    }

    if (mood === 'thinking') {
      return (
        <motion.div
          aria-hidden="true"
          animate={shouldReduceMotion ? { opacity: 0.9 } : { y: [0, -2, 0] }}
          transition={{ duration: 2.4, repeat: Infinity, ease: 'easeInOut' }}
          className="absolute top-0 right-0 px-1.5 py-1 rounded-full bg-card border border-line shadow-sm pointer-events-none flex items-center gap-0.5"
        >
          {[0, 1, 2].map((dot) => (
            <motion.span
              key={dot}
              className="w-1 h-1 rounded-full bg-sky-500 block"
              animate={
                shouldReduceMotion
                  ? { opacity: 0.8 }
                  : { opacity: [0.35, 1, 0.35], y: [0, -1.5, 0] }
              }
              transition={{
                duration: 1.1,
                repeat: Infinity,
                delay: dot * 0.18,
                ease: 'easeInOut',
              }}
            />
          ))}
        </motion.div>
      );
    }

    if (mood === 'celebrating') {
      return (
        <motion.svg
          aria-hidden="true"
          viewBox="0 0 24 24"
          className="w-4 h-4 absolute top-0.5 right-0.5 pointer-events-none text-amber-400"
          animate={
            shouldReduceMotion
              ? { opacity: 0.95 }
              : { scale: [0.85, 1.2, 0.85], rotate: [0, 16, 0], opacity: [0.75, 1, 0.75] }
          }
          transition={{ duration: 1.8, repeat: Infinity, ease: 'easeInOut' }}
        >
          <path
            d="M12 2L14.4 9.2L22 12L14.4 14.8L12 22L9.6 14.8L2 12L9.6 9.2L12 2Z"
            fill="currentColor"
          />
        </motion.svg>
      );
    }

    return null;
  };

  const innerVisual = (
    <div
      className={
        isMini
          ? `w-[210%] max-w-none aspect-[3/4] absolute -top-[8%] -translate-x-1/2 pointer-events-none select-none ${
              usePitstopCrop ? 'left-[57%]' : 'left-1/2'
            }`
          : 'w-full h-full relative'
      }
    >
      {/* Crossfade suave entre humores sem cortes secos */}
      <AnimatePresence mode="sync" initial={false}>
        <motion.div
          key={mood}
          initial={shouldReduceMotion ? { opacity: 1 } : { opacity: 0, scale: 0.94, y: 3 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.94, y: -2 }}
          transition={shouldReduceMotion ? { duration: 0 } : MOOD_CROSSFADE_TRANSITION}
          className="absolute inset-0 w-full h-full"
        >
          {/* Micro squash-and-stretch sincronizado com a piscada */}
          <motion.div
            style={{ transformOrigin: '50% 85%' }}
            animate={
              shouldReduceMotion
                ? undefined
                : {
                    scaleY: isBlinkClosed ? 0.985 : 1,
                    y: isBlinkClosed ? 0.8 : 0,
                  }
            }
            transition={{
              duration: isBlinkClosed ? BLINK_CLOSE_S : BLINK_OPEN_S,
              ease: isBlinkClosed ? 'easeIn' : 'easeOut',
            }}
            className="relative w-full h-full"
          >
            {/* Camada 1: Base fixa sempre opaca */}
            <img
              src={effectiveBase}
              alt={sprite.alt}
              draggable={false}
              onError={() => handleSpriteError(effectiveBase)}
              className="absolute inset-0 w-full h-full object-contain pointer-events-none select-none"
            />

            {/* Camada 2: Pálpebra sobreposta animando apenas opacity com curva assimétrica */}
            {effectiveBlink && (
              <motion.img
                src={effectiveBlink}
                alt=""
                aria-hidden="true"
                draggable={false}
                onError={() => handleSpriteError(effectiveBlink)}
                initial={false}
                animate={{ opacity: isBlinkClosed ? 1 : 0 }}
                transition={{
                  duration: isBlinkClosed ? BLINK_CLOSE_S : BLINK_OPEN_S,
                  ease: isBlinkClosed ? 'easeIn' : 'easeOut',
                }}
                className="absolute inset-0 w-full h-full object-contain pointer-events-none select-none"
              />
            )}
          </motion.div>
        </motion.div>
      </AnimatePresence>
    </div>
  );

  const innerContent = (
    <div className={`relative select-none shrink-0 ${SIZE_CLASSES[size]} ${className}`}>
      {renderMoodOverlay()}

      {/* Sombra sutil no chão abaixo dos tênis */}
      {!isMini && (
        <motion.div
          aria-hidden="true"
          animate={shouldReduceMotion ? undefined : idleSpec.shadowAnimate}
          transition={shouldReduceMotion ? undefined : idleSpec.shadowTransition}
          className="absolute bottom-0.5 left-1/2 -translate-x-1/2 w-[58%] h-2 rounded-full bg-ink/30 blur-[2px] pointer-events-none"
        />
      )}

      {/* Reação elástica contextual (entrada no humor ou toque no Max) */}
      <motion.div
        key={`burst-${burstKey}`}
        initial={false}
        animate={burstKey > 0 && !shouldReduceMotion ? burstAnim : undefined}
        transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
        className="w-full h-full relative"
      >
        {/* Física de respiração / idle específica por emoção */}
        <motion.div
          animate={shouldReduceMotion || isMini ? undefined : idleSpec.animate}
          transition={shouldReduceMotion || isMini ? undefined : idleSpec.transition}
          className="w-full h-full relative origin-bottom"
        >
          {innerVisual}
        </motion.div>
      </motion.div>
    </div>
  );

  if (asButton) {
    return (
      <motion.button
        type="button"
        whileTap={shouldReduceMotion ? undefined : { scale: 0.96 }}
        onClick={handleInteraction}
        className="shrink-0 focus:outline-none cursor-pointer"
        aria-label="Falar com Max"
        title="Toque no Max"
      >
        {innerContent}
      </motion.button>
    );
  }

  return innerContent;
}
