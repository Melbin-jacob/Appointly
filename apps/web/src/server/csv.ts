import 'server-only';

export type CsvCell = string | number | boolean | null | undefined;

/**
 * RFC 4180 CSV with CSV-injection protection: cells a spreadsheet would treat as a formula
 * (= + - @ tab CR) are prefixed with an apostrophe. Lines end in CRLF; a BOM keeps Excel on UTF-8.
 */
export function toCsv(header: readonly string[], rows: Iterable<readonly CsvCell[]>): string {
  const lines = [header.map(cell).join(',')];
  for (const r of rows) lines.push(r.map(cell).join(','));
  return `\uFEFF${lines.join('\r\n')}\r\n`;
}

function cell(v: CsvCell): string {
  if (v === null || v === undefined) return '';
  let s = typeof v === 'string' ? v : String(v);
  if (typeof v === 'string' && /^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\r\n]/.test(s) || s !== s.trim() ? `"${s.replaceAll('"', '""')}"` : s;
}
