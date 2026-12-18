// Runs before first paint (next/script beforeInteractive): apply the saved explicit theme so dark/light never
// flashes. "system" (or nothing saved) leaves <html> without data-theme, and tokens follow the OS.
// Keep in sync with src/lib/theme.ts (THEME_STORAGE_KEY, values).
/* global window, document */
(function () {
  try {
    var t = window.localStorage.getItem('theme');
    if (t === 'light' || t === 'dark') document.documentElement.setAttribute('data-theme', t);
  } catch {
    /* storage blocked: follow the OS */
  }
})();
