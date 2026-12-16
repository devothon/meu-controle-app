import { motion } from 'framer-motion';
import {
  Car,
  Check,
  Coffee,
  Flame,
  Gamepad2,
  Loader2,
  ShoppingBag,
  ShoppingCart,
  Target,
  Trash2,
  Tv,
  Utensils,
  X,
} from 'lucide-react';
import React, { useEffect, useMemo, useState } from 'react';
import { playTap } from '../../utils/soundEngine';
import {
  NewWatchlistInput,
  parseWatchlistKeywords,
  WATCHLIST_PRESETS,
  WatchlistIconKey,
  WatchlistItem,
} from '../../utils/watchlist';
import { CurrencyInput } from '../CurrencyInput';
import { BottomSheetModal } from '../motion/BottomSheetModal';
import { useAppMotion } from '../motion/useAppMotion';
import { UnsavedChangesBanner } from '../UnsavedChangesBanner';

export const WATCHLIST_ICON_OPTIONS: Array<{ key: WatchlistIconKey; label: string }> = [
  { key: 'utensils', label: 'Delivery / Comida' },
  { key: 'car', label: 'Transporte' },
  { key: 'coffee', label: 'Café / Lanches' },
  { key: 'shopping', label: 'Mercado' },
  { key: 'gamepad', label: 'Jogos / Lazer' },
  { key: 'bag', label: 'Compras' },
  { key: 'tv', label: 'Streaming' },
  { key: 'flame', label: 'Alerta' },
  { key: 'target', label: 'Meta' },
];

export function WatchlistIcon({
  icon,
  className = 'w-5 h-5',
}: {
  icon: WatchlistIconKey;
  className?: string;
}) {
  switch (icon) {
    case 'utensils':
      return <Utensils className={className} />;
    case 'car':
      return <Car className={className} />;
    case 'coffee':
      return <Coffee className={className} />;
    case 'shopping':
      return <ShoppingCart className={className} />;
    case 'gamepad':
      return <Gamepad2 className={className} />;
    case 'bag':
      return <ShoppingBag className={className} />;
    case 'tv':
      return <Tv className={className} />;
    case 'target':
      return <Target className={className} />;
    case 'flame':
    default:
      return <Flame className={className} />;
  }
}

interface WatchlistModalProps {
  isOpen: boolean;
  editingItem: WatchlistItem | null;
  onClose: () => void;
  onSave: (payload: NewWatchlistInput, existing?: WatchlistItem) => void;
  onDelete?: (item: WatchlistItem) => void;
}

