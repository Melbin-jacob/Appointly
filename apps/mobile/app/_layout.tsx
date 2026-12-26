import { PersistQueryClientProvider } from '@tanstack/react-query-persist-client';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { makeQueryClient, persistOptions, watchAppFocus } from '@/lib/query-client';
import { initSentry } from '@/lib/sentry';
import { AuthProvider } from '@/providers/auth';
import { LocaleProvider } from '@/providers/locale';

initSentry();

export default function RootLayout() {
  const [client] = useState(makeQueryClient);
  useEffect(watchAppFocus, []);
  return (
    <SafeAreaProvider>
      <PersistQueryClientProvider client={client} persistOptions={persistOptions}>
        <LocaleProvider>
          <AuthProvider>
            <StatusBar style="auto" />
            <Stack screenOptions={{ headerShown: false }} />
          </AuthProvider>
        </LocaleProvider>
      </PersistQueryClientProvider>
    </SafeAreaProvider>
  );
}
