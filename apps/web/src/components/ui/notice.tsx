import type { ReactNode } from 'react';

export function Notice({ tone, children }: { tone: 'error' | 'info' | 'success'; children: ReactNode }) {
  const cls =
    tone === 'error'
      ? 'bg-rose-bg text-rose'
      : tone === 'success'
        ? 'bg-teal-bg text-teal'
        : 'bg-gold-lt text-ink-2';
  return (
    <div role={tone === 'error' ? 'alert' : 'status'} className={`rounded-control px-3 py-2 ${cls}`}>
      {children}
    </div>
  );
}
