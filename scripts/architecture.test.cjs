const assert = require('node:assert/strict');
const { test } = require('node:test');
const { ESLint } = require('eslint');

const cases = [
  ['domain', "import type { View } from 'react-native';", true],
  ['domain', "import { colors } from '@nhur/ui';", true],
  ['core', "import type { Space } from '@nhur/domain';", true],
  ['ui', "import { apiRequest } from '../../../apps/expo/src/api/client';", true],
  ['core', "export * from '../../domain/src';", true],
  ['domain', "export { ok } from '@nhur/core';", false],
  ['ui', "export { Text } from 'react-native';", false],
];

for (const [owner, source, rejected] of cases) {
  test(`${owner}: ${source}`, async () => {
    const eslint = new ESLint();
    const [result] = await eslint.lintText(source, { filePath: `packages/${owner}/src/check.ts` });
    assert.equal(result.messages.some((message) => message.ruleId === 'architecture/inward-imports'), rejected);
  });
}
