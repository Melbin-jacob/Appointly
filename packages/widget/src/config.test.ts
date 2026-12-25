import { describe, expect, it } from 'vitest';

import { readConfig } from './config';

const script = (dataset: Record<string, string>, src = 'https://book.example.com/widget.js') => ({
  src,
  dataset,
});

describe('readConfig', () => {
  it('reads the script tag, defaulting to the button', () => {
    expect(readConfig(script({ slug: ' Mikes-Luxury ' }))).toEqual({
      slug: 'mikes-luxury',
      mode: 'button',
      origin: 'https://book.example.com',
      label: null,
      target: null,
      color: null,
    });
  });

  it('takes inline mode, a target, a label and a hex colour', () => {
    expect(
      readConfig(
        script({
          slug: 'mikes-luxury',
          mode: 'inline',
          target: '#book',
          label: 'Book a cut',
          color: '#112233',
        }),
      ),
    ).toMatchObject({ mode: 'inline', target: '#book', label: 'Book a cut', color: '#112233' });
  });

  it('drops a colour that is not #rrggbb (no CSS injection) and caps the label', () => {
    const c = readConfig(
      script({ slug: 'mikes-luxury', color: 'red;}*{display:none', label: 'x'.repeat(80) }),
    );
    expect(c?.color).toBeNull();
    expect(c?.label).toHaveLength(40);
  });

  it('renders nothing without a valid slug or an http(s) script URL', () => {
    expect(readConfig(script({}))).toBeNull();
    expect(readConfig(script({ slug: '../admin' }))).toBeNull();
    expect(readConfig(script({ slug: 'mikes-luxury' }, 'javascript:alert(1)'))).toBeNull();
    expect(readConfig(script({ slug: 'mikes-luxury' }, 'not a url'))).toBeNull();
  });
});
