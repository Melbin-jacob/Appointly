import type { z } from 'zod';

import { ApiError } from './errors';

export type HttpMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

export interface ApiClientOptions {
  /** e.g. `/api/v1` (web, same origin) or `https://app.example.com/api/v1` (mobile). */
  baseUrl: string;
  /** Mobile: returns the current Supabase access token (sent as Bearer). Web relies on the cookie session. */
  getAccessToken?: () => Promise<string | null>;
  credentials?: 'omit' | 'same-origin' | 'include';
  fetchImpl?: typeof fetch;
}

export interface RequestOptions {
  method?: HttpMethod;
  body?: unknown;
  /** Active business (D-01), sent as `X-Business-Id`. */
  businessId?: string;
  idempotencyKey?: string;
  signal?: AbortSignal;
}

/**
 * The one HTTP client for our API (no axios — CLAUDE.md). Every response is parsed with the endpoint's Zod
 * schema; non-2xx responses and network failures become `ApiError`.
 */
export function createApiClient(opts: ApiClientOptions) {
  const doFetch = opts.fetchImpl ?? fetch;

  async function request<T>(path: `/${string}`, schema: z.ZodType<T>, init: RequestOptions = {}): Promise<T> {
    const headers: Record<string, string> = { accept: 'application/json' };
    if (init.body !== undefined) headers['content-type'] = 'application/json';
    if (init.businessId) headers['x-business-id'] = init.businessId;
    if (init.idempotencyKey) headers['idempotency-key'] = init.idempotencyKey;
    const token = opts.getAccessToken ? await opts.getAccessToken() : null;
    if (token) headers.authorization = `Bearer ${token}`;

    let res: Response;
    try {
      res = await doFetch(`${opts.baseUrl}${path}`, {
        method: init.method ?? 'GET',
        headers,
        ...(opts.credentials ? { credentials: opts.credentials } : {}),
        ...(init.body === undefined ? {} : { body: JSON.stringify(init.body) }),
        ...(init.signal ? { signal: init.signal } : {}),
      });
    } catch (e) {
      if (e instanceof Error && e.name === 'AbortError') throw e;
      throw new ApiError('SERVICE_UNAVAILABLE', 'Network error', { status: 0 });
    }

    const json: unknown = await res.json().catch(() => null);
    if (!res.ok) throw ApiError.fromBody(json, res.status);
    const parsed = schema.safeParse(json);
    if (!parsed.success) throw new ApiError('INTERNAL', 'Unexpected response', { status: res.status });
    return parsed.data;
  }

  return { request };
}

export type ApiClient = ReturnType<typeof createApiClient>;
