import { describe, expect, it } from 'vitest';

import { fromDbError } from './errors';

const pg = (code: string, message = 'x') => ({ code, message });

describe('fromDbError', () => {
  it.each([
    ['23P01', 'SLOT_TAKEN'],
    ['23505', 'CONFLICT'],
    ['40P01', 'CONFLICT'],
    ['40001', 'CONFLICT'],
    ['23514', 'VALIDATION'],
    ['42501', 'FORBIDDEN'],
    ['XX000', 'INTERNAL'],
  ])('maps %s to %s', (code, expected) => {
    expect(fromDbError(pg(code)).code).toBe(expected);
  });

  it('passes through ErrorCodes raised by our functions, and hides anything else', () => {
    expect(fromDbError(pg('P0001', 'CLIENT_BLOCKED')).code).toBe('CLIENT_BLOCKED');
    expect(fromDbError(pg('P0001', 'some sql detail')).code).toBe('INTERNAL');
    expect(fromDbError(new Error('boom')).code).toBe('INTERNAL');
  });
});
