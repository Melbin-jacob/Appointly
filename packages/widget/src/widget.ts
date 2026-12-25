import { widgetCopy } from '@appointly/shared/copy/widget';
import { light } from '@appointly/ui-tokens';

import { readConfig, type WidgetConfig } from './config';
import { embedUrl, isCloseMessage, MIN_HEIGHT, readHeight } from './protocol';

/**
 * Embeddable booking widget (loader + iframe). A shop adds
 * `<script src="<app>/widget.js" data-slug="<slug>" async></script>` to its site and gets a floating
 * "Book now" button that opens the real booking page in a dialog (`data-mode="inline"`: the page in place,
 * resized to fit). Everything renders inside a Shadow DOM, so the shop's CSS and ours never mix; no markup is
 * built from strings (textContent / DOM APIs only).
 */

const MOUNTED = 'data-booking-widget-mounted';

function frameFor(cfg: WidgetConfig, doc: Document): HTMLIFrameElement {
  const frame = doc.createElement('iframe');
  frame.src = embedUrl(cfg.origin, cfg.slug);
  frame.title = widgetCopy.frameTitle;
  frame.referrerPolicy = 'strict-origin-when-cross-origin';
  return frame;
}

/**
 * Messages from the framed page: its content height, and "close" (Escape inside the frame). Only messages from
 * our app origin and this very frame count.
 */
function listen(
  cfg: WidgetConfig,
  frame: HTMLIFrameElement,
  win: Window,
  on: { height?: (h: number) => void; close?: () => void },
): void {
  win.addEventListener('message', (e: MessageEvent) => {
    if (e.origin !== cfg.origin || e.source !== frame.contentWindow) return;
    const h = readHeight(e.data);
    if (h !== null) on.height?.(h);
    else if (isCloseMessage(e.data)) on.close?.();
  });
}

function styleEl(doc: Document, css: string): HTMLStyleElement {
  const s = doc.createElement('style');
  s.textContent = css;
  return s;
}

export function mountInline(cfg: WidgetConfig, anchor: Element, doc: Document = document): HTMLElement {
  const host = doc.createElement('div');
  host.setAttribute('data-booking-widget', 'inline');
  const root = host.attachShadow({ mode: 'open' });
  const frame = frameFor(cfg, doc);
  root.append(
    styleEl(
      doc,
      `:host{display:block}iframe{display:block;width:100%;height:${String(MIN_HEIGHT)}px;border:0;background:transparent}`,
    ),
    frame,
  );
  const target = cfg.target ? doc.querySelector(cfg.target) : null;
  if (target) target.appendChild(host);
  else anchor.after(host);
  listen(cfg, frame, doc.defaultView ?? window, {
    height: (h) => {
      frame.style.height = `${String(h)}px`;
    },
  });
  return host;
}

export function mountButton(cfg: WidgetConfig, doc: Document = document): HTMLElement {
  const host = doc.createElement('div');
  host.setAttribute('data-booking-widget', 'button');
  const root = host.attachShadow({ mode: 'open' });
  const bg = cfg.color ?? light.gold;
  const fg = cfg.color ? '#ffffff' : light['on-gold'];
  root.append(
    styleEl(
      doc,
      [
        `.open{position:fixed;inset-inline-end:16px;inset-block-end:16px;z-index:2147483000;min-height:44px;padding:12px 20px;border:0;border-radius:999px;background:${bg};color:${fg};font:600 16px/1.2 system-ui,sans-serif;box-shadow:0 6px 20px rgba(0,0,0,.25);cursor:pointer}`,
        '.open:focus-visible,.close:focus-visible{outline:3px solid #2563eb;outline-offset:2px}',
        'dialog{width:min(560px,calc(100vw - 16px));height:min(860px,calc(100dvh - 16px));max-width:none;max-height:none;padding:0;border:0;border-radius:16px;overflow:hidden;background:#fff}',
        'dialog::backdrop{background:rgba(0,0,0,.5)}',
        '.close{position:absolute;inset-block-start:8px;inset-inline-end:8px;z-index:1;width:44px;height:44px;border:0;border-radius:999px;background:rgba(0,0,0,.6);color:#fff;font:600 20px/1 system-ui,sans-serif;cursor:pointer}',
        'iframe{display:block;width:100%;height:100%;border:0}',
      ].join(''),
    ),
  );

  const open = doc.createElement('button');
  open.type = 'button';
  open.className = 'open';
  open.textContent = cfg.label ?? widgetCopy.open;
  open.setAttribute('aria-haspopup', 'dialog');

  const dialog = doc.createElement('dialog');
  dialog.setAttribute('aria-label', widgetCopy.frameTitle);
  const close = doc.createElement('button');
  close.type = 'button';
  close.className = 'close';
  close.textContent = '✕';
  close.setAttribute('aria-label', widgetCopy.close);
  dialog.append(close);
  root.append(open, dialog);

  let frame: HTMLIFrameElement | null = null;
  open.addEventListener('click', () => {
    // The booking page loads on first open only, so the shop's page stays fast.
    if (!frame) {
      frame = frameFor(cfg, doc);
      dialog.append(frame);
      listen(cfg, frame, doc.defaultView ?? window, {
        close: () => {
          dialog.close();
        },
      });
    }
    dialog.showModal();
  });
  close.addEventListener('click', () => {
    dialog.close();
  });
  // A click on the backdrop (outside the dialog box) closes it too.
  dialog.addEventListener('click', (e) => {
    if (e.target === dialog) dialog.close();
  });
  dialog.addEventListener('close', () => {
    open.focus();
  });

  doc.body.append(host);
  return host;
}

/** Mount for the `<script>` element that loaded this file (once per script tag). */
export function init(script: Element | null = document.currentScript): HTMLElement | null {
  if (!(script instanceof HTMLScriptElement) || script.hasAttribute(MOUNTED)) return null;
  script.setAttribute(MOUNTED, '');
  const cfg = readConfig(script);
  if (!cfg) {
    console.warn('[booking widget] Add data-slug="<your booking link name>" to the script tag.');
    return null;
  }
  const doc = script.ownerDocument;
  if (cfg.mode === 'inline') return mountInline(cfg, script, doc);
  const mount = () => mountButton(cfg, doc);
  if (doc.readyState !== 'loading') return mount();
  doc.addEventListener('DOMContentLoaded', mount, { once: true });
  return null;
}

if (typeof document !== 'undefined') init();
