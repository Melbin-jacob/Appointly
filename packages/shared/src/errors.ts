import { z } from 'zod';

/** Every error code the API can return. UI maps these to copy in `copy/`. */
export const ERROR_CODES = {
  VALIDATION: 400,
  UNAUTHENTICATED: 401,
  EMAIL_NOT_CONFIRMED: 403,
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  BUSINESS_NOT_FOUND: 404,
  INVITE_NOT_FOUND: 404,
  METHOD_NOT_ALLOWED: 405,
  CONFLICT: 409,
  SLOT_TAKEN: 409,
  USERNAME_TAKEN: 409,
  ALREADY_HAS_BUSINESS: 409,
  IDEMPOTENCY_CONFLICT: 409,
  INVITE_EXPIRED: 410,
  PAYLOAD_TOO_LARGE: 413,
  SHOP_CLOSED: 422,
  STAFF_OFF: 422,
  OUTSIDE_HOURS: 422,
  CLIENT_BLOCKED: 422,
  VERIFICATION_REQUIRED: 422,
  SUBSCRIPTION_INACTIVE: 402,
  RATE_LIMITED: 429,
  INTERNAL: 500,
  SERVICE_UNAVAILABLE: 503,
} as const;

export type ErrorCode = keyof typeof ERROR_CODES;

export const errorCodeSchema = z.enum(Object.keys(ERROR_CODES) as [ErrorCode, ...ErrorCode[]]);

export const apiErrorBodySchema = z.object({
  error: z.object({
    code: errorCodeSchema,
    message: z.string(),
    details: z.unknown().optional(),
    requestId: z.string().optional(),
  }),
});
export type ApiErrorBody = z.infer<typeof apiErrorBodySchema>;

export function statusFor(code: ErrorCode): number {
  return ERROR_CODES[code];
}

/** The one error class used on clients and in handlers. */
export class ApiError extends Error {
  readonly code: ErrorCode;
  readonly status: number;
  readonly details: unknown;
  readonly requestId: string | undefined;

  constructor(
    code: ErrorCode,
    message?: string,
    opts?: { details?: unknown; status?: number; requestId?: string },
  ) {
    super(message ?? code);
    this.name = 'ApiError';
    this.code = code;
    this.status = opts?.status ?? statusFor(code);
    this.details = opts?.details;
    this.requestId = opts?.requestId;
  }

  toBody(): ApiErrorBody {
    return {
      error: {
        code: this.code,
        message: this.message,
        ...(this.details === undefined ? {} : { details: this.details }),
        ...(this.requestId === undefined ? {} : { requestId: this.requestId }),
      },
    };
  }

  static fromBody(body: unknown, status: number): ApiError {
    const parsed = apiErrorBodySchema.safeParse(body);
    if (!parsed.success) return new ApiError('INTERNAL', 'Unexpected response', { status });
    const e = parsed.data.error;
    return new ApiError(e.code, e.message, {
      details: e.details,
      status,
      ...(e.requestId === undefined ? {} : { requestId: e.requestId }),
    });
  }
}
