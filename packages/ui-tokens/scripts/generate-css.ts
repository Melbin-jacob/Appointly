import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { buildCss } from '../src/index.ts';

const out = fileURLToPath(new URL('../src/tokens.css', import.meta.url));
writeFileSync(out, buildCss());
console.warn(`wrote ${out}`);
