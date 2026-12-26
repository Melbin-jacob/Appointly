import type { Reliability } from '@appointly/shared';
import { reliabilityText } from '@appointly/shared/copy';

import { useCopy } from '@/lib/i18n/client';

/** Red at ≥ 2 no-shows, amber for any other no-show or late cancel (PRD §2.3); nothing for a clean record. */
export function ReliabilityBadge({ reliability }: { reliability: Reliability }) {
  const t = useCopy();
  const text = reliabilityText(reliability, t);
  if (!text) return null;
  return (
    <span
      className={`rounded-control px-1.5 text-xs font-semibold ${
        reliability.badge === 'red' ? 'bg-rose-bg text-rose' : 'bg-amber-bg text-ink'
      }`}
    >
      {text}
    </span>
  );
}
