import 'server-only';

import { ApiError, type MemberRole, type Membership } from '@appointly/shared';
import * as Sentry from '@sentry/nextjs';
import type { NextRequest } from 'next/server';
import type { z } from 'zod';

import { authenticate, type AuthUser, listMemberships, pickMembership, requireRole } from './auth';
import { fromDbError } from './errors';
import { log } from './log';
import type { Db } from './supabase';

export type AuthMode = 'public' | 'user' | 'member';

export interface ApiContext<B, P = undefined, Q = undefined> {
  req: NextRequest;
  requestId: string;
  user: AuthUser | null;
  db: Db;
  body: B;
  /** Path params, validated by `params`. */
  params: P;
  /** Query string, validated by `query` (repeated keys become arrays). */
  query: Q;
  /** Active membership (auth: 'member'); null when the caller has none / must choose. */
  membership: Membership | null;
}

type Infer<T> = T extends z.ZodType ? z.infer<T> : undefined;

interface Options<
  S extends z.ZodType | undefined,
  R,
  P extends z.ZodType | undefined,
  Q extends z.ZodType | undefined,
> {
  auth: AuthMode;
  /** Required roles (implies auth 'member'). */
  roles?: MemberRole[];
  /** Request body schema (JSON). Unknown keys are stripped by Zod objects. */
  body?: S;
  /** Path params schema (dynamic segments). Invalid → 404 NOT_FOUND (an id that cannot exist). */
  params?: P;
  /** Query string schema. Invalid → 400 VALIDATION. */
  query?: Q;
  /** Response schema: output is parsed (and stripped) so internals can never leak. */
  response: z.ZodType<R>;
  /** 204 sends no body (response must be `null`). */
  status?: number;
  /** Serve the (string) result as a CSV download instead of JSON. */
  csv?: { filename: string };
  /** Public widget endpoints (`/public/*`): any origin may call, without credentials (ARCHITECTURE §2). */
  cors?: boolean;
  maxBodyBytes?: number;
  handler: (ctx: ApiContext<Infer<S>, Infer<P>, Infer<Q>>) => Promise<R>;
}

const DEFAULT_MAX_BODY = 64 * 1024;

function json(body: unknown, status: number, requestId: string): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'x-request-id': requestId,
      'cache-control': 'no-store',
    },
  });
}

async function readJson(req: NextRequest, limit: number): Promise<unknown> {
  const declared = Number(req.headers.get('content-length') ?? '0');
  if (declared > limit) throw new ApiError('PAYLOAD_TOO_LARGE');
  const text = await req.text();
  if (new TextEncoder().encode(text).byteLength > limit) throw new ApiError('PAYLOAD_TOO_LARGE');
  if (text.trim() === '') return {};
  try {
    return JSON.parse(text) as unknown;
  } catch {
    throw new ApiError('VALIDATION', 'Body must be valid JSON');
  }
}

/**
 * The one wrapper for every route handler (CLAUDE.md): auth → role → body validation → handler →
 * response validation → error mapping, with a request id on every response and log line.
 */
/** Narrow `ctx.user` in handlers whose auth mode guarantees a user. */
export function mustUser(user: AuthUser | null): AuthUser {
  if (!user) throw new ApiError('UNAUTHENTICATED');
  return user;
}

/** Narrow `ctx.membership` in handlers with `roles` (withApi has already enforced it). */
export function mustMember(membership: Membership | null): Membership {
  if (!membership) throw new ApiError('FORBIDDEN', 'No business selected');
  return membership;
}

/** URLSearchParams → plain object; repeated keys become arrays. */
function queryObject(sp: URLSearchParams): Record<string, string | string[]> {
  const out: Record<string, string | string[]> = {};
  for (const key of new Set(sp.keys())) {
    const all = sp.getAll(key);
    out[key] = all.length > 1 ? all : (all[0] ?? '');
  }
  return out;
}

function validationError(issues: z.core.$ZodIssue[]): ApiError {
  return new ApiError('VALIDATION', undefined, {
    details: issues.map((i) => ({ path: i.path.join('.'), message: i.message })),
  });
}

interface RouteContext {
  params?: Promise<Record<string, string | string[] | undefined>>;
}

