import 'server-only';

import { BRAND } from '@appointly/shared';

/**
 * Universal / app links: only invite links (`/join/*`) open the mobile app (see apps/mobile/app.config.ts).
 * `null` when the store identity is not configured, so the routes answer 404 rather than a half-valid file.
 */
export function appleAppSiteAssociation(teamId: string | undefined) {
  if (!teamId) return null;
  return {
    applinks: { details: [{ appIDs: [`${teamId}.${BRAND.bundleId}`], components: [{ '/': '/join/*' }] }] },
  };
}

export function androidAssetLinks(fingerprints: readonly string[]) {
  if (fingerprints.length === 0) return null;
  return [
    {
      relation: ['delegate_permission/common.handle_all_urls'],
      target: {
        namespace: 'android_app',
        package_name: BRAND.bundleId,
        sha256_cert_fingerprints: fingerprints,
      },
    },
  ];
}
