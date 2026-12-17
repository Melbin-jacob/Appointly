import { describe, expect, it } from 'vitest';

import { en } from './copy';
import { ApiError, ERROR_CODES } from './errors';

describe('ApiError', () => {
  it('maps codes to HTTP statuses', () => {
    expect(new ApiError('SLOT_TAKEN').status).toBe(409);
    expect(new ApiError('VALIDATION').status).toBe(400);
    expect(new ApiError('SHOP_CLOSED').status).toBe(422);
  });

  it('round-trips through the wire body', () => {
    const e = new ApiError('INVITE_EXPIRED', 'gone', { details: { id: 1 }, requestId: 'r1' });
    const back = ApiError.fromBody(JSON.parse(JSON.stringify(e.toBody())), 410);
    expect(back.code).toBe('INVITE_EXPIRED');
    expect(back.details).toEqual({ id: 1 });
    expect(back.requestId).toBe('r1');
  });

  it('degrades unknown bodies to INTERNAL', () => {
    expect(ApiError.fromBody('<html>', 502).code).toBe('INTERNAL');
  });

  it('has user copy for every code', () => {
    for (const code of Object.keys(ERROR_CODES)) expect(en.errors).toHaveProperty(code);
  });
});
