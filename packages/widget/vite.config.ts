import { defineConfig } from 'vite';

/**
 * The embeddable booking widget: one self-contained IIFE (`dist/widget.iife.js`) that the web app serves at
 * `/widget.js`. No runtime dependencies on the host page.
 */
export default defineConfig({
  build: {
    target: 'es2019',
    lib: {
      entry: 'src/widget.ts',
      name: 'BookingWidget',
      formats: ['iife'],
      fileName: () => 'widget.iife.js',
    },
    minify: true,
    sourcemap: false,
    emptyOutDir: true,
  },
});
