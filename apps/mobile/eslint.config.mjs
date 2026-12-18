import { createConfig } from '@appointly/config/eslint';

export default createConfig({
  tsconfigRootDir: import.meta.dirname,
  react: true,
  ignores: ['.expo/**', 'expo-env.d.ts', 'jest.config.js', 'metro.config.js', 'babel.config.js'],
});
