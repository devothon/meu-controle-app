import { AnimatePresence, motion } from 'framer-motion';
import {
  Brain,
  Car,
  Check,
  ChevronDown,
  Coffee,
  Flame,
  Fuel,
  Gamepad2,
  Loader2,
  Pill,
  ShoppingBag,
  ShoppingCart,
  Sparkles,
  Target,
  Trash2,
  Tv,
  Utensils,
  X,
} from 'lucide-react';
import React, { useEffect, useMemo, useState } from 'react';
import {
  detectSmartDomainFromLabel,
  normalizeMerchantText,
  SmartDomainId,
  useMaxBrain,
} from '../../utils/smartMerchantClassifier';
import { playTap, playUndo } from '../../utils/soundEngine';
import {
  NewWatchlistInput,
  parseWatchlistKeywords,
  resolveWatchlistDomainId,
  WATCHLIST_PRESETS,
  WatchlistIconKey,
  WatchlistItem,
} from '../../utils/watchlist';
import { CurrencyInput } from '../CurrencyInput';
import { BottomSheetModal } from '../motion/BottomSheetModal';
import { useAppMotion } from '../motion/useAppMotion';
import { UnsavedChangesBanner } from '../UnsavedChangesBanner';

export const WATCHLIST_ICON_OPTIONS: Array<{ key: WatchlistIconKey; label: string }> = [
  { key: 'fuel', label: 'Gasolina / Posto' },
  { key: 'utensils', label: 'Delivery / Comida' },
  { key: 'car', label: 'Transporte' },
  { key: 'bag', label: 'Compras Online' },
  { key: 'shopping', label: 'Mercado' },
  { key: 'coffee', label: 'Café / Lanches' },
  { key: 'pill', label: 'Farmácia / Saúde' },
  { key: 'tv', label: 'Assinaturas / Streaming' },
  { key: 'gamepad', label: 'Jogos / Lazer' },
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
    case 'fuel':
      return <Fuel className={className} />;
    case 'pill':
      return <Pill className={className} />;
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
  initialDraft?: NewWatchlistInput | null;
  onClose: () => void;
  onSave: (payload: NewWatchlistInput, existing?: WatchlistItem) => void;
  onDelete?: (item: WatchlistItem) => void;
}

