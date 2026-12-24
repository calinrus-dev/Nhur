/** What a person reads or hears, whatever its length. */
const spoken = new Set(['label', 'title', 'subtitle', 'detail', 'body', 'placeholder', 'hint', 'action', 'cancel', 'aria-label', 'accessibilityLabel', 'accessibilityHint']);
const letters = /\p{L}{2}/u;
const spanish = /[¿¡áéíóúüñÁÉÍÓÚÜÑ]/u;
const word = /^\p{Lu}\p{Ll}{2,}$/u;
const sentence = /\p{L}{2,}[,.:;]? \p{L}+/u;
/** Gradients, transforms, media types and the like also have spaces. */
const code = /[(){}<>=;]|^\d|^[a-z-]+\/|^@/;

/** The text of a literal or a template. Each value inside a template counts as a gap. */
const textOf = (node) =>
  node.type === 'TemplateLiteral' ? node.quasis.map((part) => part.value.cooked).join('\u0000') : typeof node.value === 'string' ? node.value : null;
/** Name of the property or attribute that receives this value, through conditions and unions. */
function receiver(node) {
  let { parent } = node;
  let child = node;
  while (parent && ((parent.type === 'ConditionalExpression' && parent.test !== child) || (parent.type === 'LogicalExpression' && parent.operator !== '&&') || (parent.type === 'LogicalExpression' && parent.right === child) || parent.type === 'JSXExpressionContainer' || parent.type === 'TSAsExpression')) {
    child = parent;
    ({ parent } = parent);
  }
  if (parent?.type === 'JSXAttribute') return parent.name.name;
  if (parent?.type === 'JSXElement' || parent?.type === 'JSXFragment') return 'children';
  if (parent?.type === 'Property' && parent.value === child) return parent.key.name ?? parent.key.value;
  return null;
}

module.exports = {
  rules: {
    'in-catalog': {
      meta: { type: 'problem', schema: [], messages: { loose: 'Text for people goes in the catalog, in every language: apps/expo/src/i18n. Found "{{text}}".' } },
      create(context) {
        const report = (node, text) => context.report({ node, messageId: 'loose', data: { text: text.replaceAll('\u0000', '…').trim().slice(0, 60) } });
        function check(node) {
          // The name of the product is the same everywhere.
          const text = textOf(node)?.replaceAll('Nhur', '');
          if (!text || !letters.test(text)) return;
          const { parent } = node;
          if (['ImportDeclaration', 'TSLiteralType', 'NewExpression', 'BinaryExpression'].includes(parent.type)) return;
          const to = receiver(node);
          const read = to === 'children' || (spoken.has(to) && !/^[a-z][a-zA-Z]*$/.test(text));
          if (read || spanish.test(text) || (parent.type === 'Property' && word.test(text)) || (sentence.test(text) && !code.test(text))) report(node, text);
        }
        return {
          Literal: check,
          TemplateLiteral: check,
          JSXText: (node) => letters.test(node.value) && report(node, node.value),
        };
      },
    },
  },
};
