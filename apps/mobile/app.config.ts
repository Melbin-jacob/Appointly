import type { ConfigContext, ExpoConfig } from 'expo/config';

import { BRAND } from '../../packages/shared/src/brand.ts';

/** Identity comes from packages/shared/src/brand.ts (D-07) — rename there, not here. */
export default ({ config }: ConfigContext): ExpoConfig => ({
  ...config,
  name: BRAND.name,
  slug: BRAND.slug,
  scheme: BRAND.scheme,
  version: '0.1.0',
  orientation: 'portrait',
  userInterfaceStyle: 'automatic',
  ios: {
    bundleIdentifier: BRAND.bundleId,
    supportsTablet: true,
    associatedDomains: [`applinks:${BRAND.domain}`],
  },
  android: {
    package: BRAND.bundleId,
    intentFilters: [
      {
        action: 'VIEW',
        autoVerify: true,
        // Only invites open the app; booking pages stay on the web (the app has no booking screen).
        data: [{ scheme: 'https', host: BRAND.domain, pathPrefix: '/join' }],
        category: ['BROWSABLE', 'DEFAULT'],
      },
    ],
  },
  runtimeVersion: { policy: 'appVersion' },
  plugins: ['expo-router', 'expo-secure-store', 'expo-notifications'],
  experiments: { typedRoutes: true },
  extra: {
    eas: { projectId: process.env.EXPO_PUBLIC_EAS_PROJECT_ID },
  },
});
