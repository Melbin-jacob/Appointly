'use client';

import { useState } from 'react';

import { useCopy } from '@/lib/i18n/client';

/** Copies `text`; announces "Copied" politely for screen readers. */
export function CopyButton({ text, label }: { text: string; label?: string }) {
  const t = useCopy();
  const labelText = label ?? t.setup.team.copyLink;
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      onClick={() => {
        void navigator.clipboard.writeText(text).then(() => {
          setCopied(true);
          window.setTimeout(() => {
            setCopied(false);
          }, 2000);
        });
      }}
      className="rounded-control border-border bg-card hover:bg-paper min-h-11 shrink-0 border px-4 font-semibold"
    >
      <span aria-live="polite">{copied ? t.setup.team.copied : labelText}</span>
    </button>
  );
}
