import type { MemberRole } from '@appointly/shared';
import { Redirect, Tabs } from 'expo-router';

import { useLiveUpdates } from '@/hooks/use-live-updates';
import { useMembership } from '@/hooks/use-me';
import { useTheme } from '@/theme';

/**
 * Bottom tabs for one role (owner or staff). Anyone with the other role is sent back to `/`, which routes by
 * role, so a staff member never lands on owner screens (RLS and the API still enforce it).
 */
export function RoleTabs({ role, tabs }: { role: MemberRole; tabs: { name: string; title: string }[] }) {
  const theme = useTheme();
  const membership = useMembership();
  useLiveUpdates(membership && membership.role === role ? membership : null);
  if (membership && membership.role !== role) return <Redirect href="/" />;
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: theme.colors['gold-text'],
        tabBarInactiveTintColor: theme.colors['ink-2'],
        tabBarStyle: { backgroundColor: theme.colors.card, borderTopColor: theme.colors.border },
        tabBarLabelStyle: { fontSize: 13 },
        // shortcut: text-only tabs, no icon set installed yet; add icons with the accessibility pass.
        tabBarIconStyle: { display: 'none' },
      }}
    >
      {tabs.map((tab) => (
        <Tabs.Screen key={tab.name} name={tab.name} options={{ title: tab.title }} />
      ))}
    </Tabs>
  );
}
