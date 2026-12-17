/**
 * Single source of truth for product identity (D-07).
 * A rename touches this file (plus store listings and DNS) — nothing else in code.
 */
export const BRAND = {
  name: 'Appointly',
  legalEntity: 'Appointly Inc.',
  domain: 'appointly.com',
  appUrl: 'https://appointly.com',
  /** iOS bundle identifier and Android package name. */
  bundleId: 'com.appointly.app',
  /** Expo slug / EAS project slug. */
  slug: 'appointly',
  /** Deep-link scheme: `<scheme>://join/<token>`. */
  scheme: 'appointly',
  emails: {
    support: 'support@appointly.com',
    billing: 'billing@appointly.com',
    privacy: 'privacy@appointly.com',
    legal: 'legal@appointly.com',
    noReply: 'no-reply@appointly.com',
  },
} as const;

export type Brand = typeof BRAND;
