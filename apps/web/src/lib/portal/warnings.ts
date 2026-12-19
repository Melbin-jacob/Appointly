import { en } from '@appointly/shared/copy';

const W = en.portal.warnings;
type Code = keyof typeof W;
const isCode = (code: string): code is Code => Object.hasOwn(W, code);

/** The request's availability code (GET /appointments/pending/mine) → warning copy; unknown codes get the generic one. */
export function warningText(code: string): string {
  return isCode(code) ? W[code] : W.VALIDATION;
}
