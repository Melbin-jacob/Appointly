// Shared ESLint flat config for every workspace package.
// Usage: `export default createConfig({ tsconfigRootDir: import.meta.dirname, react: true, next: true })`
import js from '@eslint/js';
import nextPlugin from '@next/eslint-plugin-next';
import prettier from 'eslint-config-prettier';
import reactHooks from 'eslint-plugin-react-hooks';
import simpleImportSort from 'eslint-plugin-simple-import-sort';
import globals from 'globals';
import tseslint from 'typescript-eslint';

/**
 * @param {{ tsconfigRootDir: string, react?: boolean, next?: boolean, ignores?: string[] }} opts
 */
export function createConfig(opts) {
  const configs = [
    {
      ignores: [
        '**/node_modules/**',
        '**/dist/**',
        '**/.next/**',
        '**/.expo/**',
        '**/coverage/**',
        '**/next-env.d.ts',
        '**/database.types.ts',
        'legacy/**',
        ...(opts.ignores ?? []),
      ],
    },
    js.configs.recommended,
    ...tseslint.configs.strictTypeChecked,
    {
      languageOptions: {
        globals: { ...globals.node },
        parserOptions: { projectService: true, tsconfigRootDir: opts.tsconfigRootDir },
      },
      plugins: { 'simple-import-sort': simpleImportSort },
      rules: {
        '@typescript-eslint/no-explicit-any': 'error',
        '@typescript-eslint/no-non-null-assertion': 'error',
        '@typescript-eslint/ban-ts-comment': [
          'error',
          { 'ts-ignore': true, 'ts-expect-error': 'allow-with-description' },
        ],
        '@typescript-eslint/consistent-type-imports': ['error', { fixStyle: 'inline-type-imports' }],
        '@typescript-eslint/restrict-template-expressions': ['error', { allowNumber: true }],
        '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }],
        'simple-import-sort/imports': 'error',
        'simple-import-sort/exports': 'error',
        'no-restricted-imports': [
          'error',
          {
            paths: ['moment', 'redux', 'axios', 'lodash', 'enzyme', 'react-native-paper'].map((name) => ({
              name,
              message: 'Banned by CLAUDE.md "DO NOT".',
            })),
          },
        ],
        'no-console': ['error', { allow: ['warn', 'error'] }],
      },
    },
    {
      files: ['**/*.mjs', '**/*.js', '**/*.cjs'],
      ...tseslint.configs.disableTypeChecked,
    },
    {
      files: ['**/*.test.ts', '**/*.test.tsx', '**/test/**'],
      rules: { '@typescript-eslint/no-non-null-assertion': 'off' },
    },
  ];

  if (opts.react) {
    configs.push({
      files: ['**/*.tsx', '**/*.ts'],
      languageOptions: { globals: { ...globals.browser } },
      plugins: { 'react-hooks': reactHooks },
      rules: {
        ...reactHooks.configs.recommended.rules,
        'no-restricted-syntax': [
          'error',
          {
            selector: "JSXAttribute[name.name='dangerouslySetInnerHTML']",
            message: 'Never use dangerouslySetInnerHTML (CLAUDE.md).',
          },
        ],
      },
    });
  }

  if (opts.next) {
    configs.push({
      plugins: { '@next/next': nextPlugin },
      rules: { ...nextPlugin.configs.recommended.rules, ...nextPlugin.configs['core-web-vitals'].rules },
    });
  }

  configs.push(prettier);
  return configs;
}
