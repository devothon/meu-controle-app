import { RefreshCw, SlidersHorizontal, TrendingUp } from 'lucide-react';
import React, { useState } from 'react';
import { RatesData } from '../../types';
import { formatDateBR, getTodayISO } from '../../utils/format';

interface RatesHeaderBarProps {
  rates: RatesData;
  isRefreshingRates: boolean;
  onRefreshRates: () => Promise<{ ok: boolean; message: string }>;
  onSetManualRates: (cdi: number, selic: number) => void;
  onNotify: (msg: string) => void;
}

export function formatRatePercent(val: number): string {
  return `${val.toFixed(2).replace('.', ',')}%`;
}

export function RatesHeaderBar({
  rates,
  isRefreshingRates,
  onRefreshRates,
  onSetManualRates,
  onNotify,
}: RatesHeaderBarProps) {
  const todayIso = getTodayISO();
  const [showEditor, setShowEditor] = useState(false);
  const [manualCdi, setManualCdi] = useState<string>(String(rates.cdi));
  const [manualSelic, setManualSelic] = useState<string>(String(rates.selic));

  const datePart = rates.updatedAt.slice(0, 10);
  const updatedLabel =
    rates.source === 'manual'
      ? 'Taxa ajustada manualmente'
      : datePart === todayIso
        ? 'Atualizado hoje'
        : `Atualizado em ${formatDateBR(datePart)}`;

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const cdi = Number(manualCdi.replace(',', '.'));
    const selic = Number(manualSelic.replace(',', '.'));
    if (!Number.isFinite(cdi) || cdi <= 0 || !Number.isFinite(selic) || selic <= 0) {
      onNotify('Informe valores válidos para CDI e Selic.');
      return;
    }
    onSetManualRates(cdi, selic);
    setShowEditor(false);
    onNotify('Taxas manuais aplicadas!');
  };

  return (
    <div className="bg-card border border-line rounded-2xl px-4 py-3 shadow-sm space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2 text-xs sm:text-sm">
          <span className="inline-flex items-center gap-1.5 font-extrabold bg-accent-soft text-accent-soft-ink px-3 py-1 rounded-full">
            <TrendingUp className="w-3.5 h-3.5" />
            CDI atual: {formatRatePercent(rates.cdi)} a.a.
          </span>
          <span className="font-semibold text-ink-secondary">
            Selic: {formatRatePercent(rates.selic)} a.a.
          </span>
          <span className="text-xs text-ink-muted">• {updatedLabel}</span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={isRefreshingRates}
            onClick={async () => {
              const res = await onRefreshRates();
              onNotify(res.message);
            }}
            className="inline-flex items-center gap-1.5 text-xs font-bold bg-subtle hover:opacity-85 text-ink px-3 py-2 min-h-[36px] rounded-xl border border-line transition disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isRefreshingRates ? 'animate-spin' : ''}`} />
            Atualizar taxas
          </button>

          <button
            type="button"
            onClick={() => {
              setManualCdi(String(rates.cdi).replace('.', ','));
              setManualSelic(String(rates.selic).replace('.', ','));
              setShowEditor((v) => !v);
            }}
            className="w-9 h-9 flex items-center justify-center rounded-xl bg-subtle text-ink-muted hover:text-ink border border-line transition"
            title="Editar taxas manualmente"
            aria-label="Editar taxas manualmente"
          >
            <SlidersHorizontal className="w-4 h-4" />
          </button>
        </div>
      </div>

      {showEditor && (
        <form
          onSubmit={handleSave}
          className="flex flex-wrap items-end gap-3 pt-2 border-t border-line-subtle"
        >
          <div className="flex-1 min-w-[120px]">
            <label className="block text-[11px] font-bold text-ink-muted mb-1">
              CDI (% ao ano)
            </label>
            <input
              type="text"
              inputMode="decimal"
              value={manualCdi}
              onChange={(e) => setManualCdi(e.target.value)}
              className="w-full rounded-xl bg-subtle border border-line px-3 py-2 text-base font-bold text-ink focus:outline-none focus:border-accent"
            />
          </div>
          <div className="flex-1 min-w-[120px]">
            <label className="block text-[11px] font-bold text-ink-muted mb-1">
              Selic (% ao ano)
            </label>
            <input
              type="text"
              inputMode="decimal"
              value={manualSelic}
              onChange={(e) => setManualSelic(e.target.value)}
              className="w-full rounded-xl bg-subtle border border-line px-3 py-2 text-base font-bold text-ink focus:outline-none focus:border-accent"
            />
          </div>
          <button
            type="submit"
            className="px-4 py-2.5 rounded-xl bg-accent text-accent-fg text-xs font-bold hover:bg-accent-hover transition"
          >
            Salvar taxas
          </button>
        </form>
      )}
    </div>
  );
}
