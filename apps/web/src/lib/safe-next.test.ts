import { describe, expect, it } from 'vitest';

import { safeNext } from './safe-next';

describe('safeNext', () => {
  it.each([
    [null, '/admin'],
    ['/onboarding', '/onboarding'],
    ['/admin?tab=1', '/admin?tab=1'],
    ['//evil.com', '/admin'],
    ['/\\evil.com', '/admin'],
    ['https://evil.com', '/admin'],
    ['javascript:alert(1)', '/admin'],
    ['/ok\r\nSet-Cookie: x', '/admin'],
  ])('%s → %s', (input, out) => {
    expect(safeNext(input)).toBe(out);
  });
});
