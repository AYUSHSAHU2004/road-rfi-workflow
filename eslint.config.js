import js from '@eslint/js';
import react from 'eslint-plugin-react';
import reactHooks from 'eslint-plugin-react-hooks';
import globals from 'globals';

const WEB_FILES = ['apps/web/{src,tests}/**/*.{js,jsx}'];

export default [
  { ignores: ['**/node_modules/', '**/dist/', '**/coverage/', '**/uploads/'] },
  js.configs.recommended,
  {
    files: ['**/*.{js,jsx}'],
    languageOptions: { ecmaVersion: 'latest', sourceType: 'module' },
    rules: { 'no-console': 'error' },
  },
  {
    files: ['**/*.js'],
    ignores: WEB_FILES,
    languageOptions: { globals: globals.node },
  },
  {
    files: WEB_FILES,
    plugins: { react, 'react-hooks': reactHooks },
    languageOptions: {
      parserOptions: { ecmaFeatures: { jsx: true } },
      globals: globals.browser,
    },
    settings: { react: { version: 'detect' } },
    rules: {
      ...react.configs.flat.recommended.rules,
      ...react.configs.flat['jsx-runtime'].rules,
      'react/prop-types': 'off',
      'react-hooks/rules-of-hooks': 'error',
      'react-hooks/exhaustive-deps': 'warn',
    },
  },
  {
    files: ['apps/api/tests/**/*.js', 'packages/*/tests/**/*.js'],
    languageOptions: { globals: globals.jest },
  },
  {
    files: ['apps/web/tests/**/*.{js,jsx}'],
    languageOptions: { globals: globals.vitest },
  },
];
