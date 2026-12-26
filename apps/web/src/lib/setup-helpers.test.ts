import { minToTimeInput, timeInputToMin } from '@appointly/shared';
import { describe, expect, it } from 'vitest';

import { QR_QUIET_ZONE, qrPath, qrSvgDocument } from './qr';

describe('time input conversion', () => {
  it('round-trips minutes and HH:MM', () => {
    for (const m of [0, 540, 1080, 1439]) expect(timeInputToMin(minToTimeInput(m))).toBe(m);
    expect(minToTimeInput(545)).toBe('09:05');
    expect(timeInputToMin('21:30:00')).toBe(1290);
  });

  it('rejects anything that is not a time', () => {
    for (const v of ['', '9:00', '24:00', '12:60', 'noon']) expect(timeInputToMin(v)).toBeNaN();
  });
});

describe('QR rendering', () => {
  it('draws the finder patterns inside a quiet zone', () => {
    const { size, d } = qrPath('https://app.example.com/book/mikes-luxury');
    // Version ≥ 2 symbol (≥ 25 modules) plus 4 on each side.
    expect(size).toBeGreaterThanOrEqual(25 + 2 * QR_QUIET_ZONE);
    // Top-left module of the top-left finder pattern is dark and sits right after the quiet zone.
    expect(d.startsWith(`M${String(QR_QUIET_ZONE)} ${String(QR_QUIET_ZONE)}h1v1h-1z`)).toBe(true);
  });

  it('never embeds the encoded text in the SVG', () => {
    const svg = qrSvgDocument('https://x.test/book/"><script>alert(1)</script>');
    expect(svg).not.toContain('script');
    expect(svg).toMatch(/^<svg [^>]*viewBox="0 0 \d+ \d+"/);
  });
});
