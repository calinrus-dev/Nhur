/* global __dirname */
const path = require('node:path');

const packagesRoot = path.resolve(__dirname, '../packages');
const allowed = {
  core: new Set(['core']),
  domain: new Set(['domain', 'core']),
  blocks: new Set(['blocks', 'domain', 'core']),
  ui: new Set(['ui', 'core', 'domain', 'blocks']),
};

module.exports = {
  rules: {
    'inward-imports': {
      meta: {
        type: 'problem',
        schema: [],
        messages: { boundary: 'This shared package cannot depend on "{{source}}". Keep dependencies inward and platform adapters in apps.' },
      },
      create(context) {
        const filename = context.getFilename();
        const owner = path.relative(packagesRoot, filename).split(path.sep)[0];
        const targets = allowed[owner];
        function check(node, source) {
          if (!targets || typeof source !== 'string') return;
          let permitted;
          if (source.startsWith('.')) {
            const target = path.relative(packagesRoot, path.resolve(path.dirname(filename), source));
            permitted = targets.has(target.split(path.sep)[0]);
          } else if (source.startsWith('@nhur/')) {
            permitted = targets.has(source.split('/')[1]);
          } else {
            // Only UI is allowed to use framework dependencies.
            permitted = owner === 'ui' && !source.startsWith('@/') && !path.isAbsolute(source);
          }
          if (!permitted) context.report({ node, messageId: 'boundary', data: { source } });
        }
        return {
          ImportDeclaration: (node) => check(node, node.source.value),
          ExportNamedDeclaration: (node) => check(node, node.source?.value),
          ExportAllDeclaration: (node) => check(node, node.source.value),
          ImportExpression: (node) => check(node, node.source.value),
          TSImportType: (node) => check(node, node.argument?.value),
          CallExpression: (node) => {
            if (node.callee.type === 'Identifier' && node.callee.name === 'require') {
              check(node, node.arguments[0]?.value);
            }
          },
        };
      },
    },
  },
};
