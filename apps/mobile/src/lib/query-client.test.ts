import AsyncStorage from '@react-native-async-storage/async-storage';
import { onlineManager } from '@tanstack/react-query';

import { clearCache, makeQueryClient } from './query-client';

// The package's own in-memory stand-in for the native storage module.
jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual<object>('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

let client = makeQueryClient();
beforeEach(() => {
  client = makeQueryClient();
});
afterEach(() => {
  onlineManager.setOnline(true);
  client.clear(); // drops the caches' cleanup timers, so jest can exit
});

describe('mobile query client', () => {
  it('sends a mutation at once while offline and fails it, instead of queueing it for later', async () => {
    onlineManager.setOnline(false);
    const send = jest.fn(() => Promise.reject(new Error('Network request failed')));
    const mutation = client.getMutationCache().build(client, { mutationFn: send });
    await expect(mutation.execute(undefined)).rejects.toThrow('Network request failed');
    expect(send).toHaveBeenCalledTimes(1);
    expect(mutation.state.isPaused).toBe(false);
    expect(client.isMutating()).toBe(0);
  });

  it('forgets cached data in memory and on disk at sign-out', async () => {
    client.setQueryData(['me'], { userId: 'a' });
    await AsyncStorage.setItem('query-cache', '{"clientState":{}}');
    await clearCache(client);
    expect(client.getQueryData(['me'])).toBeUndefined();
    expect(await AsyncStorage.getItem('query-cache')).toBeNull();
  });
});
