import { motion } from 'framer-motion';
import { playTap } from '../../utils/soundEngine';
import { useAppMotion } from '../motion/useAppMotion';
import { MAX_MOOD_META } from './maxAnimations';
import { MaxAvatar } from './MaxAvatar';
import { MaxMood } from './maxBrain';

interface MaxHeaderBadgeProps {
  mood: MaxMood;
  pendingCount: number;
  compact?: boolean;
  onClick: () => void;
}

export function MaxHeaderBadge({
  mood,
  pendingCount,
  compact = false,
  onClick,
}: MaxHeaderBadgeProps) {
  const { tapScale } = useAppMotion();
  const moodDotClass = MAX_MOOD_META[mood].dotClass;
  const activeDotClass = moodDotClass ?? (pendingCount > 0 ? 'bg-amber-500' : null);

  if (compact) {
    return (
      <motion.button
        type="button"
        whileTap={tapScale}
        onClick={() => {
          playTap();
          onClick();
        }}
        className="relative inline-flex items-center justify-center rounded-full focus:outline-none shrink-0"
        title="Abrir Central do Max"
        aria-label="Abrir Central do Max"
      >
        <MaxAvatar mood={mood} size="sm" />
        {activeDotClass && (
          <span
            className={`absolute top-0 right-0 w-2.5 h-2.5 rounded-full ${activeDotClass} ring-2 ring-card pointer-events-none`}
            aria-label={
              pendingCount > 0 ? `${pendingCount} contas a pagar` : MAX_MOOD_META[mood].badgeLabel
            }
          />
        )}
      </motion.button>
    );
  }

  return (
    <motion.button
      type="button"
      whileTap={tapScale}
      onClick={() => {
        playTap();
        onClick();
      }}
      className="relative flex items-center gap-2.5 w-full p-2 rounded-2xl bg-elevated hover:bg-subtle border border-line-subtle transition text-left"
      title="Abrir Central do Max"
    >
      <div className="relative shrink-0">
        <MaxAvatar mood={mood} size="sm" />
        {activeDotClass && (
          <span
            className={`absolute -top-0.5 -right-0.5 w-2.5 h-2.5 rounded-full ${activeDotClass} ring-2 ring-card`}
            aria-label={
              pendingCount > 0 ? `${pendingCount} contas a pagar` : MAX_MOOD_META[mood].badgeLabel
            }
          />
        )}
      </div>
      <div className="min-w-0 flex-1">
        <span className="block text-xs font-extrabold text-ink truncate">Central do Max</span>
        <span className="block text-[11px] text-ink-muted truncate">
          {pendingCount > 0
            ? `${pendingCount} ${pendingCount === 1 ? 'conta no box' : 'contas no box'}`
            : 'Seu piloto e guia'}
        </span>
      </div>
    </motion.button>
  );
}
