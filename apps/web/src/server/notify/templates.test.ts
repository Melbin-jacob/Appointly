import { describe, expect, it } from 'vitest';

import { escapeHtml, formatWhen, renderEmail } from './templates';

describe('email templates', () => {
  it('escapes every value and links only http(s) URLs', () => {
    const r = renderEmail('Hi {name}', 'Hello {name}\n\nGo: {link}', {
      name: '<script>alert(1)</script> & "co"',
      link: 'https://example.com/book/x/manage/1#tok',
    });
    expect(r.subject).toBe('Hi <script>alert(1)</script> & "co"');
    expect(r.text).toContain('<script>');
    expect(r.html).not.toContain('<script>');
    expect(r.html).toContain('&lt;script&gt;alert(1)&lt;/script&gt; &amp; &quot;co&quot;');
    expect(r.html).toContain('<a href="https://example.com/book/x/manage/1#tok"');
  });

  it('does not turn javascript: text into a link', () => {
    const r = renderEmail('s', '{x}', { x: 'javascript:alert(1)' });
    expect(r.html).not.toContain('<a ');
  });

  it('escapeHtml covers quotes', () => {
    expect(escapeHtml(`'"<>&`)).toBe('&#39;&quot;&lt;&gt;&amp;');
  });

  it('formats times in the business zone', () => {
    const s = formatWhen('2027-01-12T14:30:00Z', 'America/Toronto');
    expect(s).toContain('January 12, 2027');
    expect(s).toMatch(/9:30/);
  });

  it('words dates and marks the language per recipient (D-19)', () => {
    const s = formatWhen('2027-01-12T14:30:00Z', 'America/Toronto', 'fr');
    expect(s).toContain('12 janvier 2027');
    expect(s).toMatch(/9 h 30/);
    expect(renderEmail('s', 'b', {}, 'fr').html).toContain('<html lang="fr" dir="ltr">');
    expect(renderEmail('s', 'b', {}, 'ar').html).toContain('<html lang="ar" dir="rtl">');
  });
});
