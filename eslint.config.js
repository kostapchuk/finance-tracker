import js from '@eslint/js'
import globals from 'globals'
import reactHooks from 'eslint-plugin-react-hooks'
import reactRefresh from 'eslint-plugin-react-refresh'
import tseslint from 'typescript-eslint'
import jsxA11y from 'eslint-plugin-jsx-a11y'
import importPlugin from 'eslint-plugin-import'
import unicorn from 'eslint-plugin-unicorn'
import { plugin as shadcn } from '@shadcn/lint'
import { defineConfig, globalIgnores } from 'eslint/config'

export default defineConfig([
  globalIgnores(['dist', 'coverage', 'playwright-report']),
  {
    linterOptions: { noInlineConfig: true },
  },
  {
    files: ['**/*.{ts,tsx}'],
    extends: [tseslint.configs.base],
    rules: {
      '@typescript-eslint/ban-ts-comment': [
        'error',
        { 'ts-expect-error': true, 'ts-ignore': true, 'ts-nocheck': true },
      ],
    },
  },
  {
    files: ['**/*.{ts,tsx}'],
    ignores: ['e2e/**'],
    extends: [
      js.configs.recommended,
      tseslint.configs.recommended,
      tseslint.configs.stylistic,
      reactHooks.configs.flat.recommended,
      reactRefresh.configs.vite,
      jsxA11y.flatConfigs.recommended,
      unicorn.configs['flat/recommended'],
    ],
    languageOptions: {
      ecmaVersion: 2022,
      globals: globals.browser,
    },
    plugins: {
      import: importPlugin,
      shadcn,
    },
    settings: {
      shadcn: {
        ui: '@/components/ui',
      },
    },
    rules: {
      'jsx-a11y/no-autofocus': 'off',
      'no-console': ['error', { allow: ['warn', 'error'] }],
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
      'import/order': [
        'error',
        {
          groups: ['builtin', 'external', 'internal', 'parent', 'sibling', 'index'],
          'newlines-between': 'always',
          alphabetize: { order: 'asc' },
        },
      ],
      'import/no-duplicates': 'error',
      'shadcn/no-restyle': [
        'error',
        {
          allow: ['layout'],
          contracts: [
            // A bare inline <span> around a money figure: it takes the
            // surrounding text's typography and color from its caller.
            { pattern: '^BlurredAmount$', allow: ['layout', 'typography', 'color'] },
          ],
        },
      ],
      'shadcn/no-raw-colors': 'error',
      'shadcn/no-arbitrary-values': 'error',
      'shadcn/no-inline-styles': 'error',
      'shadcn/no-unknown-classes': 'error',
      'shadcn/require-static-classes': 'error',
      'unicorn/filename-case': 'off',
      'unicorn/prevent-abbreviations': 'off',
      '@typescript-eslint/no-empty-function': 'off',
      '@typescript-eslint/explicit-function-return-type': 'off',
      'react-refresh/only-export-components': [
        'warn',
        {
          allowConstantExport: true,
          allowExportNames: ['useServiceWorker'],
        },
      ],
    },
  },
  {
    files: ['e2e/**/*.ts'],
    extends: [tseslint.configs.recommended],
  },
  {
    files: [
      'src/database/{db,repositories}.ts',
      'src/features/{loans,transactions}/utils/*Writes.ts',
      'src/features/transactions/components/HistoryPage.tsx',
      'src/features/import/{components,utils}/**/*.{ts,tsx}',
      'src/features/settings/components/SettingsPage.tsx',
      'src/utils/transactionBalance.ts',
    ],
    ignores: ['**/*.test.{ts,tsx}'],
    languageOptions: { parserOptions: { projectService: true } },
    rules: {
      '@typescript-eslint/no-floating-promises': 'error',
      '@typescript-eslint/no-misused-promises': 'error',
    },
  },
  {
    files: [
      '**/components/ui/alert.tsx',
      '**/components/ui/card.tsx',
      '**/components/ui/dialog.tsx',
    ],
    rules: {
      'jsx-a11y/heading-has-content': 'off',
    },
  },
  {
    files: ['**/components/ui/label.tsx'],
    rules: {
      'jsx-a11y/label-has-associated-control': 'off',
    },
  },
  {
    files: ['src/components/ui/dialog.tsx'],
    rules: {
      // The modal traps Tab on its dialog element.
      'jsx-a11y/no-noninteractive-element-interactions': ['error', { div: ['onKeyDown'] }],
    },
  },
  {
    files: ['**/components/ui/CategoryTile.tsx', '**/components/ui/AccountCard.tsx'],
    rules: {
      'react-hooks/static-components': 'off',
    },
  },
  {
    // The Window API requires literal null to disown a popup's opener.
    files: ['src/features/settings/cloudBackup/callback.ts'],
    rules: { 'unicorn/no-null': 'off' },
  },
  {
    // Dexie's `.stores()` schema migrations require the literal `null` (not
    // `undefined`) to mark a table for deletion between versions.
    files: ['**/database/db.ts'],
    rules: {
      'unicorn/no-null': 'off',
    },
  },
  {
    // The `Storage` web API (implemented here for tests) requires returning
    // the literal `null`, not `undefined`, from `getItem`/`key`.
    files: ['**/test/setup.ts'],
    rules: {
      'unicorn/no-null': 'off',
    },
  },
  {
    // `.reverse()` here is Dexie's `Collection#reverse()` (flips query cursor
    // direction), not `Array#reverse()` - there is no `Collection#toReversed()`.
    files: ['**/database/repositories.ts'],
    rules: {
      'unicorn/no-array-reverse': 'off',
    },
  },
  {
    // UI primitives own their appearance, so they may style themselves.
    files: ['**/components/ui/**'],
    rules: {
      'shadcn/no-restyle': 'off',
      'shadcn/no-arbitrary-values': 'off',
      'shadcn/require-static-classes': 'off',
    },
  },
])
