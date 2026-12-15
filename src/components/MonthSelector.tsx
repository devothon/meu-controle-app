import { motion } from 'framer-motion';
import { Calendar, ChevronLeft, ChevronRight } from 'lucide-react';
import { formatMonthLabel, getCurrentMonthKey, shiftMonth } from '../utils/format';
import { playTap } from '../utils/soundEngine';
import { useAppMotion } from './motion/useAppMotion';

interface MonthSelectorProps {
  selectedMonth: string;
  onChangeMonth: (monthKey: string) => void;
}

export function MonthSelector({ selectedMonth, onChangeMonth }: MonthSelectorProps) {
  const { tapScale } = useAppMotion();
  const currentMonth = getCurrentMonthKey();
  const isCurrent = selectedMonth === currentMonth;

  return (
    <div className="flex flex-wrap items-center gap-2">
      <div className="inline-flex items-center bg-card border border-line shadow-sm rounded-2xl p-1">
        <motion.button
          type="button"
          whileTap={tapScale}
          onClick={() => {
            playTap();
            onChangeMonth(shiftMonth(selectedMonth, -1));
          }}
          className="p-2 rounded-xl text-ink-secondary hover:bg-subtle transition"
          aria-label="Mês anterior"
        >
          <ChevronLeft className="w-5 h-5" />
        </motion.button>

        <div className="flex items-center gap-2 px-3 sm:px-4 min-w-[164px] justify-center">
          <Calendar className="w-4 h-4 text-accent-soft-ink shrink-0" />
          <span className="text-sm sm:text-base font-bold text-ink capitalize tabular-nums">
            {formatMonthLabel(selectedMonth)}
          </span>
        </div>

        <motion.button
          type="button"
          whileTap={tapScale}
          onClick={() => {
            playTap();
            onChangeMonth(shiftMonth(selectedMonth, 1));
          }}
          className="p-2 rounded-xl text-ink-secondary hover:bg-subtle transition"
          aria-label="Próximo mês"
        >
          <ChevronRight className="w-5 h-5" />
        </motion.button>
      </div>

      {!isCurrent && (
        <motion.button
          type="button"
          whileTap={tapScale}
          onClick={() => {
            playTap();
            onChangeMonth(currentMonth);
          }}
          className="text-xs font-bold text-accent-soft-ink bg-accent-soft border border-line px-3 py-1.5 rounded-full hover:opacity-90 transition"
        >
          Voltar para hoje
        </motion.button>
      )}
    </div>
  );
}
