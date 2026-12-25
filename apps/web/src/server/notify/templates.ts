import { BRAND, DEFAULT_LOCALE, dirFor, format, intlLocale, type Locale } from '@appointly/shared';
import { light } from '@appointly/ui-tokens';

/**
 * Email rendering: one plain-text body (from copy) becomes the text part and a branded HTML part. Every
 * value is HTML-escaped before it is placed in markup; URLs become links only when they are http(s).
 */

const ESCAPES: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

export function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ESCAPES[c] ?? c);
}

const URL_RE = /(https?:\/\/[^\s<>"']+)/g;

function paragraph(text: string): string {
  return text
    .split(URL_RE)
    .map((part, i) =>
      i % 2 === 1
        ? `<a href="${escapeHtml(part)}" style="color:${light.ink};font-weight:600">${escapeHtml(part)}</a>`
        : escapeHtml(part).replace(/\n/g, '<br>'),
    )
    .join('');
}

export interface RenderedEmail {
  subject: string;
  text: string;
  html: string;
}

/** Render a copy template pair with values (values are plain text; escaping happens here). */
export function renderEmail(
  subjectTemplate: string,
  bodyTemplate: string,
  values: Record<string, string>,
  locale: Locale = DEFAULT_LOCALE,
): RenderedEmail {
  const subject = format(subjectTemplate, values);
  const text = format(bodyTemplate, values);
  const body = text
    .split(/\n{2,}/)
    .map((p) => `<p style="margin:0 0 16px">${paragraph(p)}</p>`)
    .join('');
  const html = `<!doctype html><html lang="${locale}" dir="${dirFor(locale)}"><body style="margin:0;padding:24px 16px;background:${light.paper};color:${light.ink};font-family:system-ui,-apple-system,'Segoe UI',Roboto,sans-serif;font-size:16px;line-height:1.5"><div style="max-width:560px;margin:0 auto;background:${light.card};border-radius:12px;padding:24px;border-top:4px solid ${light.gold}">${body}</div><p style="max-width:560px;margin:16px auto 0;font-size:12px;color:${light['ink-2']}">${escapeHtml(BRAND.name)}</p></body></html>`;
  return { subject, text, html };
}

/** Business-local, human date + time for messages, e.g. "Tuesday, January 12, 2027 at 9:30 a.m.". */
export function formatWhen(iso: string, timeZone: string, locale: Locale = DEFAULT_LOCALE): string {
  return new Intl.DateTimeFormat(intlLocale(locale), {
    timeZone,
    dateStyle: 'full',
    timeStyle: 'short',
  }).format(new Date(iso));
}
