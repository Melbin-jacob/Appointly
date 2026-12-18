import { CHUNK_SIZE, createChunkedStorage, type KeyValueStore, safeKey } from './chunked-secure-store';

function memoryStore(): KeyValueStore & { map: Map<string, string> } {
  const map = new Map<string, string>();
  return {
    map,
    getItemAsync: (k) => Promise.resolve(map.get(k) ?? null),
    setItemAsync: (k, v) => {
      map.set(k, v);
      return Promise.resolve();
    },
    deleteItemAsync: (k) => {
      map.delete(k);
      return Promise.resolve();
    },
  };
}

describe('createChunkedStorage', () => {
  it('round-trips values larger than one chunk', async () => {
    const mem = memoryStore();
    const s = createChunkedStorage(mem);
    const big = 'x'.repeat(CHUNK_SIZE * 2 + 17);
    await s.setItem('sb-auth-token', big);
    expect(await s.getItem('sb-auth-token')).toBe(big);
    expect(mem.map.get('sb-auth-token.n')).toBe('3');
    for (const v of mem.map.values()) expect(v.length).toBeLessThanOrEqual(CHUNK_SIZE);
  });

  it('shrinking a value removes stale chunks', async () => {
    const mem = memoryStore();
    const s = createChunkedStorage(mem);
    await s.setItem('k', 'y'.repeat(CHUNK_SIZE * 3));
    await s.setItem('k', 'short');
    expect(await s.getItem('k')).toBe('short');
    expect([...mem.map.keys()].sort()).toEqual(['k.0', 'k.n']);
  });

  it('removeItem deletes everything and missing chunks read as null', async () => {
    const mem = memoryStore();
    const s = createChunkedStorage(mem);
    await s.setItem('k', 'z'.repeat(CHUNK_SIZE + 1));
    mem.map.delete('k.1');
    expect(await s.getItem('k')).toBeNull();
    await s.removeItem('k');
    expect(mem.map.size).toBe(0);
    expect(await s.getItem('k')).toBeNull();
  });

  it('sanitises keys for SecureStore', () => {
    expect(safeKey('sb-127.0.0.1:54321-auth-token')).toBe('sb-127.0.0.1_54321-auth-token');
  });
});
