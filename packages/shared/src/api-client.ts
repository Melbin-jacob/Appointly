import type { z } from 'zod';

import { type EndpointDef, type EndpointName, ENDPOINTS, type Endpoints, type HttpMethod } from './endpoints';
import { ApiError } from './errors';

export interface ApiClientOptions {
  /** e.g. `/api/v1` (web, same origin) or `https://app.example.com/api/v1` (mobile). */
  baseUrl: string;
  /** Mobile: returns the current Supabase access token (sent as Bearer). Web relies on the cookie session. */
  getAccessToken?: () => Promise<string | null>;
  credentials?: 'omit' | 'same-origin' | 'include';
  fetchImpl?: typeof fetch;
}

/** `/staff/:id/time-off/:timeOffId` → `'id' | 'timeOffId'`. */
export type PathParamNames<P extends string> = P extends `${string}:${infer Name}/${infer Rest}`
  ? Name | PathParamNames<`/${Rest}`>
  : P extends `${string}:${infer Name}`
    ? Name
    : never;

/** `true` when every key of `T` is optional (so the argument can be omitted). */
type AllOptional<T> = Partial<T> extends T ? true : false;

type QueryValue = string | number | boolean | null | undefined | readonly (string | number | boolean)[];

/** Query args: what the schema accepts, or what it produces (e.g. `true` for a `stringbool`). */
type QueryArg<Q extends z.ZodType> = {
  [K in keyof z.input<Q>]: z.input<Q>[K] | (K extends keyof z.output<Q> ? z.output<Q>[K] : never);
};

type ParamsArg<E extends EndpointDef> = [PathParamNames<E['path']>] extends [never]
  ? { params?: undefined }
  : { params: Record<PathParamNames<E['path']>, string> };
type QueryArgs<E extends EndpointDef> = E['query'] extends z.ZodType
  ? AllOptional<QueryArg<E['query']>> extends true
    ? { query?: QueryArg<E['query']> }
    : { query: QueryArg<E['query']> }
  : { query?: undefined };
type BodyArg<E extends EndpointDef> = E['body'] extends z.ZodType
  ? { body: z.input<E['body']> }
  : { body?: undefined };
type KeyArg<E extends EndpointDef> = E['idempotencyKey'] extends 'required'
  ? { idempotencyKey: string }
  : { idempotencyKey?: string };

export type CallArgs<N extends EndpointName> = ParamsArg<Endpoints[N]> &
  QueryArgs<Endpoints[N]> &
  BodyArg<Endpoints[N]> &
  KeyArg<Endpoints[N]> & {
    /** Active business (D-01), sent as `X-Business-Id`. */
    businessId?: string;
    signal?: AbortSignal;
  };

/** What `call` resolves to: the parsed response (`null` for 204, text for CSV). */
export type CallResult<N extends EndpointName> = z.output<Endpoints[N]['response']>;

/** Fills `:name` segments (URL-encoded); throws if one is missing. */
export function buildPath(template: string, params: Record<string, string> | undefined): string {
  return template.replace(/:([A-Za-z]+)/g, (_, name: string) => {
    const v = params?.[name];
    if (v === undefined || v === '') throw new ApiError('VALIDATION', `Missing path param: ${name}`);
    return encodeURIComponent(v);
  });
}

/** Query object → `?a=1&s=x&s=y`; arrays repeat the key, `undefined`/`null` are dropped. */
export function buildQuery(query: Record<string, unknown> | undefined): string {
  if (!query) return '';
  const sp = new URLSearchParams();
  for (const [key, raw] of Object.entries(query)) {
    const value = raw as QueryValue;
    if (value === undefined || value === null) continue;
    for (const v of Array.isArray(value) ? value : [value]) sp.append(key, String(v));
  }
  const s = sp.toString();
  return s ? `?${s}` : '';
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

  async function request<T>(
    path: `/${string}`,
    schema: z.ZodType<T>,
    init: RequestOptions & { csv?: boolean } = {},
  ): Promise<T> {
    const headers: Record<string, string> = { accept: init.csv ? 'text/csv' : 'application/json' };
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

    if (res.ok && init.csv) {
      const text = await res.text();
      const parsed = schema.safeParse(text);
      if (!parsed.success) throw new ApiError('INTERNAL', 'Unexpected response', { status: res.status });
      return parsed.data;
    }
    const json: unknown = res.status === 204 ? null : await res.json().catch(() => null);
    if (!res.ok) throw ApiError.fromBody(json, res.status);
    const parsed = schema.safeParse(json);
    if (!parsed.success) throw new ApiError('INTERNAL', 'Unexpected response', { status: res.status });
    return parsed.data;
  }

  /**
   * Typed call by endpoint name: path params, query, body and the result type all come from `ENDPOINTS`.
   * `api.call('appointments.list', { query: { status: ['pending'] }, businessId })`.
   */
  function call<N extends EndpointName>(
    name: N,
    ...rest: AllOptional<CallArgs<N>> extends true ? [args?: CallArgs<N>] : [args: CallArgs<N>]
  ): Promise<CallResult<N>>;
  function call(name: EndpointName, args?: object): Promise<unknown> {
    const e: EndpointDef = ENDPOINTS[name];
    const a = (args ?? {}) as {
      params?: Record<string, string>;
      query?: Record<string, unknown>;
      body?: unknown;
      businessId?: string;
      idempotencyKey?: string;
      signal?: AbortSignal;
    };
    const path = `${buildPath(e.path, a.params)}${buildQuery(a.query)}` as `/${string}`;
    return request(path, e.response, {
      method: e.method,
      ...(a.body === undefined ? {} : { body: a.body }),
      ...(a.businessId ? { businessId: a.businessId } : {}),
      ...(a.idempotencyKey ? { idempotencyKey: a.idempotencyKey } : {}),
      ...(a.signal ? { signal: a.signal } : {}),
      ...(e.csv ? { csv: true } : {}),
    });
  }

  return { request, call };
}

export type ApiClient = ReturnType<typeof createApiClient>;
