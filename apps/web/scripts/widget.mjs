// Build the embeddable widget (packages/widget) and serve it as /widget.js. Runs before `next dev` / `next build`.
import { execFileSync } from 'node:child_process';
import { copyFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const widgetDir = resolve(here, '../../../packages/widget');
execFileSync('pnpm', ['exec', 'vite', 'build', '--logLevel', 'warn'], { cwd: widgetDir, stdio: 'inherit' });
copyFileSync(resolve(widgetDir, 'dist/widget.iife.js'), resolve(here, '../public/widget.js'));
