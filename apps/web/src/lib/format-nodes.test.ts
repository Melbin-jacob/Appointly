import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

import { formatNodes } from './format-nodes';

describe('formatNodes', () => {
  it('puts nodes in place of placeholders and escapes the text around them', () => {
    const link = createElement('a', { href: '/x' }, 'x');
    const html = renderToStaticMarkup(
      createElement('p', null, formatNodes('A <b> {link} and {missing}.', { link })),
    );
    expect(html).toBe('<p>A &lt;b&gt; <a href="/x">x</a> and {missing}.</p>');
  });
});
