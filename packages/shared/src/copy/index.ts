import type { ErrorCode } from '../errors';
import { en } from './en';

export { en };
export { authErrorMessage } from './auth-errors';
export { format } from './format';
export {
  LEGAL_DRAFT_DATE,
  type LegalBody,
  type LegalPage,
  type LegalPageId,
  type LegalSection,
} from './legal';
export {
  type Copy,
  getCopy,
  hasTranslation,
  type Messages,
  translateFormErrors,
  translateValidation,
} from './messages';
export { type Plural, plural } from './plural';
export { reliabilityText } from './reliability';
export { serviceMeta, serviceStaffText } from './services';
export { wantedDates } from './waitlist';
export { warningText } from './warnings';

/** Error code → user copy, in the copy's language (English by default). */
export function errorCopy(
  code: ErrorCode,
  copy: { readonly errors: Record<ErrorCode, string> } = en,
): string {
  return copy.errors[code];
}
