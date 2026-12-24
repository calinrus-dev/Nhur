// @ts-check
const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');
const architecture = require('./scripts/eslint-architecture.cjs');
const text = require('./scripts/eslint-text.cjs');
/** Files that still carry their texts inside. The list only gets shorter: scripts/text.test.cjs. */
const textPending = require('./scripts/text-pending.json');

module.exports = defineConfig([
  expoConfig,
  {
    ignores: ['**/dist/**', '**/dist-native/**', '**/web-build/**', 'coverage/**', '**/node_modules/**', '.nhur-dependencies-backup/**', 'artifacts/**'],
  },
  {
    files: ['packages/**/*.ts', 'packages/**/*.tsx'],
    plugins: { architecture },
    rules: { 'architecture/inward-imports': 'error' },
  },
  {
    files: ['apps/expo/src/**/*.ts', 'apps/expo/src/**/*.tsx'],
    // The catalog itself, the demonstration, which is written apart in each language, and the gallery for whoever develops.
    ignores: ['**/i18n/**', '**/demo/**', '**/features/lab/**', '**/*.test.*', ...textPending],
    plugins: { text },
    rules: { 'text/in-catalog': 'error' },
  },
  {
    files: ['apps/expo/src/**/*.ts', 'apps/expo/src/**/*.tsx'],
    // The one of Expo would open a second copy of the main screens over what is open.
    rules: { 'no-restricted-imports': ['error', { paths: [{ name: 'expo-router', importNames: ['useRouter'], message: 'Use useRouter from @/hooks/use-router.' }] }] },
  },
]);
