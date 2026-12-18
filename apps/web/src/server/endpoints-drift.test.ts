import { type EndpointDef, ENDPOINTS, type HttpMethod } from '@appointly/shared';
import { describe, expect, it, vi } from 'vitest';
import { z } from 'zod';

import type { ApiMeta } from './with-api';

vi.mock('@/server/supabase', () => ({}));
vi.mock('@/server/env', () => ({ serverEnv: () => ({ NEXT_PUBLIC_APP_URL: 'https://app.test' }) }));
vi.mock('@sentry/nextjs', () => ({ captureException: vi.fn() }));

/**
 * The registry in packages/shared (typed client + OpenAPI) must describe exactly what the route handlers
 * enforce. Each `withApi` handler carries its options as `meta`; this compares every route with its entry.
 */
const METHODS: HttpMethod[] = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'];
/** Route files that are deliberately not in the registry. */
const UNREGISTERED = new Set(['/[...path]', '/openapi.json']);

const modules = import.meta.glob<Record<string, unknown>>('../app/api/v1/**/route.ts');

function routePath(file: string): string {
  return file.replace('../app/api/v1', '').replace(/\/route\.ts$/, '') || '/';
}

/** `/staff/[id]/time-off/[timeOffId]` → `/staff/:id/time-off/:timeOffId`. */
function templatePath(dir: string): string {
  return dir.replace(/\[(\w+)\]/g, ':$1');
}

/** Two schemas are the same contract when they accept and produce the same JSON. */
function shape(schema: z.ZodType | undefined): string | undefined {
  if (!schema) return undefined;
  const opts = { unrepresentable: 'any' } as const;
  return JSON.stringify([
    z.toJSONSchema(schema, { ...opts, io: 'input' }),
    z.toJSONSchema(schema, { ...opts, io: 'output' }),
  ]);
}

function isMeta(v: unknown): v is ApiMeta {
  return typeof v === 'object' && v !== null && 'auth' in v && 'response' in v;
}

const routes: { key: string; meta: ApiMeta }[] = [];
for (const [file, load] of Object.entries(modules)) {
  const dir = routePath(file);
  if (UNREGISTERED.has(dir)) continue;
  const mod = await load();
  for (const method of METHODS) {
    const handler = mod[method];
    if (handler === undefined) continue;
    const meta: unknown = (handler as { meta?: unknown }).meta;
    if (!isMeta(meta)) throw new Error(`${method} ${dir} is not wrapped in withApi`);
    routes.push({ key: `${method} ${templatePath(dir)}`, meta });
  }
}

const registry = new Map<string, [string, EndpointDef]>(
  (Object.entries(ENDPOINTS) as [string, EndpointDef][]).map(([name, e]) => [
    `${e.method} ${e.path}`,
    [name, e],
  ]),
);

describe('ENDPOINTS registry matches the route handlers', () => {
  it('found the route files', () => {
    expect(routes.length).toBeGreaterThan(50);
  });

  it('covers every route, and every entry has a route', () => {
    expect(routes.map((r) => r.key).sort()).toEqual([...registry.keys()].sort());
  });

  it.each(routes.map((r) => [r.key, r.meta] as const))('%s', (key, meta) => {
    const entry = registry.get(key);
    if (!entry) throw new Error(`missing registry entry for ${key}`);
    const [, e] = entry;
    expect({ auth: e.auth, roles: e.roles, status: e.status, csv: e.csv }).toEqual({
      auth: meta.auth,
      roles: meta.roles,
      status: meta.status,
      csv: meta.csv,
    });
    expect(shape(e.params)).toBe(shape(meta.params));
    expect(shape(e.query)).toBe(shape(meta.query));
    expect(shape(e.body)).toBe(shape(meta.body));
    expect(shape(e.response)).toBe(shape(meta.response));
    const names = [...e.path.matchAll(/:(\w+)/g)].map((m) => m[1]).sort();
    const paramKeys = e.params ? Object.keys(z.toJSONSchema(e.params).properties ?? {}).sort() : [];
    expect(paramKeys).toEqual(names);
  });
});

describe('GET /api/v1/openapi.json', () => {
  it('serves the generated document with every registry operation', async () => {
    const { GET } = await import('@/app/api/v1/openapi.json/route');
    const res = GET();
    expect(res.headers.get('content-type')).toContain('application/json');
    const doc = (await res.json()) as { servers: { url: string }[]; paths: Record<string, object> };
    expect(doc.servers).toEqual([{ url: 'https://app.test/api/v1' }]);
    const ops = Object.values(doc.paths).flatMap((p) => Object.keys(p));
    expect(ops).toHaveLength(registry.size);
  });
});
