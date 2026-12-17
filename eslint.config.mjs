import { createConfig } from '@appointly/config/eslint';

// Root config: lints root-level scripts only; each workspace package has its own config.
export default createConfig({ tsconfigRootDir: import.meta.dirname, ignores: ['apps/**', 'packages/**'] });
