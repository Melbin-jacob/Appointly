import { createConfig } from '@appointly/config/eslint';

export default createConfig({ tsconfigRootDir: import.meta.dirname, react: true, next: true });
