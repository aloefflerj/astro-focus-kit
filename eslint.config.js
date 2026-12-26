import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import reactHooks from 'eslint-plugin-react-hooks';
import prettier from 'eslint-plugin-prettier/recommended';
import globals from 'globals';

export default tseslint.config(
  // the first group are the old, separate repos that may still be cloned here
  { ignores: ['client/', 'server/', 'chrome-extension/', 'env/', '**/dist/', '.superpowers/'] },
  // Firebase migration: legacy files that are about to be replaced
  {
    ignores: [
      'extension/src/{pages,services,contexts,hooks,config,components,common}/',
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    languageOptions: { globals: { ...globals.browser, ...globals.node } },
    plugins: { 'react-hooks': reactHooks },
    rules: {
      'react-hooks/rules-of-hooks': 'error',
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
    },
  },
  {
    files: ['web/**'],
    rules: { '@typescript-eslint/no-explicit-any': 'off' },
  },
  {
    // Prettier is not applied to web/, which has its own formatting
    files: ['shared/**', 'extension/**', 'firebase/**', 'scripts/**'],
    ...prettier,
  }
);
