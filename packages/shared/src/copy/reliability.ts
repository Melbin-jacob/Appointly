import type { Reliability } from '../schemas';
import type { Messages } from './messages';
import { plural } from './plural';

/** PRD §2.3 badge text: "⚠ 2 no-shows · 1 late cancel"; null when there is nothing to flag. */
export function reliabilityText(
  r: Pick<Reliability, 'noShows' | 'lateCancels' | 'badge'>,
  t: Messages,
): string | null {
  if (r.badge === 'none') return null;
  const parts: string[] = [];
  if (r.noShows > 0) parts.push(plural(t.locale, t.clients.noShows, r.noShows));
  if (r.lateCancels > 0) parts.push(plural(t.locale, t.clients.lateCancels, r.lateCancels));
  return parts.length ? `⚠ ${parts.join(' · ')}` : null;
}
