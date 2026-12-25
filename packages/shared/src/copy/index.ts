import type { ErrorCode } from '../errors';
import { en } from './en';

export { en };
export type { Copy } from './en';
export {
  LEGAL_DRAFT_DATE,
  type LegalBody,
  type LegalPage,
  type LegalPageId,
  type LegalSection,
} from './legal';

/** Replace `{name}` placeholders. Values are plain text; rendering escapes them (React default). */
export function format(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (match, key: string) => {
    const v = values[key];
    return v === undefined ? match : String(v);
  });
}

export function errorCopy(code: ErrorCode): string {
  return en.errors[code];
}