export function WatchlistModal({
  isOpen,
  editingItem,
  onClose,
  onSave,
  onDelete,
}: WatchlistModalProps) {
  const { tapScale } = useAppMotion();

  const [label, setLabel] = useState('');
  const [keywordsText, setKeywordsText] = useState('');
  const [monthlyLimit, setMonthlyLimit] = useState(0);
  const [icon, setIcon] = useState<WatchlistIconKey>('utensils');
  const [formError, setFormError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showDiscardConfirm, setShowDiscardConfirm] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setFormError('');
    setIsSubmitting(false);
    setShowDiscardConfirm(false);
    setConfirmDelete(false);

    if (editingItem) {
      setLabel(editingItem.label);
      setKeywordsText(editingItem.keywords.join(', '));
      setMonthlyLimit(editingItem.monthlyLimit ?? 0);
      setIcon(editingItem.icon);
    } else {
      setLabel('');
      setKeywordsText('');
      setMonthlyLimit(0);
      setIcon('utensils');
    }
  }, [isOpen, editingItem]);

  const isDirty = useMemo(() => {
    if (editingItem) {
      return (
        label.trim() !== editingItem.label.trim() ||
        keywordsText.trim() !== editingItem.keywords.join(', ').trim() ||
        monthlyLimit !== (editingItem.monthlyLimit ?? 0) ||
        icon !== editingItem.icon
      );
    }
    return label.trim().length > 0 || keywordsText.trim().length > 0 || monthlyLimit > 0;
  }, [editingItem, label, keywordsText, monthlyLimit, icon]);

  const handleRequestClose = () => {
    if (isSubmitting) return;
    if (isDirty) {
      setShowDiscardConfirm(true);
      return;
    }
    onClose();
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;

    const cleanLabel = label.trim();
    if (!cleanLabel) {
      setFormError('Dê um nome curto para o hábito (ex.: iFood, Uber, Café).');
      return;
    }

    const parsedKeywords = parseWatchlistKeywords(keywordsText);
    const finalKeywords = parsedKeywords.length > 0 ? parsedKeywords : [cleanLabel];

    setIsSubmitting(true);
    try {
      onSave(
        {
          label: cleanLabel,
          keywords: finalKeywords,
          monthlyLimit: monthlyLimit > 0 ? monthlyLimit : null,
          icon,
        },
        editingItem ?? undefined
      );
      onClose();
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <BottomSheetModal
      isOpen={isOpen}
      onClose={handleRequestClose}
      maxWidthClass="sm:max-w-md"
      panelClassName="px-5 pb-5 pt-2 sm:p-6 max-h-[92vh] overflow-y-auto"
    >
      <div className="flex items-center justify-between mb-4">
        <div>
          <h2 className="text-lg font-extrabold text-ink tracking-tight">
            {editingItem ? 'Editar hábito monitorado' : 'Monitorar hábito'}
          </h2>
          <p className="text-xs text-ink-muted">
            O Max agrupa automaticamente os gastos que batem com essas palavras
          </p>
        </div>
        <button
          type="button"
          onClick={handleRequestClose}
          className="p-2 rounded-full bg-subtle text-ink-muted hover:text-ink transition"
          aria-label="Fechar"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {showDiscardConfirm && (
        <UnsavedChangesBanner
          onKeepEditing={() => setShowDiscardConfirm(false)}
          onDiscard={() => {
            setShowDiscardConfirm(false);
            onClose();
          }}
        />
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        {!editingItem && (
          <div>
            <span className="block text-[11px] font-bold uppercase tracking-wider text-ink-muted mb-1.5">
              Atalhos rápidos
            </span>
            <div className="flex flex-wrap gap-1.5">
              {WATCHLIST_PRESETS.map((preset) => {
                const selected =
                  label.trim().toLowerCase() === preset.label.toLowerCase() &&
                  icon === preset.icon;
                return (
                  <motion.button
                    key={preset.id}
                    type="button"
                    whileTap={tapScale}
                    onClick={() => {
                      playTap();
                      setLabel(preset.label);
                      setKeywordsText(preset.keywords.join(', '));
                      setIcon(preset.icon);
                      setFormError('');
                    }}
                    className={`inline-flex items-center gap-1.5 px-3 py-2 min-h-[36px] rounded-full text-xs font-bold border transition ${
                      selected
                        ? 'border-accent bg-accent-soft text-accent-soft-ink'
                        : 'border-line bg-subtle text-ink-secondary hover:text-ink'
                    }`}
                  >
                    <WatchlistIcon icon={preset.icon} className="w-3.5 h-3.5" />
                    <span>{preset.label}</span>
                  </motion.button>
                );
              })}
            </div>
          </div>
        )}

        <div>
          <span className="block text-xs font-bold text-ink-secondary mb-1.5">
            Escolha um ícone
          </span>
          <div className="grid grid-cols-5 sm:grid-cols-9 gap-2">
            {WATCHLIST_ICON_OPTIONS.map((opt) => {
              const active = icon === opt.key;
              return (
                <motion.button
                  key={opt.key}
                  type="button"
                  whileTap={tapScale}
                  onClick={() => {
                    playTap();
                    setIcon(opt.key);
                  }}
                  aria-label={opt.label}
                  title={opt.label}
                  className={`h-11 rounded-2xl border-2 flex items-center justify-center transition ${
                    active
                      ? 'border-accent bg-accent text-accent-fg shadow-sm'
                      : 'border-line bg-subtle text-ink-secondary hover:text-ink'
                  }`}
                >
                  <WatchlistIcon icon={opt.key} className="w-5 h-5" />
                </motion.button>
              );
            })}
          </div>
        </div>

        <div>
          <label
            htmlFor="watch-label"
            className="block text-xs font-bold text-ink-secondary mb-1"
          >
            Nome do hábito
          </label>
          <input
            id="watch-label"
            type="text"
            value={label}
            onChange={(e) => {
              setLabel(e.target.value);
              setFormError('');
            }}
            placeholder="Ex: iFood, Uber, Café..."
            maxLength={50}
            className="w-full px-3.5 py-2.5 rounded-xl bg-subtle border border-line text-base text-ink placeholder:text-ink-muted focus:outline-none focus:border-accent focus:bg-card"
          />
        </div>

        <div>
          <label
            htmlFor="watch-keywords"
            className="block text-xs font-bold text-ink-secondary mb-1"
          >
            Palavras-chave (separadas por vírgula)
          </label>
          <input
            id="watch-keywords"
            type="text"
            value={keywordsText}
            onChange={(e) => {
              setKeywordsText(e.target.value);
              setFormError('');
            }}
            placeholder="Ex: ifood, rappi, delivery"
            maxLength={140}
            className="w-full px-3.5 py-2.5 rounded-xl bg-subtle border border-line text-base text-ink placeholder:text-ink-muted focus:outline-none focus:border-accent focus:bg-card"
          />
          <p className="text-[11px] text-ink-muted mt-1">
            Se deixar em branco, usamos o próprio nome acima para buscar na descrição.
          </p>
        </div>

        <div>
          <label
            htmlFor="watch-limit"
            className="block text-xs font-bold text-ink-secondary mb-1"
          >
            Teto mensal opcional (avisa em 75% e 100%)
          </label>
          <CurrencyInput id="watch-limit" value={monthlyLimit} onChange={setMonthlyLimit} />
          <p className="text-[11px] text-ink-muted mt-1">
            Deixe R$ 0,00 se quiser apenas contar frequência e total sem teto fixo.
          </p>
        </div>

        {formError && (
          <p className="text-xs font-semibold text-rose-500 text-center bg-rose-500/10 py-2 px-3 rounded-xl">
            {formError}
          </p>
        )}

        <motion.button
          type="submit"
          whileTap={tapScale}
          disabled={isSubmitting}
          className="w-full flex items-center justify-center gap-2 bg-accent hover:bg-accent-hover disabled:opacity-50 text-accent-fg font-bold text-base py-3.5 rounded-2xl shadow-md transition"
        >
          {isSubmitting ? (
            <Loader2 className="w-5 h-5 animate-spin" />
          ) : (
            <Check className="w-5 h-5" />
          )}
          {isSubmitting ? 'Salvando...' : editingItem ? 'Salvar alterações' : 'Ativar no radar'}
        </motion.button>

        {editingItem && onDelete && (
          <div className="pt-2 border-t border-line-subtle">
            {confirmDelete ? (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-rose-500/10 border border-rose-500/25 px-3.5 py-2.5">
                <span className="text-xs font-bold text-rose-500">
                  Excluir este item do radar?
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(false)}
                    className="px-3 py-2 min-h-[36px] rounded-xl bg-subtle text-xs font-bold text-ink-secondary"
                  >
                    Cancelar
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onDelete(editingItem);
                      onClose();
                    }}
                    className="px-3 py-2 min-h-[36px] rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold transition"
                  >
                    Sim, excluir
                  </button>
                </div>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => {
                  playTap();
                  setConfirmDelete(true);
                }}
                className="w-full inline-flex items-center justify-center gap-1.5 py-2.5 min-h-[40px] rounded-xl text-xs font-bold text-rose-500 hover:bg-rose-500/10 transition"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Excluir item monitorado
              </button>
            )}
          </div>
        )}
      </form>
    </BottomSheetModal>
  );
}
