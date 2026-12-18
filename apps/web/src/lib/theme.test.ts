import { describe, expect, it } from 'vitest';

import { applyThemePref, readThemePref } from './theme';

function fakeEnv(initial: Record<string, string> = {}) {
  const attrs = new Map<string, string>();
  const store = new Map(Object.entries(initial));
  return {
    attrs,
    store,
    env: {
      root: {
        setAttribute: (k: string, v: string) => void attrs.set(k, v),
        removeAttribute: (k: string) => void attrs.delete(k),
      },
      storage: {
        getItem: (k: string) => store.get(k) ?? null,
        setItem: (k: string, v: string) => void store.set(k, v),
        removeItem: (k: string) => void store.delete(k),
      },
    },
  };
}

describe('theme preference', () => {
  it('defaults to system and ignores unknown stored values', () => {
    expect(readThemePref(fakeEnv().env)).toBe('system');
    expect(readThemePref(fakeEnv({ theme: 'purple' }).env)).toBe('system');
    expect(readThemePref(fakeEnv({ theme: 'dark' }).env)).toBe('dark');
  });

  it('explicit choices set data-theme and persist; system clears both', () => {
    const f = fakeEnv();
    applyThemePref('dark', f.env);
    expect(f.attrs.get('data-theme')).toBe('dark');
    expect(f.store.get('theme')).toBe('dark');
    applyThemePref('system', f.env);
    expect(f.attrs.has('data-theme')).toBe(false);
    expect(f.store.has('theme')).toBe(false);
  });

  it('still applies when storage throws', () => {
    const f = fakeEnv();
    const throwing = {
      ...f.env,
      storage: {
        getItem: () => {
          throw new Error('blocked');
        },
        setItem: () => {
          throw new Error('blocked');
        },
        removeItem: () => undefined,
      },
    };
    expect(readThemePref(throwing)).toBe('system');
    applyThemePref('light', throwing);
    expect(f.attrs.get('data-theme')).toBe('light');
  });
});
