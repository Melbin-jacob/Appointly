'use client';

import { formatPrice, monthlyPrice, PRICING } from '@appointly/shared';
import { format } from '@appointly/shared/copy';
import { useId, useState } from 'react';

import { useCopy } from '@/lib/i18n/client';

/** Team-size calculator: pure arithmetic in the browser, nothing is sent anywhere. */
export function PriceCalculator() {
  const t = useCopy();
  const p = t.marketing.pricing;
  const [staff, setStaff] = useState(1);
  const id = useId();
  const set = (n: number) => {
    setStaff(Math.min(PRICING.maxStaff, Math.max(0, Number.isFinite(n) ? Math.floor(n) : 0)));
  };
  const step =
    'rounded-control border-border bg-card focus-visible:ring-gold-ring flex size-11 items-center justify-center border text-xl font-bold focus-visible:ring-2 focus-visible:outline-none disabled:opacity-50';
  return (
    <section
      aria-labelledby={`${id}-title`}
      className="rounded-card border-border bg-card shadow-card border p-6"
    >
      <h2 id={`${id}-title`} className="mb-4 text-2xl">
        {p.calculatorTitle}
      </h2>
      <label htmlFor={id} className="mb-2 block font-semibold">
        {p.calculatorLabel}
      </label>
      <div className="flex items-center gap-2">
        <button
          type="button"
          className={step}
          aria-label={p.fewer}
          aria-controls={id}
          disabled={staff <= 0}
          onClick={() => {
            set(staff - 1);
          }}
        >
          −
        </button>
        <input
          id={id}
          type="number"
          inputMode="numeric"
          min={0}
          max={PRICING.maxStaff}
          value={staff}
          onChange={(e) => {
            set(e.target.valueAsNumber);
          }}
          className="rounded-control border-border bg-paper text-ink min-h-11 w-20 border px-3 text-center text-lg"
        />
        <button
          type="button"
          className={step}
          aria-label={p.more}
          aria-controls={id}
          disabled={staff >= PRICING.maxStaff}
          onClick={() => {
            set(staff + 1);
          }}
        >
          +
        </button>
      </div>
      <p aria-live="polite" className="mt-4">
        <span className="font-heading block text-3xl font-bold">
          {format(p.calculatorResult, { price: formatPrice(monthlyPrice(staff), t.locale) })}
        </span>
        <span className="text-ink-2 text-sm">
          {format(p.calculatorBreakdown, {
            business: formatPrice(PRICING.businessMonthly, t.locale),
            staff: formatPrice(PRICING.staffMonthly, t.locale),
            n: staff,
          })}
        </span>
      </p>
    </section>
  );
}
