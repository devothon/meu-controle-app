import React from 'react';

interface CurrencyInputProps {
  value: number;
  onChange: (newValue: number) => void;
  autoFocus?: boolean;
  large?: boolean;
  id?: string;
}

const numberFormat = new Intl.NumberFormat('pt-BR', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

export function CurrencyInput({
  value,
  onChange,
  autoFocus = false,
  large = false,
  id,
}: CurrencyInputProps) {
  const cents = Math.round((Number.isFinite(value) ? value : 0) * 100);
  const formatted = numberFormat.format(cents / 100);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const digits = e.target.value.replace(/\D/g, '');
    if (!digits) {
      onChange(0);
      return;
    }
    const capped = digits.slice(0, 10);
    const nextCents = parseInt(capped, 10);
    onChange(nextCents / 100);
  };

  if (large) {
    return (
      <div className="relative flex items-baseline justify-center rounded-2xl bg-subtle border-2 border-line focus-within:border-accent focus-within:bg-card px-4 py-4 transition-all">
        <span className="text-xl sm:text-2xl font-bold text-ink-muted mr-2 select-none">R$</span>
        <input
          id={id}
          type="text"
          inputMode="numeric"
          autoFocus={autoFocus}
          value={formatted}
          onChange={handleChange}
          onFocus={(e) => {
            const len = e.currentTarget.value.length;
            e.currentTarget.setSelectionRange(len, len);
          }}
          className="w-full max-w-[240px] text-center bg-transparent text-3xl sm:text-4xl font-extrabold tracking-tight text-ink focus:outline-none"
          aria-label="Valor em reais"
        />
      </div>
    );
  }

  return (
    <div className="relative flex items-center rounded-xl bg-subtle border border-line focus-within:border-accent focus-within:bg-card px-3.5 py-2.5 transition-all">
      <span className="text-sm font-semibold text-ink-muted mr-2 select-none">R$</span>
      <input
        id={id}
        type="text"
        inputMode="numeric"
        value={formatted}
        onChange={handleChange}
        onFocus={(e) => {
          const len = e.currentTarget.value.length;
          e.currentTarget.setSelectionRange(len, len);
        }}
        className="w-full bg-transparent text-right text-base font-bold text-ink focus:outline-none"
      />
    </div>
  );
}
