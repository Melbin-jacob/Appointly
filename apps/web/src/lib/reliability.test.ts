import { en } from '@appointly/shared/copy';
import { describe, expect, it } from 'vitest';

import { reliabilityText } from './reliability';

describe('reliabilityText', () => {
  it('reads like the PRD badge', () => {
    expect(reliabilityText({ noShows: 2, lateCancels: 1, badge: 'red' }, en)).toBe(
      '⚠ 2 no-shows · 1 late cancel',
    );
    expect(reliabilityText({ noShows: 1, lateCancels: 0, badge: 'warn' }, en)).toBe('⚠ 1 no-show');
    expect(reliabilityText({ noShows: 0, lateCancels: 3, badge: 'warn' }, en)).toBe('⚠ 3 late cancels');
  });
  it('says nothing for a clean record', () => {
    expect(reliabilityText({ noShows: 0, lateCancels: 0, badge: 'none' }, en)).toBeNull();
  });
});
