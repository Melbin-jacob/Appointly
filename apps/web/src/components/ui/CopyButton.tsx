'use client';

import { en } from '@appointly/shared/copy';
import { useState } from 'react';

/** Copies `text`; announces "Copied" politely for screen readers. */
export function CopyButton({ text, label = en.setup.team.copyLink }: { text: string; label?: string }) {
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
      <span aria-live="polite">{copied ? en.setup.team.copied : label}</span>
    </button>
  );
}
