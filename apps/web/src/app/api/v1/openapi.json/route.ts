import { BRAND, buildOpenApi } from '@appointly/shared';

import { serverEnv } from '@/server/env';

/**
 * GET /api/v1/openapi.json — the API contract as OpenAPI 3.1, generated from the `ENDPOINTS` registry in
 * packages/shared (no secrets: schemas and paths only). Built once per server instance.
 */
let doc: string | undefined;

export function GET(): Response {
  doc ??= JSON.stringify(
    buildOpenApi({
      title: `${BRAND.name} API`,
      version: '1',
      serverUrl: `${serverEnv().NEXT_PUBLIC_APP_URL}/api/v1`,
    }),
  );
  return new Response(doc, {
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'public, max-age=300',
    },
  });
}
