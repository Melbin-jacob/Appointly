import { isSlug } from './protocol';

export type WidgetMode = 'button' | 'inline';

export interface WidgetConfig {
  slug: string;
  mode: WidgetMode;
  /** The app origin the script was loaded from (e.g. https://book.example.com). */
  origin: string;
  /** Button text; defaults to the copy. */
  label: string | null;
  /** Inline mode: CSS selector of the element to render into (else right after the script tag). */
  target: string | null;
  /** Button colour, `#rrggbb` only. */
  color: string | null;
}

const HEX = /^#[0-9a-fA-F]{6}$/;

/** Read the `<script data-*>` attributes. Null (and nothing rendered) when the slug or script URL is unusable. */
export function readConfig(script: { src: string; dataset: DOMStringMap }): WidgetConfig | null {
  const d = script.dataset;
  const slug = d.slug?.trim().toLowerCase();
  if (!isSlug(slug)) return null;
  let origin: string;
  try {
    const url = new URL(script.src);
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
    origin = url.origin;
  } catch {
    return null;
  }
  const label = d.label?.trim().slice(0, 40) ?? '';
  const target = d.target?.trim() ?? '';
  const color = d.color?.trim() ?? '';
  return {
    slug,
    mode: d.mode === 'inline' ? 'inline' : 'button',
    origin,
    label: label === '' ? null : label,
    target: target === '' ? null : target,
    color: HEX.test(color) ? color : null,
  };
}
