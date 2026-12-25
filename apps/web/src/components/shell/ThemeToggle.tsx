'use client';

import { useSyncExternalStore } from 'react';

import { useCopy } from '@/lib/i18n/client';
import { applyThemePref, readThemePref, subscribeThemePref, THEME_PREFS, type ThemePref } from '@/lib/theme';

const serverPref = (): ThemePref => 'system';

/** System / Light / Dark segmented control (radio group: arrow keys move between options natively). */
export function ThemeToggle({ name }: { name: string }) {
  const t = useCopy();
  const pref = useSyncExternalStore(subscribeThemePref, () => readThemePref(), serverPref);

  return (
    <fieldset className="min-w-0">
      <legend className="mb-1 text-xs tracking-wide text-white/60 uppercase">{t.shell.theme.label}</legend>
      <div className="rounded-control flex gap-1 bg-white/5 p-1">
        {THEME_PREFS.map((p) => (
          <label
            key={p}
            className="rounded-control flex min-h-9 flex-1 cursor-pointer items-center justify-center px-2 text-sm text-white/75 has-[:checked]:bg-white/15 has-[:checked]:text-white has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-[var(--gold-ring)]"
          >
            <input
              type="radio"
              name={name}
              value={p}
              checked={pref === p}
              onChange={() => {
                applyThemePref(p);
              }}
              className="sr-only"
            />
            {t.shell.theme[p]}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
