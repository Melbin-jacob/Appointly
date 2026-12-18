import 'server-only';

type Level = 'info' | 'warn' | 'error';

/** Structured JSON logs. Never pass PII or secrets in `fields` (ids and codes only). */
export function log(level: Level, msg: string, fields: Record<string, unknown> = {}): void {
  const line = JSON.stringify({ level, msg, time: new Date().toISOString(), ...fields });
  if (level === 'error') console.error(line);
  else console.warn(line);
}
