// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';

import { init } from './widget';

function addScript(attrs: Record<string, string>): HTMLScriptElement {
  const s = document.createElement('script');
  s.src = 'https://book.example.com/widget.js';
  for (const [k, v] of Object.entries(attrs)) s.setAttribute(k, v);
  document.body.append(s);
  return s;
}

describe('widget mount', () => {
  it('button mode: a "Book now" button in a shadow root; the frame loads on first open', () => {
    const host = init(addScript({ 'data-slug': 'mikes-luxury' }));
    const root = host?.shadowRoot;
    const open = root?.querySelector('button.open');
    expect(open?.textContent).toBe('Book now');
    expect(root?.querySelector('iframe')).toBeNull();
    const dialog = root?.querySelector('dialog');
    // jsdom has no showModal; the real browser is covered by e2e.
    if (dialog && !('showModal' in dialog && typeof dialog.showModal === 'function')) {
      Object.assign(dialog, {
        showModal: () => {
          dialog.setAttribute('open', '');
        },
      });
    }
    (open as HTMLButtonElement).click();
    expect(root?.querySelector('iframe')?.getAttribute('src')).toBe(
      'https://book.example.com/book/mikes-luxury?embed=1',
    );
  });

  it('inline mode renders right after its script tag, once', () => {
    const s = addScript({ 'data-slug': 'mikes-luxury', 'data-mode': 'inline' });
    const host = init(s);
    expect(s.nextElementSibling).toBe(host);
    expect(host?.shadowRoot?.querySelector('iframe')?.title).toBe('Book an appointment');
    expect(init(s)).toBeNull();
  });

  it('does nothing without a slug', () => {
    expect(init(addScript({}))).toBeNull();
  });
});
