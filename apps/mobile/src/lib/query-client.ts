import AsyncStorage from '@react-native-async-storage/async-storage';
import { createAsyncStoragePersister } from '@tanstack/query-async-storage-persister';
import { focusManager, QueryClient } from '@tanstack/react-query';
import type { PersistQueryClientOptions } from '@tanstack/react-query-persist-client';
import Constants from 'expo-constants';
import { AppState } from 'react-native';

/** How long a saved copy of server data may be shown when the app opens (also the in-memory gc time). */
export const CACHE_MAX_AGE = 24 * 60 * 60 * 1000;

/**
 * One QueryClient for the app (Phase 4, offline-tolerant). Queries keep their data for a day so the last copy
 * shows while the network is weak. Mutations use `networkMode: 'always'`: they are sent at once and fail with
 * an error when there is no connection, instead of being paused and replayed later. A decision or show-up
 * answer must never go out by itself hours after the tap.
 */
export function makeQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: { staleTime: 30_000, gcTime: CACHE_MAX_AGE, retry: 1 },
      mutations: { networkMode: 'always', retry: 0 },
    },
  });
}

export const persister = createAsyncStoragePersister({ storage: AsyncStorage, key: 'query-cache' });

/** Saved copies are dropped when they are older than a day or were written by another app version. */
export const persistOptions: Omit<PersistQueryClientOptions, 'queryClient'> = {
  persister,
  maxAge: CACHE_MAX_AGE,
  buster: Constants.expoConfig?.version ?? '0',
};

/** Refetch stale queries when the app comes back to the foreground (React Native has no window focus). */
export function watchAppFocus(): () => void {
  const sub = AppState.addEventListener('change', (state) => {
    focusManager.setFocused(state === 'active');
  });
  return () => {
    sub.remove();
  };
}

/** On sign-out: forget everything, in memory and on disk, so the next person on this phone sees none of it. */
export async function clearCache(client: QueryClient): Promise<void> {
  client.clear();
  await persister.removeClient();
}
