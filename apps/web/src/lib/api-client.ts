import { ApiError } from '@appointly/shared';
import type { z } from 'zod';

/**
 * The one fetch wrapper (no axios — CLAUDE.md). Web calls use the cookie session; every response is parsed
 * with the endpoint's Zod schema and failures become `ApiError`.
 */
export async function apiFetch<T>(
  path: `/${string}`,
  schema: z.ZodType<T>,
  init: { method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'; body?: unknown; businessId?: string } = {},
): Promise<T> {
  const headers: Record<string, string> = { accept: 'application/json' };
  if (init.body !== undefined) headers['content-type'] = 'application/json';
  if (init.businessId) headers['x-business-id'] = init.businessId;

  let res: Response;
  try {
    res = await fetch(`/api/v1${path}`, {
      method: init.method ?? 'GET',
      headers,
      credentials: 'same-origin',
      ...(init.body === undefined ? {} : { body: JSON.stringify(init.body) }),
    });
  } catch {
    throw new ApiError('SERVICE_UNAVAILABLE', 'Network error', { status: 0 });
  }

  const json: unknown = await res.json().catch(() => null);
  if (!res.ok) throw ApiError.fromBody(json, res.status);
  const parsed = schema.safeParse(json);
  if (!parsed.success) throw new ApiError('INTERNAL', 'Unexpected response', { status: res.status });
  return parsed.data;
}
