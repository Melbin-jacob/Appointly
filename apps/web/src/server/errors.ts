import 'server-only';

import { ApiError, ERROR_CODES, type ErrorCode } from '@appointly/shared';

interface PgLikeError {
  code?: unknown;
  message?: unknown;
  details?: unknown;
}

function isPgLike(e: unknown): e is PgLikeError {
  return typeof e === 'object' && e !== null && 'code' in e && 'message' in e;
}

function isErrorCode(s: unknown): s is ErrorCode {
  return typeof s === 'string' && Object.hasOwn(ERROR_CODES, s);
}

/**
 * Translate database/PostgREST errors into API errors. Our RPCs raise `P0001` with an ErrorCode as the
 * message; constraint violations map to business codes. Anything else becomes INTERNAL (logged, not leaked).
 */
export function fromDbError(e: unknown): ApiError {
  if (e instanceof ApiError) return e;
  if (!isPgLike(e)) return new ApiError('INTERNAL');
  switch (e.code) {
    case 'P0001':
      return isErrorCode(e.message) ? new ApiError(e.message) : new ApiError('INTERNAL');
    case '23P01':
      return new ApiError('SLOT_TAKEN');
    case '23505':
    case '40P01': // deadlock: a concurrent write won; the client may retry (not a server fault)
    case '40001': // serialization failure: same
      return new ApiError('CONFLICT');
    case '23503':
    case '23514':
    case '22P02':
      return new ApiError('VALIDATION');
    case '42501':
      return new ApiError('FORBIDDEN');
    case 'PGRST301':
    case 'PGRST302':
      return new ApiError('UNAUTHENTICATED');
    default:
      return new ApiError('INTERNAL');
  }
}
