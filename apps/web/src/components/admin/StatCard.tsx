'use client';

import { useCountUp } from '@/lib/use-count-up';

/** One dashboard figure. `value` animates; `format` turns the (possibly fractional) frame value into text. */
export function StatCard({
  label,
  value,
  format,
  hint,
  tone = 'ink',
}: {
  label: string;
  value: number;
  format: (v: number) => string;
  hint: string;
  tone?: 'ink' | 'gold' | 'rose';
}) {
  const shown = useCountUp(value);
  const color = tone === 'gold' ? 'text-gold-text' : tone === 'rose' ? 'text-rose' : 'text-ink';
  return (
    <div className="rounded-card border-border bg-card shadow-card flex min-w-0 flex-col gap-1 border p-4">
      <dt className="text-ink-3 text-xs font-semibold tracking-wide [overflow-wrap:anywhere] uppercase">
        {label}
      </dt>
      <dd className={`font-heading text-2xl font-bold sm:text-3xl ${color}`}>
        {/* Screen readers get the final value, not every animation frame. */}
        <span aria-hidden="true">{format(shown)}</span>
        <span className="sr-only">{format(value)}</span>
      </dd>
      <dd className="text-ink-3 text-sm">{hint}</dd>
    </div>
  );
}
