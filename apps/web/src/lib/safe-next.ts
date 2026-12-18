/**
 * Only allow same-site relative redirect targets (blocks open redirects such as `//evil.com` or
 * `https://evil.com`). Falls back to `fallback`.
 */
export function safeNext(value: string | null | undefined, fallback = '/admin'): string {
  if (!value) return fallback;
  if (!value.startsWith('/') || value.startsWith('//') || value.startsWith('/\\')) return fallback;
  if (/[\r\n\t]/.test(value)) return fallback;
  return value;
}
