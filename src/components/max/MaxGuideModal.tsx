import { motion } from 'framer-motion';
import {
  ArrowRight,
  Clock,
  FileUp,
  Flag,
  PlusCircle,
  SlidersHorizontal,
  TrendingUp,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { playTap, useSoundEnabled } from '../../utils/soundEngine';
import { BottomSheetModal } from '../motion/BottomSheetModal';
import { SPRING_SNAPPY, useAppMotion } from '../motion/useAppMotion';
import { MaxAvatar } from './MaxAvatar';
import { MaxBrainOutput, MaxMood } from './maxBrain';

interface MaxGuideModalProps {
  isOpen: boolean;
  privacyMode: boolean;
  brain: MaxBrainOutput;
  onClose: () => void;
  onNewTransaction: () => void;
  onImportStatement: () => void;
  onViewPendingBills: () => void;
  onGoToInvestments: () => void;
  onGoToAjustes: () => void;
  recapMonthName?: string | null;
  recapIsPreview?: boolean;
  onOpenRecap?: () => void;
}

export function MaxGuideModal({
  isOpen,
  privacyMode,
  brain,
  onClose,
  onNewTransaction,
  onImportStatement,
  onViewPendingBills,
  onGoToInvestments,
  onGoToAjustes,
  recapMonthName = null,
  recapIsPreview = false,
  onOpenRecap,
}: MaxGuideModalProps) {
  const { reducedMotion, tapScale } = useAppMotion();
  const [soundEnabled, setSoundEnabled] = useSoundEnabled();

  const guideMood: MaxMood = privacyMode
    ? 'privacy'
    : brain.mood === 'calm' || brain.mood === 'hero'
      ? 'hero'
      : brain.mood;

  const shortcuts = [
    {
      label: 'Lançar gasto ou entrada',
      icon: PlusCircle,
      accentClass: 'bg-accent-soft text-accent-soft-ink',
      onClick: () => {
        onClose();
        onNewTransaction();
      },
    },
    {
      label: 'Importar extrato (Itaú / PicPay)',
      icon: FileUp,
      accentClass: 'bg-accent-soft text-accent-soft-ink',
      onClick: () => {
        onClose();
        onImportStatement();
      },
    },
    {
      label: 'Ver contas a pagar',
      icon: Clock,
      accentClass: 'bg-amber-500/15 text-amber-500',
      onClick: () => {
        onClose();
        onViewPendingBills();
      },
    },
    {
      label: 'Simular rendimento no CDB',
      icon: TrendingUp,
      accentClass: 'bg-emerald-500/15 text-emerald-500',
      onClick: () => {
        onClose();
        onGoToInvestments();
      },
    },
    {
      label: 'Contas mensais e limites',
      icon: SlidersHorizontal,
      accentClass: 'bg-subtle text-ink-secondary',
      onClick: () => {
        onClose();
        onGoToAjustes();
      },
    },
  ];

  return (
    <BottomSheetModal
      isOpen={isOpen}
      onClose={onClose}
      maxWidthClass="sm:max-w-md"
      panelClassName="px-5 pb-5 pt-2 sm:p-6 max-h-[92vh] overflow-y-auto space-y-4"
    >
      <div className="flex items-start justify-between gap-2">
        <span className="text-[11px] font-extrabold uppercase tracking-wider text-accent-soft-ink bg-accent-soft px-2.5 py-1 rounded-full">
          Central do Max
        </span>
        <button
          type="button"
          onClick={() => {
            playTap();
            onClose();
          }}
          className="p-2 rounded-full bg-subtle text-ink-muted hover:text-ink transition"
          aria-label="Fechar Central do Max"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Topo com Mascote */}
      <div className="flex flex-col items-center text-center space-y-2.5">
        <MaxAvatar mood={guideMood} size="lg" asButton />
        <div>
          <h2 className="text-lg font-extrabold text-ink tracking-tight">
            Fala, chefe da equipe!
          </h2>
          <p className="text-xs sm:text-sm font-medium text-ink-secondary mt-0.5 max-w-xs mx-auto leading-snug">
            {brain.headline}
          </p>
        </div>
      </div>

      {/* Resumo da Corrida do Mês */}
      <div className="space-y-2">
        <h3 className="text-xs font-extrabold uppercase tracking-wider text-ink-muted">
          Resumo da Corrida do Mês
        </h3>
        <div className="space-y-2">
          {brain.racePoints.map((pt) => (
            <div
              key={pt.title}
              className="flex items-center gap-3 rounded-2xl bg-elevated border border-line-subtle px-3.5 py-2.5"
            >
              <span className="text-lg leading-none shrink-0" aria-hidden="true">
                {pt.emoji}
              </span>
              <div className="min-w-0">
                <p className="text-xs font-extrabold text-ink">{pt.title}</p>
                <p className="text-xs text-ink-secondary truncate tabular-nums">{pt.detail}</p>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Botão / Card de Retrospectiva Mensal do Max */}
      {recapMonthName && onOpenRecap && (
        <motion.button
          type="button"
          whileTap={tapScale}
          onClick={() => {
            playTap();
            onClose();
            onOpenRecap();
          }}
          className="w-full flex items-center justify-between gap-3 rounded-2xl bg-accent-soft border border-line px-4 py-3 text-left hover:opacity-90 transition"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-accent text-accent-fg flex items-center justify-center shrink-0">
              <Flag className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <p className="text-xs sm:text-sm font-extrabold text-ink leading-snug">
                Retrospectiva de {recapMonthName} 🏁
              </p>
              <p className="text-[11px] font-medium text-ink-secondary leading-snug">
                {recapIsPreview
                  ? 'Veja a prévia do seu mês em 3 cartões'
                  : 'Veja sua nota da corrida e conquistas em 3 cartões'}
              </p>
            </div>
          </div>
          <ArrowRight className="w-4 h-4 text-accent-soft-ink shrink-0" />
        </motion.button>
      )}

      {/* Atalhos Rápidos do Max */}
      <div className="space-y-2">
        <h3 className="text-xs font-extrabold uppercase tracking-wider text-ink-muted">
          Atalhos rápidos
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {shortcuts.map((sc, idx) => {
            const Icon = sc.icon;
            const spanFull = idx === shortcuts.length - 1;
            return (
              <motion.button
                key={sc.label}
                type="button"
                whileTap={tapScale}
                onClick={() => {
                  playTap();
                  sc.onClick();
                }}
                className={`flex items-center gap-2.5 p-3 rounded-2xl bg-subtle/80 hover:bg-subtle border border-line text-left transition ${
                  spanFull ? 'sm:col-span-2' : ''
                }`}
              >
                <span
                  className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${sc.accentClass}`}
                >
                  <Icon className="w-4 h-4" />
                </span>
                <span className="text-xs font-bold text-ink leading-tight">{sc.label}</span>
              </motion.button>
            );
          })}
        </div>
      </div>

      {/* Rodapé discreto: Sons Interativos */}
      <div className="pt-2 border-t border-line-subtle flex items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-xs font-bold text-ink-secondary">
          {soundEnabled ? (
            <Volume2 className="w-4 h-4 text-accent-soft-ink" />
          ) : (
            <VolumeX className="w-4 h-4 text-ink-muted" />
          )}
          <span>Sons interativos</span>
        </div>

        <button
          type="button"
          role="switch"
          aria-checked={soundEnabled}
          aria-label={soundEnabled ? 'Desativar sons interativos' : 'Ativar sons interativos'}
          onClick={() => setSoundEnabled(!soundEnabled)}
          className={`relative w-11 h-6 rounded-full p-0.5 transition-colors ${
            soundEnabled ? 'bg-accent' : 'bg-subtle border border-line'
          }`}
        >
          <motion.span
            layout
            transition={reducedMotion ? { duration: 0 } : SPRING_SNAPPY}
            className={`block w-5 h-5 rounded-full shadow-sm ${
              soundEnabled ? 'bg-accent-fg ml-auto' : 'bg-ink-muted mr-auto'
            }`}
          />
        </button>
      </div>
    </BottomSheetModal>
  );
}
