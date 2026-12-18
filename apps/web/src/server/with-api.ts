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

export interface ApiContext<B> {
  req: NextRequest;
  requestId: string;
  user: AuthUser | null;
  db: Db;
  body: B;
  /** Active membership (auth: 'member'); null when the caller has none / must choose. */
  membership: Membership | null;
}

interface Options<S extends z.ZodType | undefined, R> {
  auth: AuthMode;
  /** Required roles (implies auth 'member'). */
  roles?: MemberRole[];
  /** Request body schema (JSON). Unknown keys are stripped by Zod objects. */
  body?: S;
  /** Response schema: output is parsed (and stripped) so internals can never leak. */
  response: z.ZodType<R>;
  status?: number;
  maxBodyBytes?: number;
  handler: (ctx: ApiContext<S extends z.ZodType ? z.infer<S> : undefined>) => Promise<R>;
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

export function withApi<S extends z.ZodType | undefined, R>(opts: Options<S, R>) {
  return async (req: NextRequest): Promise<Response> => {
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

      let body: unknown = undefined;
      if (opts.body) {
        const parsed = opts.body.safeParse(await readJson(req, opts.maxBodyBytes ?? DEFAULT_MAX_BODY));
        if (!parsed.success) {
          throw new ApiError('VALIDATION', undefined, {
            details: parsed.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })),
          });
        }
        body = parsed.data;
      }

      const result = await opts.handler({
        req,
        requestId,
        user,
        db,
        // Safe: `body` was produced by `opts.body` (or is undefined when no schema is given).
        body: body as never,
        membership,
      });

      const out = opts.response.safeParse(result);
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
}
