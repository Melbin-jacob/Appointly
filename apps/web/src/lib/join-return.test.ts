import { describe, expect, it } from 'vitest';

import { isJoinPath } from './join-return';

describe('isJoinPath', () => {
  it('accepts an exact invite path', () => {
    expect(isJoinPath(`/join/${'Ab_-9'.repeat(8)}xyz`)).toBe(true);
  });
  it.each([
    null,
    '',
    '/join/',
    '/join/short',
    '/admin',
    '//evil.com/join/aaaaaaaaaaaaaaaaaaaa',
    '/join/aaaaaaaaaaaaaaaaaaaa?x=1',
    '/join/aaaaaaaaaaaaaaaaaaaa/../../admin',
    'https://evil.com/join/aaaaaaaaaaaaaaaaaaaa',
  ])('rejects %s', (v) => {
    expect(isJoinPath(v)).toBe(false);
  });
});
