import { motion } from 'framer-motion';
import { Check, Loader2, X } from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { INVESTMENT_SHORTCUTS } from '../../data/initialData';
import { NewInvestmentInput } from '../../hooks/useFinanceStore';
import { Investment, YieldType } from '../../types';
import { getTodayISO } from '../../utils/format';
import { playTap } from '../../utils/soundEngine';
import { CurrencyInput } from '../CurrencyInput';
import { BottomSheetModal } from '../motion/BottomSheetModal';
import { useAppMotion } from '../motion/useAppMotion';
import { UnsavedChangesBanner } from '../UnsavedChangesBanner';

interface InvestmentModalProps {
  isOpen: boolean;
  editingItem: Investment | null;
  onClose: () => void;
  onSave: (payload: NewInvestmentInput, existing?: Investment) => void;
}

export function InvestmentModal({
  isOpen,
  editingItem,
  onClose,
  onSave,
}: InvestmentModalProps) {
  const { tapScale } = useAppMotion();
  const todayIso = getTodayISO();

  const [amount, setAmount] = useState<number>(0);
  const [date, setDate] = useState<string>(todayIso);
  const [selectedShortcutId, setSelectedShortcutId] = useState<string>(INVESTMENT_SHORTCUTS[0].id);
  const [typeName, setTypeName] = useState<string>(INVESTMENT_SHORTCUTS[0].type);
  const [yieldType, setYieldType] = useState<YieldType>('cdi');
  const [yieldPercentStr, setYieldPercentStr] = useState<string>('100');
  const [institutionOrGoal, setInstitutionOrGoal] = useState<string>('');
  const [formError, setFormError] = useState<string>('');
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [showDiscardConfirm, setShowDiscardConfirm] = useState<boolean>(false);

  const applyShortcut = (shortcutId: string) => {
    const sc = INVESTMENT_SHORTCUTS.find((s) => s.id === shortcutId);
    if (!sc) return;
    setSelectedShortcutId(sc.id);
    setTypeName(sc.type);
    setYieldType(sc.yieldType);
    setYieldPercentStr(String(sc.yieldPercent));
  };

  useEffect(() => {
    if (!isOpen) return;
    setFormError('');
    setIsSubmitting(false);
    setShowDiscardConfirm(false);
    if (editingItem) {
      setAmount(editingItem.amount);
      setDate(editingItem.date);
      setTypeName(editingItem.type || 'CDB');
      setYieldType(editingItem.yieldType ?? 'cdi');
      setYieldPercentStr(
        String(typeof editingItem.yieldPercent === 'number' ? editingItem.yieldPercent : 100)
      );
      setInstitutionOrGoal(editingItem.institutionOrGoal);
      const matching = INVESTMENT_SHORTCUTS.find(
        (s) => s.type === editingItem.type && s.yieldType === (editingItem.yieldType ?? 'cdi')
      );
      setSelectedShortcutId(matching?.id ?? 'personalizado');
    } else {
      setAmount(0);
      setDate(getTodayISO());
      applyShortcut(INVESTMENT_SHORTCUTS[0].id);
      setInstitutionOrGoal('');
    }
  }, [isOpen, editingItem]);

  const isDirty = editingItem
    ? amount !== editingItem.amount ||
      date !== editingItem.date ||
      typeName !== (editingItem.type || 'CDB') ||
      yieldType !== (editingItem.yieldType ?? 'cdi') ||
      yieldPercentStr !==
        String(typeof editingItem.yieldPercent === 'number' ? editingItem.yieldPercent : 100) ||
      institutionOrGoal !== editingItem.institutionOrGoal
    : amount > 0 || institutionOrGoal.trim() !== '';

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

    if (amount <= 0) {
      setFormError('Informe o valor que você guardou.');
      return;
    }
    setIsSubmitting(true);
    try {
      const parsedPct = Number(yieldPercentStr.replace(',', '.'));
      const safePct = Number.isFinite(parsedPct) && parsedPct >= 0 ? parsedPct : 100;
      const cleanGoal = institutionOrGoal.trim() || typeName;

      onSave(
        {
          amount,
          date: date || todayIso,
          type: typeName,
          institutionOrGoal: cleanGoal,
          yieldType,
          yieldPercent: yieldType === 'poupanca' ? 100 : yieldType === 'nenhum' ? 0 : safePct,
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
            {editingItem ? 'Editar investimento' : 'Novo investimento'}
          </h2>
          <p className="text-xs text-ink-muted">
            Escolha onde guardou para calcular o rendimento sozinho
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
          <div>
            <label
              htmlFor="inv-amount"
              className="block text-xs font-bold text-ink-secondary mb-1.5 text-center"
            >
              Quanto você guardou?
            </label>
            <CurrencyInput
              id="inv-amount"
              value={amount}
              onChange={(v) => {
                setAmount(v);
                if (formError) setFormError('');
              }}
              large
              autoFocus
            />
            {formError && (
              <p className="text-xs font-bold text-rose-500 text-center mt-1.5">{formError}</p>
            )}
          </div>

          <div>
            <span className="block text-xs font-bold text-ink-secondary mb-1.5">
              Tipo de investimento (atalhos rápidos)
            </span>
            <div className="flex flex-wrap gap-2">
              {INVESTMENT_SHORTCUTS.map((sc) => {
                const selected = selectedShortcutId === sc.id;
                return (
                  <motion.button
                    key={sc.id}
                    type="button"
                    whileTap={tapScale}
                    onClick={() => {
                      playTap();
                      applyShortcut(sc.id);
                    }}
                    className={`px-3 py-2 rounded-xl border-2 text-xs font-bold transition ${
                      selected
                        ? 'border-accent bg-accent-soft text-accent-soft-ink'
                        : 'border-line bg-card text-ink-secondary hover:bg-subtle'
                    }`}
                  >
                    {sc.chipLabel}
                  </motion.button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="inv-yield-type"
                className="block text-xs font-bold text-ink-secondary mb-1.5"
              >
                Rende por qual índice?
              </label>
              <select
                id="inv-yield-type"
                value={yieldType}
                onChange={(e) => setYieldType(e.target.value as YieldType)}
                className="w-full rounded-xl bg-subtle border border-line px-3 py-2.5 text-base font-bold text-ink focus:outline-none focus:border-accent"
              >
                <option value="cdi">% do CDI</option>
                <option value="selic">% da Selic</option>
                <option value="poupanca">Poupança</option>
                <option value="prefixado">Taxa fixa (% ao ano)</option>
                <option value="nenhum">Sem rendimento automático</option>
              </select>
            </div>

            {yieldType !== 'poupanca' && yieldType !== 'nenhum' ? (
              <div>
                <label
                  htmlFor="inv-yield-pct"
                  className="block text-xs font-bold text-ink-secondary mb-1.5"
                >
                  {yieldType === 'prefixado' ? 'Taxa anual (%)' : 'Percentual (%)'}
                </label>
                <div className="relative flex items-center rounded-xl bg-subtle border border-line focus-within:border-accent focus-within:bg-card px-3 py-2.5">
                  <input
                    id="inv-yield-pct"
                    type="text"
                    inputMode="decimal"
                    value={yieldPercentStr}
                    onChange={(e) => setYieldPercentStr(e.target.value)}
                    className="w-full bg-transparent text-base font-extrabold text-ink focus:outline-none"
                  />
                  <span className="text-xs font-bold text-ink-muted ml-1">
                    {yieldType === 'cdi'
                      ? '% CDI'
                      : yieldType === 'selic'
                        ? '% Selic'
                        : '% a.a.'}
                  </span>
                </div>
              </div>
            ) : (
              <div className="flex flex-col justify-end">
                <div className="rounded-xl bg-subtle border border-line px-3 py-2.5 text-xs font-semibold text-ink-muted">
                  {yieldType === 'poupanca'
                    ? 'Regra oficial (isenta de IR)'
                    : 'Sem cálculo de juros fixos'}
                </div>
              </div>
            )}
          </div>

          <div>
            <label
              htmlFor="inv-goal"
              className="block text-xs font-bold text-ink-secondary mb-1.5"
            >
              Onde está investindo? (banco ou objetivo)
            </label>
            <input
              id="inv-goal"
              type="text"
              value={institutionOrGoal}
              onChange={(e) => setInstitutionOrGoal(e.target.value)}
              placeholder='Ex: "CDB Itaú - Reserva", "Caixinha Nubank"'
              maxLength={60}
              className="w-full rounded-xl bg-subtle border border-line px-3.5 py-2.5 text-base font-medium text-ink placeholder:text-ink-muted focus:outline-none focus:border-accent focus:bg-card transition"
            />
          </div>

          <div>
            <label
              htmlFor="inv-date"
              className="block text-xs font-bold text-ink-secondary mb-1.5"
            >
              Data da aplicação
            </label>
            <input
              id="inv-date"
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="w-full rounded-xl bg-subtle border border-line px-3.5 py-2.5 text-base font-semibold text-ink focus:outline-none focus:border-accent focus:bg-card transition"
            />
          </div>

          <button
            type="submit"
            disabled={isSubmitting}
            className="w-full flex items-center justify-center gap-2 bg-accent hover:bg-accent-hover text-accent-fg font-bold text-base py-3.5 rounded-2xl shadow-md transition disabled:opacity-50"
          >
            {isSubmitting ? (
              <Loader2 className="w-5 h-5 animate-spin" />
            ) : (
              <Check className="w-5 h-5" />
            )}
            {isSubmitting
              ? 'Salvando...'
              : editingItem
                ? 'Salvar alterações'
                : 'Registrar aporte'}
          </button>
        </form>
    </BottomSheetModal>
  );
}
