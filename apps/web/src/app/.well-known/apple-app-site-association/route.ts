import { appleAppSiteAssociation } from '@/server/app-links';
import { serverEnv } from '@/server/env';

/** iOS universal links. Served as JSON without an extension, as Apple requires. */
export function GET() {
  const body = appleAppSiteAssociation(serverEnv().APPLE_TEAM_ID);
  return body ? Response.json(body) : new Response(null, { status: 404 });
}
