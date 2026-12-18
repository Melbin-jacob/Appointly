import { withSentryConfig } from '@sentry/nextjs/config';
import type { NextConfig } from 'next';

const securityHeaders = [
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
  { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains; preload' },
];

const config: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  transpilePackages: [
    '@appointly/shared',
    '@appointly/db',
    '@appointly/ui-tokens',
    '@appointly/availability',
  ],
  typedRoutes: true,
  headers() {
    return Promise.resolve([{ source: '/:path*', headers: securityHeaders }]);
  },
};

// Sentry is a no-op at runtime without a DSN; source-map upload only runs when SENTRY_AUTH_TOKEN is set (CI).
export default withSentryConfig(config, {
  silent: true,
  telemetry: false,
  sourcemaps: { upload: Boolean(process.env.SENTRY_AUTH_TOKEN) },
});
