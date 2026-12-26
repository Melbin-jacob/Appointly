import * as SecureStore from 'expo-secure-store';

/**
 * An invite opened while signed out (`/join/<token>`): kept on the device so that after sign-in or sign-up
 * (even via the confirmation email) Home goes back to the join screen instead of business onboarding.
 */
const KEY = 'pending_join_token';

export const savePendingJoin = (token: string) => SecureStore.setItemAsync(KEY, token).catch(() => undefined);
export const readPendingJoin = () => SecureStore.getItemAsync(KEY).catch(() => null);
export const clearPendingJoin = () => SecureStore.deleteItemAsync(KEY).catch(() => undefined);
