import { motion } from 'framer-motion';
import { ArrowRight, Flag } from 'lucide-react';
import { playTap } from '../../utils/soundEngine';
import { useAppMotion } from '../motion/useAppMotion';
import { MAX_MOOD_META } from './maxAnimations';
import { MaxAvatar } from './MaxAvatar';
import { MaxActionType, MaxBrainOutput } from './maxBrain';

interface MaxCompanionCardProps {
  brain: MaxBrainOutput;
  unseenRecapMonthLabel?: string | null;
  onExecuteAction: (actionType: MaxActionType) => void;
  onOpenGuide: () => void;
  onOpenRecap?: () => void;
}

export function MaxCompanionCard({
  brain,
  unseenRecapMonthLabel = null,
  onExecuteAction,
  onOpenGuide,
  onOpenRecap,
}: MaxCompanionCardProps) {
  const { tapScale } = useAppMotion();
  const moodMeta = MAX_MOOD_META[brain.mood];

  return (
    <section
      id="max-companion-card"
      className="bg-card rounded-3xl p-4 sm:p-5 border border-line shadow-sm flex items-center gap-3.5 sm:gap-5"
    >
      <MaxAvatar mood={brain.mood} size="md" asButton onClick={onOpenGuide} />

      <div className="flex-1 min-w-0 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span
            className={`inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider px-2.5 py-0.5 rounded-full ${moodMeta.pillClass}`}
          >
            <Flag className="w-3 h-3" />
            {moodMeta.badgeLabel}
          </span>

          <button
            type="button"
            onClick={() => {
              playTap();
              onOpenGuide();
            }}
            className="text-xs font-bold text-ink-muted hover:text-ink px-2 py-2 -mr-2 -my-1.5 min-h-[36px] inline-flex items-center rounded-xl transition"
          >
            Central do Max
          </button>
        </div>

        <p className="text-xs sm:text-sm font-bold text-ink leading-snug">{brain.headline}</p>

        <div className="flex flex-wrap items-center gap-2 pt-0.5">
          <motion.button
            type="button"
            whileTap={tapScale}
            onClick={() => {
              playTap();
              onExecuteAction(brain.action.actionType);
            }}
            className="inline-flex items-center gap-1.5 bg-accent hover:bg-accent-hover text-accent-fg text-xs font-bold px-3.5 py-2 rounded-xl shadow-sm transition"
          >
            <span>{brain.action.label}</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </motion.button>

          <motion.button
            type="button"
            whileTap={tapScale}
            onClick={() => {
              playTap();
              onOpenGuide();
            }}
            className="inline-flex items-center gap-1.5 bg-subtle hover:bg-elevated border border-line text-ink-secondary hover:text-ink text-xs font-bold px-3 py-2 rounded-xl transition"
          >
            Resumo do mês
          </motion.button>

          {unseenRecapMonthLabel && onOpenRecap && (
            <motion.button
              type="button"
              whileTap={tapScale}
              onClick={() => {
                playTap();
                onOpenRecap();
              }}
              className="inline-flex items-center gap-1.5 bg-accent-soft hover:opacity-90 border border-line text-accent-soft-ink text-xs font-extrabold px-3 py-2 rounded-xl transition"
            >
              Ver retrospectiva de {unseenRecapMonthLabel} 🏁
            </motion.button>
          )}
        </div>
      </div>
    </section>
  );
}
