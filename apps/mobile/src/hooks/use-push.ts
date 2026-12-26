import { useQueryClient } from '@tanstack/react-query';
import Constants from 'expo-constants';
import * as Notifications from 'expo-notifications';
import { router } from 'expo-router';
import { useEffect } from 'react';
import { Platform } from 'react-native';

import { useMembership } from '@/hooks/use-me';
import { api } from '@/lib/api';
import { pushTarget } from '@/lib/push-target';

// Foreground: show the banner too (the server only pushes what the person must see).
Notifications.setNotificationHandler({
  handleNotification: () =>
    Promise.resolve({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    }),
});

let registered: string | null = null;
/** The last tap acted on; module-level so a remount (sign out → in) doesn't replay it. */
let handledTap: string | null = null;

/** Ask once, get the Expo token and register it (`devices.register`). Silent on simulators / denial. */
async function register(): Promise<void> {
  if (Platform.OS === 'android') {
    // Heads-up banners on Android 8+ need a high-importance channel; Expo sends to `default`.
    await Notifications.setNotificationChannelAsync('default', {
      name: 'default',
      importance: Notifications.AndroidImportance.HIGH,
    });
  }
  const perm = await Notifications.getPermissionsAsync();
  const granted =
    perm.granted || (perm.canAskAgain && (await Notifications.requestPermissionsAsync()).granted);
  if (!granted) return;
  const projectId = (Constants.expoConfig?.extra?.eas as { projectId?: string } | undefined)?.projectId;
  const { data: token } = await Notifications.getExpoPushTokenAsync(projectId ? { projectId } : {});
  await api.call('devices.register', {
    body: { expoToken: token, platform: Platform.OS === 'ios' ? 'ios' : 'android' },
  });
  registered = token;
}

/** Sign-out: stop pushes to this device for the old account (call while the session is still valid). */
export async function unregisterPush(): Promise<void> {
  const token = registered;
  if (!token) return;
  registered = null;
  await api.call('devices.unregister', { params: { token } }).catch(() => undefined);
}

/**
 * Push on the signed-in side (PRD §2.3): register the device, refresh data when a push arrives (so the show-up
 * card and lists appear at once), and open the right screen on a tap — including the tap that launched the app.
 */
export function usePush(): void {
  const membership = useMembership();
  const role = membership?.role;
  const qc = useQueryClient();
  const last = Notifications.useLastNotificationResponse();

  useEffect(() => {
    // shortcut: a failed registration is retried at the next launch only; fine while pushes are a convenience.
    register().catch(() => undefined);
  }, []);

  useEffect(() => {
    const sub = Notifications.addNotificationReceivedListener(() => {
      void qc.invalidateQueries();
    });
    return () => {
      sub.remove();
    };
  }, [qc]);

  useEffect(() => {
    if (!last || !role) return;
    const id = last.notification.request.identifier;
    if (handledTap === id) return;
    handledTap = id;
    void qc.invalidateQueries();
    router.push(pushTarget(last.notification.request.content.data, role));
  }, [last, role, qc]);
}
