import type { Reliability } from '@appointly/shared';
import { en, format } from '@appointly/shared/copy';

/** PRD §2.3 badge text: "⚠ 2 no-shows · 1 late cancel"; null when there is nothing to flag. */
export function reliabilityText(r: Pick<Reliability, 'noShows' | 'lateCancels' | 'badge'>): string | null {
  if (r.badge === 'none') return null;
  const parts: string[] = [];
  if (r.noShows > 0) {
    parts.push(r.noShows === 1 ? en.clients.noShowsOne : format(en.clients.noShows, { n: r.noShows }));
  }
  if (r.lateCancels > 0) {
    parts.push(
      r.lateCancels === 1 ? en.clients.lateCancelsOne : format(en.clients.lateCancels, { n: r.lateCancels }),
    );
  }
  return parts.length ? `⚠ ${parts.join(' · ')}` : null;
}
