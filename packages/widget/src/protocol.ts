/**
 * The contract between the embeddable widget (on a shop's website) and the booking page it frames
 * (`/book/[slug]?embed=1`). Dependency-free: it ships in the widget bundle and in the web app.
 */
export const WIDGET_MESSAGE_SOURCE = 'booking-widget';
export const EMBED_PARAM = 'embed';

/** Same rule as `usernameSchema` (packages/shared), without pulling Zod into the widget bundle. */
const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
export function isSlug(v: string | null | undefined): v is string {
  return typeof v === 'string' && v.length >= 3 && v.length <= 40 && SLUG.test(v);
}

/** The framed booking page for `slug` on the app at `origin`. */
export function embedUrl(origin: string, slug: string): string {
  return `${origin}/book/${encodeURIComponent(slug)}?${EMBED_PARAM}=1`;
}

export interface HeightMessage {
  source: typeof WIDGET_MESSAGE_SOURCE;
  type: 'height';
  height: number;
}

export const MIN_HEIGHT = 320;
export const MAX_HEIGHT = 6000;

export function heightMessage(height: number): HeightMessage {
  return { source: WIDGET_MESSAGE_SOURCE, type: 'height', height: Math.ceil(height) };
}

/** A content height from a `message` event's data, clamped; null for anything else. */
export function readHeight(data: unknown): number | null {
  if (typeof data !== 'object' || data === null) return null;
  const m = data as Partial<Record<keyof HeightMessage, unknown>>;
  if (m.source !== WIDGET_MESSAGE_SOURCE || m.type !== 'height') return null;
  if (typeof m.height !== 'number' || !Number.isFinite(m.height)) return null;
  return Math.min(MAX_HEIGHT, Math.max(MIN_HEIGHT, Math.ceil(m.height)));
}

export interface CloseMessage {
  source: typeof WIDGET_MESSAGE_SOURCE;
  type: 'close';
}

/** Escape pressed inside the framed page (key events do not reach the shop's page from an iframe). */
export function closeMessage(): CloseMessage {
  return { source: WIDGET_MESSAGE_SOURCE, type: 'close' };
}

export function isCloseMessage(data: unknown): boolean {
  if (typeof data !== 'object' || data === null) return false;
  const m = data as Partial<Record<keyof CloseMessage, unknown>>;
  return m.source === WIDGET_MESSAGE_SOURCE && m.type === 'close';
}
