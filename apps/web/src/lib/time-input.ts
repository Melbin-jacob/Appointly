/** Minutes from midnight ↔ the `HH:MM` value of `<input type="time">` (24 h, what the browser submits). */
export function minToTimeInput(min: number): string {
  const h = Math.floor(min / 60);
  const m = min % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

/** `HH:MM` (or `HH:MM:SS`) → minutes; `NaN` for anything else so the schema reports it. */
export function timeInputToMin(value: string): number {
  const m = /^(\d{2}):(\d{2})(?::\d{2})?$/.exec(value);
  if (!m) return Number.NaN;
  const h = Number(m[1]);
  const mm = Number(m[2]);
  return h < 24 && mm < 60 ? h * 60 + mm : Number.NaN;
}
