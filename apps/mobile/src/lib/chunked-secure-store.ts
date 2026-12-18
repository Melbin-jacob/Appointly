/**
 * Supabase session storage backed by the OS keychain/keystore (expo-secure-store).
 * SecureStore values are limited to ~2 KB, and a session (JWT + refresh token + user) can exceed that, so
 * values are split into chunks: `<key>.n` holds the chunk count, `<key>.0…` hold the parts.
 */
export interface KeyValueStore {
  getItemAsync(key: string): Promise<string | null>;
  setItemAsync(key: string, value: string): Promise<void>;
  deleteItemAsync(key: string): Promise<void>;
}

export const CHUNK_SIZE = 1800;

/** SecureStore keys may only contain alphanumerics, ".", "-" and "_". */
export function safeKey(key: string): string {
  return key.replace(/[^A-Za-z0-9._-]/g, '_');
}

export function createChunkedStorage(store: KeyValueStore) {
  async function removeItem(key: string): Promise<void> {
    const k = safeKey(key);
    const count = Number((await store.getItemAsync(`${k}.n`)) ?? '0');
    await Promise.all(Array.from({ length: count }, (_, i) => store.deleteItemAsync(`${k}.${i}`)));
    await store.deleteItemAsync(`${k}.n`);
  }

  return {
    async getItem(key: string): Promise<string | null> {
      const k = safeKey(key);
      const raw = await store.getItemAsync(`${k}.n`);
      if (raw === null) return null;
      const count = Number(raw);
      if (!Number.isInteger(count) || count < 0) return null;
      const parts = await Promise.all(
        Array.from({ length: count }, (_, i) => store.getItemAsync(`${k}.${i}`)),
      );
      if (parts.some((p) => p === null)) return null;
      return parts.join('');
    },
    async setItem(key: string, value: string): Promise<void> {
      await removeItem(key);
      const k = safeKey(key);
      const chunks: string[] = [];
      for (let i = 0; i < value.length; i += CHUNK_SIZE) chunks.push(value.slice(i, i + CHUNK_SIZE));
      await Promise.all(chunks.map((c, i) => store.setItemAsync(`${k}.${i}`, c)));
      await store.setItemAsync(`${k}.n`, String(chunks.length));
    },
    removeItem,
  };
}
