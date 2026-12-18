import { en } from '@appointly/shared/copy';
import type { Route } from 'next';
import Link from 'next/link';

/** Back / continue links for steps whose changes save as you go. */
export function StepFooter({
  prev,
  next,
  nextLabel = en.setup.continue,
}: {
  prev: Route | null;
  next: Route;
  nextLabel?: string;
}) {
  return (
    <div className="mt-8 flex flex-wrap items-center justify-between gap-3">
      {prev ? (
        <Link href={prev} className="text-ink-2 underline">
          {en.setup.back}
        </Link>
      ) : (
        <span />
      )}
      <Link
        href={next}
        className="bg-gold text-on-gold rounded-control inline-flex min-h-11 items-center px-4 font-semibold hover:brightness-95"
      >
        {nextLabel}
      </Link>
    </div>
  );
}
