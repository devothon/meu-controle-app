import { motion } from 'framer-motion';
import { Pencil, Plus, Radar } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Expense } from '../../types';
import { formatCurrency } from '../../utils/format';
import { playSuccess, playTap, playUndo } from '../../utils/soundEngine';
import {
  evaluateWatchlist,
  NewWatchlistInput,
  useWatchlist,
  WATCHLIST_PRESETS,
  WatchlistItem,
  WatchlistPreset,
} from '../../utils/watchlist';
import { InfoTip } from '../InfoTip';
import { AnimatedCurrency } from '../motion/AnimatedCurrency';
import { GpuProgressBar } from '../motion/MotionCard';
import { useAppMotion } from '../motion/useAppMotion';
import { MaxMood } from './maxBrain';
import { MaxAvatar } from './MaxAvatar';
import { WatchlistIcon, WatchlistModal } from './WatchlistModal';

interface MaxWatchlistCardProps {
  expensesOfMonth: Expense[];
  privacyMode: boolean;
  maxEnabled?: boolean;
  onNotify?: (msg: string) => void;
}

export function MaxWatchlistCard({
  expensesOfMonth,
  privacyMode,
  maxEnabled = true,
  onNotify,
}: MaxWatchlistCardProps) {
  const { tapScale } = useAppMotion();
  const { items, addItem, updateItem, deleteItem } = useWatchlist();

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<WatchlistItem | null>(null);

  const evaluated = useMemo(
    () => evaluateWatchlist(items, expensesOfMonth),
    [items, expensesOfMonth]
  );

  const maxStatusSummary = useMemo((): { mood: MaxMood; message: string } => {
    if (privacyMode) {
      return {
        mood: 'privacy',
        message: 'Viseira fechada: seus hábitos monitorados estão protegidos.',
      };
    }

    const exceeded = evaluated.find((e) => e.status === 'exceeded');
    if (exceeded) {
      return {
        mood: 'pitstop',
        message: `Bandeira amarela em ${exceeded.item.label}: passou do combinado este mês.`,
      };
    }

    const warning = evaluated.find((e) => e.status === 'warning');
    if (warning) {
      return {
        mood: 'pitstop',
        message: `Olho no retrovisor: ${warning.item.label} já passou de 75% do teto.`,
      };
    }

    if (items.length > 0) {
      return {
        mood: 'calm',
        message: 'Tudo sob controle nos seus hábitos monitorados.',
      };
    }

    return {
      mood: 'calm',
      message: 'Escolha os gastos que mais escapam no dia a dia para eu vigiar na pista.',
    };
  }, [privacyMode, evaluated, items.length]);

  const handleQuickAddPreset = (preset: WatchlistPreset) => {
    const alreadyExists = items.some(
      (it) => it.label.trim().toLowerCase() === preset.label.trim().toLowerCase()
    );
    if (alreadyExists) {
      playTap();
      onNotify?.(`"${preset.label}" já está no seu radar.`);
      return;
    }

    addItem({
      label: preset.label,
      keywords: preset.keywords,
      monthlyLimit: null,
      icon: preset.icon,
    });
    playSuccess();
    onNotify?.(`"${preset.label}" adicionado ao Radar de Vilões!`);
  };

  const handleSaveModal = (payload: NewWatchlistInput, existing?: WatchlistItem) => {
    if (existing) {
      updateItem(existing.id, payload);
      playSuccess();
      onNotify?.(`"${payload.label}" atualizado!`);
    } else {
      addItem(payload);
      playSuccess();
      onNotify?.(`"${payload.label}" adicionado ao Radar de Vilões!`);
    }
  };

  const handleDeleteModal = (target: WatchlistItem) => {
    deleteItem(target.id);
    playUndo();
    onNotify?.(`"${target.label}" removido do radar.`);
  };

  return (
    <section className="bg-card rounded-3xl p-4 sm:p-5 border border-line shadow-sm space-y-3.5">
      {/* Cabeçalho empilhável no mobile (zero texto esmagado em 360px) */}
      <div className="flex flex-col items-start gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start sm:items-center gap-3 w-full sm:w-auto sm:min-w-0 sm:flex-1">
          {maxEnabled ? (
            <MaxAvatar mood={maxStatusSummary.mood} size="sm" />
          ) : (
            <div className="w-9 h-9 rounded-full bg-accent-soft text-accent-soft-ink flex items-center justify-center shrink-0">
              <Radar className="w-4 h-4" />
            </div>
          )}

          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <h2 className="text-sm sm:text-base font-extrabold text-ink leading-snug">
                Radar de Vilões do Max
              </h2>
              <InfoTip
                title="Como funciona o Radar de Vilões?"
                text="Acompanhe hábitos específicos por palavra-chave (ex.: iFood, Uber, Café) sem precisar criar novas categorias. Defina um teto opcional para o Max avisar antes de passar."
              />
            </div>
            <p className="text-xs font-medium text-ink-secondary leading-snug mt-0.5">
              {maxStatusSummary.message}
            </p>
          </div>
        </div>

        <motion.button
          type="button"
          whileTap={tapScale}
          onClick={() => {
            playTap();
            setEditingItem(null);
            setIsModalOpen(true);
          }}
          className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 bg-accent-soft text-accent-soft-ink hover:opacity-85 border border-line text-xs font-extrabold px-3.5 py-2 min-h-[36px] rounded-xl transition shrink-0"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Monitorar</span>
        </motion.button>
      </div>

      {/* Estado vazio ou lista de hábitos monitorados */}
      {evaluated.length === 0 ? (
        <div className="rounded-2xl bg-elevated border border-line-subtle p-3.5 space-y-2.5">
          <p className="text-xs text-ink-muted leading-snug">
            Toque em um atalho para começar em 1 segundo e ver quanto esse hábito pesa no mês:
          </p>
          <div className="flex flex-wrap gap-1.5">
            {WATCHLIST_PRESETS.map((preset) => (
              <motion.button
                key={preset.id}
                type="button"
                whileTap={tapScale}
                onClick={() => handleQuickAddPreset(preset)}
                className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[36px] rounded-xl bg-card hover:bg-subtle border border-line text-xs font-bold text-ink transition"
              >
                <WatchlistIcon icon={preset.icon} className="w-3.5 h-3.5 text-accent-soft-ink" />
                <span>{preset.shortChip}</span>
              </motion.button>
            ))}
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {evaluated.map((ev) => {
            const hasLimit = Boolean(ev.item.monthlyLimit && ev.item.monthlyLimit > 0);
            const barColor =
              ev.status === 'exceeded'
                ? 'bg-rose-500'
                : ev.status === 'warning'
                  ? 'bg-amber-500'
                  : 'bg-emerald-500';
            const badgeColor =
              ev.status === 'exceeded'
                ? 'bg-rose-500/15 text-rose-500 border-rose-500/25'
                : ev.status === 'warning'
                  ? 'bg-amber-500/15 text-amber-500 border-amber-500/25'
                  : 'bg-emerald-500/15 text-emerald-500 border-emerald-500/25';

            return (
              <div
                key={ev.item.id}
                className="rounded-2xl bg-elevated border border-line-subtle p-3.5 space-y-2.5 flex flex-col justify-between"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0 flex-1">
                    <div
                      className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                        ev.status === 'exceeded'
                          ? 'bg-rose-500/15 text-rose-500'
                          : ev.status === 'warning'
                            ? 'bg-amber-500/15 text-amber-500'
                            : 'bg-accent-soft text-accent-soft-ink'
                      }`}
                    >
                      <WatchlistIcon icon={ev.item.icon} className="w-4 h-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <h3 className="text-xs sm:text-sm font-extrabold text-ink leading-snug break-words">
                        {ev.item.label}
                      </h3>
                      <p className="text-[11px] font-semibold text-ink-muted tabular-nums leading-snug">
                        {ev.count}x no mês
                        {ev.count > 0 && ` • média ${formatCurrency(ev.avgTicket, privacyMode)}`}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <span className="text-sm font-extrabold text-ink tabular-nums whitespace-nowrap">
                      <AnimatedCurrency value={ev.totalSpent} privacyMode={privacyMode} />
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        playTap();
                        setEditingItem(ev.item);
                        setIsModalOpen(true);
                      }}
                      className="w-9 h-9 flex items-center justify-center rounded-xl text-ink-muted hover:text-ink hover:bg-subtle transition shrink-0"
                      aria-label={`Editar ${ev.item.label}`}
                      title={`Editar ${ev.item.label}`}
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {hasLimit && ev.item.monthlyLimit && (
                  <div className="space-y-1.5">
                    <GpuProgressBar
                      percentage={Math.min(100, ev.percentOfLimit ?? 0)}
                      heightClassName="h-2"
                      barClassName={barColor}
                    />
                    <div className="flex items-center justify-between gap-2 text-[11px] tabular-nums">
                      <span className="font-medium text-ink-muted">
                        Teto: {formatCurrency(ev.item.monthlyLimit, privacyMode)}
                      </span>
                      <span
                        className={`font-extrabold px-2 py-0.5 rounded-full border ${badgeColor}`}
                      >
                        {ev.percentOfLimit ?? 0}% usado
                      </span>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      <WatchlistModal
        isOpen={isModalOpen}
        editingItem={editingItem}
        onClose={() => setIsModalOpen(false)}
        onSave={handleSaveModal}
        onDelete={handleDeleteModal}
      />
    </section>
  );
}