export function withApi<
  S extends z.ZodType | undefined,
  R,
  P extends z.ZodType | undefined = undefined,
  Q extends z.ZodType | undefined = undefined,
>(opts: Options<S, R, P, Q>) {
  const handle = async (req: NextRequest, route?: RouteContext): Promise<Response> => {
    const requestId = crypto.randomUUID();
    try {
      const { user, db } = await authenticate(req);
      const mode: AuthMode = opts.roles ? 'member' : opts.auth;
      if (mode !== 'public' && !user) throw new ApiError('UNAUTHENTICATED');

      let membership: Membership | null = null;
      if (mode === 'member') {
        membership = pickMembership(
          await listMemberships(db).catch((e: unknown) => {
            throw fromDbError(e);
          }),
          req.headers.get('x-business-id'),
        );
        if (opts.roles) requireRole(membership, ...opts.roles);
      }

      let params: unknown = undefined;
      if (opts.params) {
        const parsed = opts.params.safeParse((await route?.params) ?? {});
        if (!parsed.success) throw new ApiError('NOT_FOUND');
        params = parsed.data;
      }

      let query: unknown = undefined;
      if (opts.query) {
        const parsed = opts.query.safeParse(queryObject(req.nextUrl.searchParams));
        if (!parsed.success) throw validationError(parsed.error.issues);
        query = parsed.data;
      }

      let body: unknown = undefined;
      if (opts.body) {
        const parsed = opts.body.safeParse(await readJson(req, opts.maxBodyBytes ?? DEFAULT_MAX_BODY));
        if (!parsed.success) throw validationError(parsed.error.issues);
        body = parsed.data;
      }

      const result = await opts.handler({
        req,
        requestId,
        user,
        db,
        // Safe: `body` was produced by `opts.body` (or is undefined when no schema is given).
        body: body as never,
        params: params as never,
        query: query as never,
        membership,
      });

      if (opts.status === 204) {
        return new Response(null, {
          status: 204,
          headers: { 'x-request-id': requestId, 'cache-control': 'no-store' },
        });
      }

      const out = opts.response.safeParse(result);
      if (out.success && opts.csv && typeof out.data === 'string') {
        return new Response(out.data, {
          status: 200,
          headers: {
            'content-type': 'text/csv; charset=utf-8',
            'content-disposition': `attachment; filename="${opts.csv.filename}"`,
            'x-request-id': requestId,
            'cache-control': 'no-store',
          },
        });
      }
      if (!out.success) {
        log('error', 'response validation failed', { requestId, path: req.nextUrl.pathname });
        throw new ApiError('INTERNAL');
      }
      return json(out.data, opts.status ?? 200, requestId);
    } catch (e) {
      const err = fromDbError(e);
      if (err.code === 'INTERNAL' || err.status >= 500) {
        log('error', 'unhandled api error', {
          requestId,
          path: req.nextUrl.pathname,
          cause: e instanceof Error ? e.name : typeof e,
          pgCode: typeof e === 'object' && e !== null && 'code' in e ? String(e.code) : undefined,
        });
        Sentry.captureException(e, { tags: { requestId } });
      }
      const body = new ApiError(err.code, err.code === 'INTERNAL' ? 'Something went wrong' : err.message, {
        status: err.status,
        requestId,
        ...(err.details === undefined ? {} : { details: err.details }),
      }).toBody();
      return json(body, err.status, requestId);
    }
  };
  if (!opts.cors) return handle;
  return async (req: NextRequest, route?: RouteContext): Promise<Response> => {
    const res = await handle(req, route);
    for (const [k, v] of Object.entries(PUBLIC_CORS_HEADERS)) res.headers.set(k, v);
    return res;
  };
}

const PUBLIC_CORS_HEADERS = {
  'access-control-allow-origin': '*',
  'access-control-allow-methods': 'GET, POST, OPTIONS',
  'access-control-allow-headers': 'content-type, idempotency-key',
  'access-control-max-age': '600',
};

/** OPTIONS handler for public widget routes (CORS preflight). */
export function corsPreflight(): Response {
  return new Response(null, { status: 204, headers: PUBLIC_CORS_HEADERS });
}
