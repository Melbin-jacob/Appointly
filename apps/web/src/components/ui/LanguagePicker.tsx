'use client';

import { AVAILABLE_LOCALES, isLocale, LOCALE_NAMES } from '@appointly/shared';
import { useId, useState } from 'react';

import { chooseLocale } from '@/lib/i18n/choose';
import { useCopy } from '@/lib/i18n/client';

/**
 * Language menu (D-19): lists the languages with a shipped translation, each in its own name. Choosing one saves it
 * (cookie, and the account when signed in) and reloads. Hidden while only one language exists.
 */
export function LanguagePicker({
  tone = 'default',
  hideLabel = false,
}: {
  tone?: 'default' | 'dark';
  /** Keep the label for screen readers only (tight headers). */
  hideLabel?: boolean;
}) {
  const t = useCopy();
  const id = useId();
  const [busy, setBusy] = useState(false);
  if (AVAILABLE_LOCALES.length < 2) return null;
  const dark = tone === 'dark';
  return (
    <div className="flex min-w-0 items-center gap-2">
      <label
        htmlFor={id}
        className={
          hideLabel
            ? 'sr-only'
            : dark
              ? 'text-xs tracking-wide text-white/60 uppercase'
              : 'text-ink-2 text-sm font-medium'
        }
      >
        {t.shell.language}
      </label>
      <select
        id={id}
        value={t.locale}
        disabled={busy}
        onChange={(e) => {
          const next = e.target.value;
          if (!isLocale(next) || next === t.locale) return;
          setBusy(true);
          void chooseLocale(next);
        }}
        className={`rounded-control min-h-11 border px-2 text-base ${
          dark ? 'border-white/20 bg-white/5 text-white' : 'border-border bg-card text-ink'
        } focus-visible:ring-gold-ring focus-visible:ring-2 focus-visible:outline-none`}
      >
        {AVAILABLE_LOCALES.map((l) => (
          <option key={l} value={l} lang={l} className="text-ink bg-card">
            {LOCALE_NAMES[l]}
          </option>
        ))}
      </select>
    </div>
  );
}