export function WatchlistModal({
  isOpen,
  editingItem,
  initialDraft = null,
  onClose,
  onSave,
  onDelete,
}: WatchlistModalProps) {
  const { tapScale, reducedMotion } = useAppMotion();
  const { memory, undoMerchantRule } = useMaxBrain();

  const [label, setLabel] = useState('');
  const [keywordsText, setKeywordsText] = useState('');
  const [monthlyLimit, setMonthlyLimit] = useState(0);
  const [icon, setIcon] = useState<WatchlistIconKey>('utensils');
  const [domainId, setDomainId] = useState<SmartDomainId | undefined>(undefined);
  const [excludeKeywords, setExcludeKeywords] = useState<string[] | undefined>(undefined);
  const [formError, setFormError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showDiscardConfirm, setShowDiscardConfirm] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [showLearnedRules, setShowLearnedRules] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setFormError('');
    setIsSubmitting(false);
    setShowDiscardConfirm(false);
    setConfirmDelete(false);
    setShowLearnedRules(false);

    if (editingItem) {
      setLabel(editingItem.label);
      setKeywordsText(editingItem.keywords.join(', '));
      setMonthlyLimit(editingItem.monthlyLimit ?? 0);
      setIcon(editingItem.icon);
      setDomainId(editingItem.domainId);
      setExcludeKeywords(editingItem.excludeKeywords);
    } else if (initialDraft) {
      setLabel(initialDraft.label);
      setKeywordsText(initialDraft.keywords.join(', '));
      setMonthlyLimit(initialDraft.monthlyLimit ?? 0);
      setIcon(initialDraft.icon);
      setDomainId(initialDraft.domainId);
      setExcludeKeywords(initialDraft.excludeKeywords);
    } else {
      setLabel('');
      setKeywordsText('');
      setMonthlyLimit(0);
      setIcon('fuel');
      setDomainId(undefined);
      setExcludeKeywords(undefined);
    }
  }, [isOpen, editingItem, initialDraft]);

  const matchedSmartDomain = useMemo(() => detectSmartDomainFromLabel(label), [label]);

  const showSmartFillButton = useMemo(() => {
    if (!matchedSmartDomain) return false;
    const currentSet = new Set(
      parseWatchlistKeywords(keywordsText).map((k) => normalizeMerchantText(k) || k.toLowerCase())
    );
    const missingAny = matchedSmartDomain.keywords.some(
      (kw) => !currentSet.has(normalizeMerchantText(kw) || kw.toLowerCase())
    );
    return missingAny || domainId !== matchedSmartDomain.id;
  }, [matchedSmartDomain, keywordsText, domainId]);

  const activeTargetId = useMemo(() => {
    if (editingItem) {
      return resolveWatchlistDomainId(editingItem) ?? editingItem.id;
    }
    return domainId ?? matchedSmartDomain?.id ?? null;
  }, [editingItem, domainId, matchedSmartDomain]);

  const learnedIncludes = useMemo(
    () => (activeTargetId ? memory.learnedIncludes[activeTargetId] ?? [] : []),
    [activeTargetId, memory.learnedIncludes]
  );

  const learnedExcludes = useMemo(
    () => (activeTargetId ? memory.learnedExcludes[activeTargetId] ?? [] : []),
    [activeTargetId, memory.learnedExcludes]
  );

  const totalLearnedRules = learnedIncludes.length + learnedExcludes.length;

  const isDirty = useMemo(() => {
    if (editingItem) {
      return (
        label.trim() !== editingItem.label.trim() ||
        keywordsText.trim() !== editingItem.keywords.join(', ').trim() ||
        monthlyLimit !== (editingItem.monthlyLimit ?? 0) ||
        icon !== editingItem.icon
      );
    }
    if (initialDraft) {
      return (
        label.trim() !== initialDraft.label.trim() ||
        keywordsText.trim() !== initialDraft.keywords.join(', ').trim() ||
        monthlyLimit !== (initialDraft.monthlyLimit ?? 0) ||
        icon !== initialDraft.icon
      );
    }
    return label.trim().length > 0 || keywordsText.trim().length > 0 || monthlyLimit > 0;
  }, [editingItem, initialDraft, label, keywordsText, monthlyLimit, icon]);

  const handleRequestClose = () => {
    if (isSubmitting) return;
    if (isDirty) {
      setShowDiscardConfirm(true);
      return;
    }
    onClose();
  };

  const handleApplySmartDomain = () => {
    if (!matchedSmartDomain) return;
    playTap();
    setKeywordsText(matchedSmartDomain.keywords.join(', '));
    setIcon(matchedSmartDomain.icon);
    setDomainId(matchedSmartDomain.id);
    setExcludeKeywords([...matchedSmartDomain.excludeKeywords]);
    setFormError('');
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;

    const cleanLabel = label.trim();
    if (!cleanLabel) {
      setFormError('Dê um nome curto para o hábito (ex.: Gasolina, iFood, Uber).');
      return;
    }

    const parsedKeywords = parseWatchlistKeywords(keywordsText);
    const finalKeywords = parsedKeywords.length > 0 ? parsedKeywords : [cleanLabel];
    const resolvedDomain = domainId ?? matchedSmartDomain?.id;
    const resolvedExcludes =
      excludeKeywords && excludeKeywords.length > 0
        ? excludeKeywords
        : matchedSmartDomain?.excludeKeywords;

    setIsSubmitting(true);
    try {
      onSave(
        {
          label: cleanLabel,
          keywords: finalKeywords,
          monthlyLimit: monthlyLimit > 0 ? monthlyLimit : null,
          icon,
          ...(resolvedDomain ? { domainId: resolvedDomain } : {}),
          ...(resolvedExcludes && resolvedExcludes.length > 0
            ? { excludeKeywords: resolvedExcludes }
            : {}),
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
      <div className="flex items-center justify-between gap-2 mb-4">
        <div className="min-w-0">
          <h2 className="text-lg font-extrabold text-ink tracking-tight leading-snug">
            {editingItem ? 'Editar hábito monitorado' : 'Monitorar hábito'}
          </h2>
          <p className="text-xs text-ink-muted leading-snug">
            O Max agrupa automaticamente os gastos que batem com essas palavras
          </p>
        </div>
        <button
          type="button"
          onClick={handleRequestClose}
          className="w-10 h-10 rounded-full bg-subtle text-ink-muted hover:text-ink flex items-center justify-center transition shrink-0"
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
              Atalhos inteligentes
            </span>
            <div className="flex flex-wrap gap-1.5">
              {WATCHLIST_PRESETS.map((preset) => {
                const selected =
                  label.trim().toLowerCase() === preset.label.toLowerCase() &&
                  domainId === preset.domainId;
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
                      setDomainId(preset.domainId);
                      setExcludeKeywords([...preset.excludeKeywords]);
                      setFormError('');
                    }}
                    className={`inline-flex items-center gap-1.5 px-3 py-2 min-h-[36px] rounded-full text-xs font-bold border transition ${
                      selected
                        ? 'border-accent bg-accent-soft text-accent-soft-ink'
                        : 'border-line bg-subtle text-ink-secondary hover:text-ink'
                    }`}
                  >
                    <span aria-hidden="true">{preset.emoji}</span>
                    <span>{preset.shortLabel}</span>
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
          <div className="grid grid-cols-6 sm:grid-cols-11 gap-1.5">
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
                  <WatchlistIcon icon={opt.key} className="w-4 h-4 sm:w-5 sm:h-5" />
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
            placeholder="Ex: Gasolina, iFood, Uber..."
            maxLength={50}
            className="w-full px-3.5 py-2.5 rounded-xl bg-subtle border border-line text-base text-ink placeholder:text-ink-muted focus:outline-none focus:border-accent focus:bg-card"
          />

          {showSmartFillButton && matchedSmartDomain && (
            <motion.button
              type="button"
              whileTap={tapScale}
              onClick={handleApplySmartDomain}
              className="mt-2 w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 min-h-[36px] rounded-xl bg-accent-soft text-accent-soft-ink border border-line text-xs font-extrabold hover:opacity-90 transition"
            >
              <Sparkles className="w-3.5 h-3.5 shrink-0" />
              <span>
                ✨ Preencher palavras-chave inteligentes ({matchedSmartDomain.shortLabel})
              </span>
            </motion.button>
          )}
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
            placeholder="Ex: posto, gasolina, shell, ipiranga"
            maxLength={600}
            className="w-full px-3.5 py-2.5 rounded-xl bg-subtle border border-line text-base text-ink placeholder:text-ink-muted focus:outline-none focus:border-accent focus:bg-card"
          />
          <p className="text-[11px] text-ink-muted mt-1 leading-snug">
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
          <p className="text-[11px] text-ink-muted mt-1 leading-snug">
            Deixe R$ 0,00 se quiser apenas contar frequência e total sem teto fixo.
          </p>
        </div>

        {activeTargetId && totalLearnedRules > 0 && (
          <div className="rounded-2xl bg-subtle border border-line overflow-hidden">
            <button
              type="button"
              onClick={() => {
                playTap();
                setShowLearnedRules((v) => !v);
              }}
              className="w-full px-3.5 py-2.5 min-h-[38px] flex items-center justify-between gap-2 text-xs font-bold text-ink"
            >
              <span className="inline-flex items-center gap-1.5 min-w-0">
                <Brain className="w-3.5 h-3.5 text-accent-soft-ink shrink-0" />
                <span>Regras aprendidas pelo Max ({totalLearnedRules})</span>
              </span>
              <ChevronDown
                className={`w-4 h-4 text-ink-muted shrink-0 transition-transform ${
                  showLearnedRules ? 'rotate-180' : ''
                }`}
              />
            </button>

            <AnimatePresence initial={false}>
              {showLearnedRules && (
                <motion.div
                  initial={reducedMotion ? undefined : { opacity: 0, height: 0 }}
                  animate={reducedMotion ? undefined : { opacity: 1, height: 'auto' }}
                  exit={reducedMotion ? undefined : { opacity: 0, height: 0 }}
                  className="px-3.5 pb-3 pt-1 border-t border-line-subtle space-y-1.5"
                >
                  {learnedIncludes.map((sig) => (
                    <div
                      key={`inc-${sig}`}
                      className="flex items-center justify-between gap-2 rounded-xl bg-card border border-line-subtle px-2.5 py-1.5"
                    >
                      <div className="min-w-0 flex-1">
                        <span className="text-xs font-bold text-ink break-words block">
                          {sig}
                        </span>
                        <span className="text-[10px] font-bold text-emerald-500">
                          Sempre incluir
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          playUndo();
                          undoMerchantRule(activeTargetId, sig);
                        }}
                        className="px-2.5 py-1.5 min-h-[36px] rounded-lg bg-subtle text-[11px] font-bold text-ink-secondary hover:text-rose-500 transition shrink-0"
                      >
                        Remover
                      </button>
                    </div>
                  ))}
                  {learnedExcludes.map((sig) => (
                    <div
                      key={`exc-${sig}`}
                      className="flex items-center justify-between gap-2 rounded-xl bg-card border border-line-subtle px-2.5 py-1.5"
                    >
                      <div className="min-w-0 flex-1">
                        <span className="text-xs font-bold text-ink break-words block">
                          {sig}
                        </span>
                        <span className="text-[10px] font-bold text-amber-500">
                          Ignorar neste hábito
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          playUndo();
                          undoMerchantRule(activeTargetId, sig);
                        }}
                        className="px-2.5 py-1.5 min-h-[36px] rounded-lg bg-subtle text-[11px] font-bold text-ink-secondary hover:text-rose-500 transition shrink-0"
                      >
                        Remover
                      </button>
                    </div>
                  ))}
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        )}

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
