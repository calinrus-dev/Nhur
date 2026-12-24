// @ts-check
const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');
const architecture = require('./scripts/eslint-architecture.cjs');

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
]);
