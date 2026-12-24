/* global __dirname */
const assert = require('node:assert/strict');
const path = require('node:path');
const { test } = require('node:test');
const { ESLint } = require('eslint');
const pending = require('./text-pending.json');
const text = require('./eslint-text.cjs');

const root = path.resolve(__dirname, '..');
const loose = (results) => results.flatMap((result) => result.messages.filter((message) => message.ruleId === 'text/in-catalog'));

const cases = [
  ['a sentence in the page', 'export const A = () => <T>Guardar los cambios</T>;', true],
  ['one word in the page', 'export const A = () => <T>Guardar</T>;', true],
  ['a name for screen readers', 'export const A = () => <Press label="Cerrar" />;', true],
  ['either of two', 'export const A = ({ on }) => <Row title={on ? "Sí" : "No va"} />;', true],
  ['a text with a value inside', 'toast.success(`Has salido de ${name}`);', true],
  ['a name kept in a table', 'const names = { all: "Siempre" };', true],
  ['English is a text too', 'toast.error("Could not save it");', true],
  ['a value of the code', 'export const A = () => <Row icon="palette" kind="direct" />;', false],
  ['a key', 'if (event.key === "Escape") close();', false],
  ['a gradient', 'const a = `linear-gradient(90deg, ${from}, ${to})`;', false],
  ['a media type', 'const type = "application/json; charset=utf-8";', false],
  ['the catalog', 'export const A = () => <T>{t.save}</T>;', false],
];
for (const [name, source, rejected] of cases) {
  test(`text: ${name}`, async () => {
    const results = await new ESLint({ cwd: root }).lintText(source, { filePath: 'apps/expo/src/features/check.tsx' });
    assert.equal(loose(results).length > 0, rejected);
  });
}

test('every pending file still has loose texts', async () => {
  // Only this rule: with the whole configuration it takes a minute.
  const parser = require(require.resolve('@typescript-eslint/parser', { paths: [path.dirname(require.resolve('eslint-config-expo/package.json'))] }));
  const eslint = new ESLint({
    cwd: root,
    allowInlineConfig: false,
    overrideConfigFile: true,
    overrideConfig: { files: ['**/*.ts', '**/*.tsx'], languageOptions: { parser, parserOptions: { ecmaFeatures: { jsx: true } } }, plugins: { text }, rules: { 'text/in-catalog': 'error' } },
  });
  const results = await eslint.lintFiles(pending);
  const done = pending.filter((file) => !results.find((result) => path.relative(root, result.filePath) === file)?.messages.length);
  assert.deepEqual(done, [], 'Take these files out of scripts/text-pending.json: they are in the catalog, or gone.');
});
