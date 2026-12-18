import { describe, expect, it } from 'vitest';

import { isCronAuthorized } from './cron';

const SECRET = 'cron-secret-0123456789abcdef0123456789';

describe('isCronAuthorized', () => {
  it('accepts only the exact bearer secret', () => {
    expect(isCronAuthorized(`Bearer ${SECRET}`, SECRET)).toBe(true);
    expect(isCronAuthorized(`Bearer ${SECRET}x`, SECRET)).toBe(false);
    expect(isCronAuthorized(SECRET, SECRET)).toBe(false);
    expect(isCronAuthorized('Bearer ', SECRET)).toBe(false);
    expect(isCronAuthorized(null, SECRET)).toBe(false);
    expect(isCronAuthorized(`bearer ${SECRET}`, SECRET)).toBe(false);
  });
});
