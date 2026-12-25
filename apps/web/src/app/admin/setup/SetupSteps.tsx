'use client';

import { type Copy, format } from '@appointly/shared/copy';
import type { Route } from 'next';
import Link from 'next/link';
import { usePathname } from 'next/navigation';

import { useCopy } from '@/lib/i18n/client';

export const SETUP_STEPS: { key: keyof Copy['setup']['steps']; href: Route }[] = [
  { key: 'hours', href: '/admin/setup/hours' },
  { key: 'services', href: '/admin/setup/services' },
  { key: 'team', href: '/admin/setup/team' },
  { key: 'share', href: '/admin/setup/share' },
];

/**
 * Step list: every step is a link (setup is skippable and re-enterable); the current one is marked. Earlier steps
 * are shown as visited, not "done" — skipping is allowed, and the share step says what is still missing.
 */
export function SetupSteps() {
  const t = useCopy();
  const pathname = usePathname();
  const current = SETUP_STEPS.findIndex((s) => pathname.startsWith(s.href));
  return (
    <nav aria-label={t.setup.stepsLabel} className="mb-6">
      {current >= 0 ? (
        <p className="text-ink-3 mb-2 text-sm">
          {format(t.setup.stepOf, { n: current + 1, total: SETUP_STEPS.length })}
        </p>
      ) : null}
      <ol className="flex flex-wrap gap-2">
        {SETUP_STEPS.map((s, i) => {
          const state = i === current ? 'current' : i < current ? 'done' : 'todo';
          return (
            <li key={s.key}>
              <Link
                href={s.href}
                aria-current={state === 'current' ? 'step' : undefined}
                className={`rounded-control flex min-h-11 items-center gap-2 border px-3 ${
                  state === 'current'
                    ? 'border-gold bg-gold-lt text-ink font-semibold'
                    : 'border-border bg-card text-ink-2 hover:bg-paper'
                }`}
              >
                <span
                  aria-hidden="true"
                  className={`flex size-6 items-center justify-center rounded-full text-xs ${
                    state === 'todo' ? 'bg-paper text-ink-3' : 'bg-gold text-on-gold'
                  }`}
                >
                  {i + 1}
                </span>
                {t.setup.steps[s.key]}
              </Link>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

/** Back / next links under a step. */
export function stepNeighbours(key: (typeof SETUP_STEPS)[number]['key']) {
  const i = SETUP_STEPS.findIndex((s) => s.key === key);
  return { prev: SETUP_STEPS[i - 1]?.href ?? null, next: SETUP_STEPS[i + 1]?.href ?? null };
}
