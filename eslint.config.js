import js from '@eslint/js'
import globals from 'globals'
import reactHooks from 'eslint-plugin-react-hooks'
import reactRefresh from 'eslint-plugin-react-refresh'
import { defineConfig } from 'eslint/config'

export default defineConfig([
  {
    ignores: [
      'dist/**',
      'build/**',
      'node_modules/**',
      '.vercel/**',
      '*.cjs',
      '*.mjs',
      '*.config.js',
      'fix-*.js',
      'blur_patch.js',
      'gui_fix.cjs',
      'patch_deans.mjs',
      'portal-inline.cjs',
      'standardize-labels.cjs',
      'sync_students.mjs',
      'test.cjs',
      'update-year-levels.cjs',
      'update_admin.mjs',
      'wire-logs.cjs',
      '*.sql'
    ]
  },
  {
    files: ['**/*.{js,jsx}'],
    extends: [
      js.configs.recommended,
      reactHooks.configs.flat.recommended,
      reactRefresh.configs.vite,
    ],
    languageOptions: {
      ecmaVersion: 2020,
      globals: globals.browser,
      parserOptions: {
        ecmaVersion: 'latest',
        ecmaFeatures: { jsx: true },
        sourceType: 'module',
      },
    },
    rules: {
      'no-unused-vars': ['error', { varsIgnorePattern: '^[A-Z_]' }],
    },
  },
])
