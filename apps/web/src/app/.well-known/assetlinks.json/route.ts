import { androidAssetLinks } from '@/server/app-links';
import { serverEnv } from '@/server/env';

/** Android verified app links. */
export function GET() {
  const body = androidAssetLinks(serverEnv().ANDROID_CERT_SHA256);
  return body ? Response.json(body) : new Response(null, { status: 404 });
}
