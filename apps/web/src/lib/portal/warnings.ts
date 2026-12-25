import type { Copy } from '@appointly/shared/copy';

type Code = keyof Copy['portal']['warnings'];

/** The request's availability code (GET /appointments/pending/mine) → warning copy; unknown codes get the generic one. */
export function warningText(code: string, t: Copy): string {
  const w = t.portal.warnings;
  return Object.hasOwn(w, code) ? w[code as Code] : w.VALIDATION;
}
