import { BRAND } from '@appointly/shared';
import { describe, expect, it } from 'vitest';

import { androidAssetLinks, appleAppSiteAssociation } from './app-links';

describe('app link files', () => {
  it('are absent until the store identity is configured', () => {
    expect(appleAppSiteAssociation(undefined)).toBeNull();
    expect(androidAssetLinks([])).toBeNull();
  });
  it('open only invite links in the app', () => {
    expect(appleAppSiteAssociation('ABCDE12345')).toEqual({
      applinks: { details: [{ appIDs: [`ABCDE12345.${BRAND.bundleId}`], components: [{ '/': '/join/*' }] }] },
    });
    const fp = Array.from({ length: 32 }, () => 'AB').join(':');
    expect(androidAssetLinks([fp])?.[0]?.target).toEqual({
      namespace: 'android_app',
      package_name: BRAND.bundleId,
      sha256_cert_fingerprints: [fp],
    });
  });
});
