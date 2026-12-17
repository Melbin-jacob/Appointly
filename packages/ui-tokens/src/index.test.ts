import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import { buildCss, colorNames, contrastRatio, dark, light } from './index';

describe('ui-tokens', () => {
  it('tokens.css is up to date (run `pnpm --filter @appointly/ui-tokens generate`)', () => {
    const file = readFileSync(fileURLToPath(new URL('./tokens.css', import.meta.url)), 'utf8');
    expect(file).toBe(buildCss());
  });

  it('defines every token for both schemes', () => {
    for (const n of colorNames) {
      expect(light[n]).toMatch(/^#[0-9a-f]{6}$/);
      expect(dark[n]).toMatch(/^#[0-9a-f]{6}$/);
    }
  });

  it('body text meets WCAG AA on paper and card in both schemes', () => {
    for (const p of [light, dark]) {
      expect(contrastRatio(p.ink, p.paper)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(p.ink, p.card)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(p['ink-2'], p.card)).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('buttons with on-gold text on gold meet AA for large/bold text', () => {
    expect(contrastRatio(light['on-gold'], light.gold)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(dark['on-gold'], dark.gold)).toBeGreaterThanOrEqual(4.5);
  });
});
