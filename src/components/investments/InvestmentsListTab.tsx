import { Landmark, Pencil, PiggyBank, Sparkles, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts';
import { Investment } from '../../types';
import { formatCurrency, formatDateBR } from '../../utils/format';
import { formatYieldBadge, InvestmentYieldSummary } from '../../utils/investmentMath';
import { ChartReveal } from '../motion/ChartReveal';
import { useAppMotion } from '../motion/useAppMotion';

export interface EnrichedInvestmentRow {
  inv: Investment;
  calc: InvestmentYieldSummary;
}

interface InvSlice {
  name: string;
  value: number;
  pct: number;
  color: string;
}

interface InvestmentsListTabProps {
  enrichedInvestments: EnrichedInvestmentRow[];
  netTotal: number;
  palette: string[];
  privacyMode: boolean;
  onOpenNewModal: () => void;
  onEdit: (inv: Investment) => void;
  onDelete: (id: string) => void;
}

export function InvestmentsListTab({
  enrichedInvestments,
  netTotal,
  palette,
  privacyMode,
  onOpenNewModal,
  onEdit,
  onDelete,
}: InvestmentsListTabProps) {
  const { reducedMotion } = useAppMotion();
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [activeSliceIndex, setActiveSliceIndex] = useState<number | null>(null);

  const map = new Map<string, number>();
  for (const { inv, calc } of enrichedInvestments) {
    const label = inv.institutionOrGoal.trim() || inv.type;
    map.set(label, (map.get(label) ?? 0) + calc.netTotal);
  }

  const distributionData: InvSlice[] = Array.from(map.entries())
    .sort((a, b) => b[1] - a[1])
    .map(([name, val], idx) => ({
      name,
      value: Number(val.toFixed(2)),
      pct: netTotal > 0 ? Math.round((val / netTotal) * 100) : 0,
      color: palette[idx % palette.length],
    }));

  return (
    <section className="grid grid-cols-1 lg:grid-cols-5 gap-4">
      {/* Gráfico de Rosca: Onde está guardado */}
      <div className="lg:col-span-2 bg-card rounded-3xl p-5 sm:p-6 border border-line shadow-sm flex flex-col">
        <div className="mb-2">
          <h2 className="text-base sm:text-lg font-extrabold text-ink">
            Onde está guardado
          </h2>
          <p className="text-xs text-ink-muted">Divisão atualizada com rendimentos</p>
        </div>

        {distributionData.length === 0 ? (
          <div className="flex-1 min-h-[220px] flex flex-col items-center justify-center text-center px-4 py-6">
            <div className="w-12 h-12 rounded-2xl bg-subtle text-ink-muted flex items-center justify-center mb-3">
              <PiggyBank className="w-6 h-6" />
            </div>
            <p className="text-sm font-bold text-ink">Seu cofrinho ainda está vazio</p>
            <p className="text-xs text-ink-muted mt-1 mb-4 max-w-xs">
              O aplicativo calcula o rendimento do CDI automaticamente conforme o tempo passa.
            </p>
            <button
              type="button"
              onClick={onOpenNewModal}
              className="text-xs font-bold bg-accent text-accent-fg hover:bg-accent-hover px-4 py-2.5 rounded-xl transition"
            >
              Registrar primeiro aporte
            </button>
          </div>
        ) : (
          <>
            <ChartReveal minHeight={210}>
              <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                  Total líq.
                </span>
                <span className="text-base sm:text-lg font-extrabold text-ink tabular-nums">
                  {formatCurrency(netTotal, privacyMode)}
                </span>
              </div>

              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={distributionData}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    startAngle={90}
                    endAngle={-270}
                    innerRadius={58}
                    outerRadius={84}
                    paddingAngle={5}
                    cornerRadius={8}
                    stroke="none"
                    isAnimationActive={!reducedMotion}
                    animationBegin={60}
                    animationDuration={750}
                    animationEasing="ease-out"
                    onMouseEnter={(_, idx) => setActiveSliceIndex(idx)}
                    onMouseLeave={() => setActiveSliceIndex(null)}
                  >
                    {distributionData.map((entry, idx) => (
                      <Cell
                        key={entry.name}
                        fill={entry.color}
                        fillOpacity={
                          activeSliceIndex === null || activeSliceIndex === idx ? 1 : 0.55
                        }
                      />
                    ))}
                  </Pie>
                  <Tooltip
                    content={({ active, payload }) => {
                      if (!active || !payload?.length) return null;
                      const item = payload[0].payload as InvSlice;
                      return (
                        <div className="glass-tooltip rounded-2xl px-3.5 py-2.5 text-xs">
                          <div className="flex items-center gap-2 font-bold text-ink mb-0.5">
                            <span
                              className="w-2.5 h-2.5 rounded-full"
                              style={{ backgroundColor: item.color }}
                            />
                            <span>{item.name}</span>
                          </div>
                          <p className="font-extrabold text-sm text-ink tabular-nums">
                            {formatCurrency(item.value, privacyMode)}
                          </p>
                          <p className="text-ink-muted tabular-nums">
                            {item.pct}% do valor líquido guardado
                          </p>
                        </div>
                      );
                    }}
                  />
                </PieChart>
              </ResponsiveContainer>
            </ChartReveal>

            <div className="space-y-2 pt-3 border-t border-line-subtle">
              {distributionData.map((slice) => (
                <div
                  key={slice.name}
                  className="flex items-center justify-between gap-2 text-xs py-1"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className="w-3 h-3 rounded-full shrink-0"
                      style={{ backgroundColor: slice.color }}
                    />
                    <span className="font-semibold text-ink truncate">{slice.name}</span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <strong className="text-ink font-bold">
                      {formatCurrency(slice.value, privacyMode)}
                    </strong>
                    <span className="text-[11px] font-bold bg-subtle text-ink-secondary px-2 py-0.5 rounded-lg">
                      {slice.pct}%
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </>
        )}
      </div>

      {/* Lista de aportes individuais */}
      <div className="lg:col-span-3 bg-card rounded-3xl p-5 sm:p-6 border border-line shadow-sm flex flex-col">
        <div className="flex items-center justify-between gap-2 mb-4">
          <div>
            <h2 className="text-base sm:text-lg font-extrabold text-ink">Meus aportes</h2>
            <p className="text-xs text-ink-muted">
              Valor aplicado e rendimento líquido individual até hoje
            </p>
          </div>
          <span className="text-xs font-bold bg-subtle text-ink-secondary px-3 py-1 rounded-full">
            {enrichedInvestments.length}{' '}
            {enrichedInvestments.length === 1 ? 'aporte' : 'aportes'}
          </span>
        </div>

        {enrichedInvestments.length === 0 ? (
          <div className="flex-1 flex flex-col items-center justify-center text-center py-10">
            <Sparkles className="w-8 h-8 text-ink-muted mb-2" />
            <p className="text-sm font-semibold text-ink-secondary">
              Nenhum aporte registrado ainda.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-line-subtle">
            {enrichedInvestments.map(({ inv, calc }) => {
              const isConfirming = confirmDeleteId === inv.id;
              return (
                <div
                  key={inv.id}
                  className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-elevated/40 rounded-xl px-2 -mx-2 transition"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-2xl bg-emerald-500/15 text-emerald-500 flex items-center justify-center shrink-0">
                      <Landmark className="w-5 h-5" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-ink truncate">
                        {inv.institutionOrGoal}
                      </p>
                      <div className="flex flex-wrap items-center gap-1.5 mt-1">
                        <span className="text-[11px] font-bold bg-accent-soft text-accent-soft-ink px-2 py-0.5 rounded-lg">
                          {formatYieldBadge(inv)}
                        </span>
                        <span className="text-xs text-ink-muted">
                          {formatDateBR(inv.date)} • Aplicou{' '}
                          {formatCurrency(inv.amount, privacyMode)}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center justify-end gap-1.5 shrink-0">
                    {isConfirming ? (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            onDelete(inv.id);
                            setConfirmDeleteId(null);
                          }}
                          className="px-2.5 py-1.5 rounded-xl bg-rose-600 text-white text-xs font-bold"
                        >
                          Apagar
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="px-2.5 py-1.5 rounded-xl bg-subtle text-ink-secondary text-xs font-semibold"
                        >
                          Não
                        </button>
                      </>
                    ) : (
                      <>
                        <div className="text-right mr-1 tabular-nums">
                          <p className="text-sm sm:text-base font-extrabold text-ink">
                            {formatCurrency(calc.netTotal, privacyMode)}
                          </p>
                          {calc.netYield > 0 ? (
                            <p className="text-[11px] font-bold text-emerald-500">
                              +{formatCurrency(calc.netYield, privacyMode)} líq.
                            </p>
                          ) : (
                            <p className="text-[11px] text-ink-muted">Recém aplicado</p>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => onEdit(inv)}
                          className="p-2 rounded-xl text-ink-muted hover:text-accent-soft-ink hover:bg-accent-soft transition"
                          aria-label="Editar aporte"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(inv.id)}
                          className="p-2 rounded-xl text-ink-muted hover:text-rose-500 hover:bg-rose-500/10 transition"
                          aria-label="Excluir aporte"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
