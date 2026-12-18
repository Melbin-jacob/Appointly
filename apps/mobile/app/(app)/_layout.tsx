import { Redirect, Stack } from 'expo-router';
import { ActivityIndicator, View } from 'react-native';

import { useAuth } from '@/providers/auth';
import { useTheme } from '@/theme';

export default function AppLayout() {
  const { session, loading } = useAuth();
  const t = useTheme();
  if (loading) {
    return (
      <View
        style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: t.colors.paper }}
      >
        <ActivityIndicator color={t.colors.gold} />
      </View>
    );
  }
  if (!session) return <Redirect href="/sign-in" />;
  return <Stack screenOptions={{ headerShown: false }} />;
}
