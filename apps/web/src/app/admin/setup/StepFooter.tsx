import type { Route } from 'next';
import Link from 'next/link';

import { useCopy } from '@/lib/i18n/client';

/** Back / continue links for steps whose changes save as you go. */
export function StepFooter({
  prev,
  next,
  nextLabel,
}: {
  prev: Route | null;
  next: Route;
  nextLabel?: string;
}) {
  const t = useCopy();
  const nextLabelText = nextLabel ?? t.setup.continue;
  return (
    <div className="mt-8 flex flex-wrap items-center justify-between gap-3">
      {prev ? (
        <Link href={prev} className="text-ink-2 underline">
          {t.setup.back}
        </Link>
      ) : (
        <span />
      )}
      <Link
        href={next}
        className="bg-gold text-on-gold rounded-control inline-flex min-h-11 items-center px-4 font-semibold hover:brightness-95"
      >
        {nextLabelText}
      </Link>
    </div>
  );
}
