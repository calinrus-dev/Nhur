/**
 * Writes the licences of everything that travels inside the app, read from its source maps:
 *
 *   npx expo export --platform web --source-maps external --output-dir <folder>
 *   npx expo export --platform android --no-bytecode --source-maps external --output-dir <folder>
 *   node scripts/notices.mjs <folder> <folder>
 *
 * Run it again when a dependency is added or changes its licence.
 */
import { globSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const output = 'apps/expo/src/features/settings/notices.json';
const folders = process.argv.slice(2);
if (!folders.length) throw new Error('Pass the folders of the exports with source maps.');

const found = new Set();
for (const folder of folders)
  for (const file of globSync('**/*.map', { cwd: folder }))
    for (const source of JSON.parse(readFileSync(path.join(folder, file), 'utf8')).sources) {
      const at = source.lastIndexOf('node_modules/');
      if (at < 0) continue;
      const rest = source.slice(at + 'node_modules/'.length).split('/');
      const name = rest[0].startsWith('@') ? rest.slice(0, 2).join('/') : rest[0];
      // Nested copies of a package keep their own place, because their licence may differ.
      found.add(source.slice(source.indexOf('node_modules/'), at) + 'node_modules/' + name);
    }

const licenceFile = /^(licen[cs]e|copying|unlicense|notice)([._-].*)?$/i;
/** Named by what it says: many packages leave out the title, or write it in their own way. */
const kinds = [
  ['MIT', /permission is hereby granted, free of charge, to any person obtaining a copy of this software/i],
  ['SIL Open Font License 1.1', /sil open font license/i],
  ['Apache License 2.0', /apache license version 2\.0/i],
  ['Unicode License v3', /unicode license v3/i],
  ['BSD de 3 cláusulas', /redistribution and use.+be used to endorse/i],
  ['BSD de 2 cláusulas', /redistribution and use/i],
  ['ISC', /permission to use, copy, modify,.+provided that the above/i],
  ['0BSD', /permission to use, copy, modify/i],
];
const texts = new Map(), packages = new Map(), missing = [];
const keep = (text) => {
  const flat = (value) => value.replace(/\s+/g, ' ').trim(), whole = flat(text);
  // Some carry a second one for a piece they took. The first is their own.
  const kind = kinds.filter(([, says]) => says.test(whole)).sort(([, a], [, b]) => whole.search(a) - whole.search(b))[0]?.[0];
  if (!kind) throw new Error(`Licencia sin reconocer:\n${text.slice(0, 400)}`);
  // The same licence with another title or other line breaks is the same licence.
  const body = text.replace(/\r/g, '').replace(/^\s*#?\s*(the )?(mit|isc|bsd)[\w -]*licen[cs]e( \([\w -]+\))?\s*\n/i, '').replace(/\n{3,}/g, '\n\n').trim();
  const key = flat(body);
  if (!texts.has(key)) texts.set(key, { id: texts.size, kind, text: body });
  return texts.get(key).id;
};
/** Who holds the rights changes in each package, so it goes apart from the text that repeats. */
const split = (text) => {
  const lines = text.replace(/\r/g, '').split('\n');
  const own = lines.filter((line) => /^\s*(?:\*\s*)?(?:portions\s+)?copyright\b.*(?:\d{4}|\(c\)|©)/i.test(line));
  return { copyright: own.map((line) => line.trim().replace(/^\*\s*/, '')), text: lines.filter((line) => !own.includes(line)).join('\n') };
};
const add = (name, version, licence, files, home) => {
  const parts = files.map((file) => split(readFileSync(file, 'utf8')));
  if (!parts.length) missing.push(`${name}@${version} (${licence})`);
  packages.set(`${name}@${version}`, {
    name, version, licence,
    copyright: [...new Set(parts.flatMap((part) => part.copyright))],
    texts: [...new Set(parts.map((part) => keep(part.text)))],
    // Without a text of its own, whoever reads this needs somewhere to look.
    ...(!parts.length && home && { home }),
  });
};
for (const folder of [...found].sort()) {
  const { name, version, license, licenses, repository, homepage } = JSON.parse(readFileSync(path.join(folder, 'package.json'), 'utf8'));
  const licence = typeof license === 'string' ? license : (license?.type ?? licenses?.map((item) => item.type).join(' OR '));
  if (!licence) throw new Error(`${name}@${version} no declara licencia.`);
  const address = (typeof repository === 'string' ? repository : repository?.url)?.replace(/^git\+/, '').replace(/^ssh:\/\/git@/, 'https://').replace(/^github:/, 'https://github.com/').replace(/\.git$/, '');
  add(name, version, licence, readdirSync(folder).filter((file) => licenceFile.test(file)).map((file) => path.join(folder, file)), address ?? homepage);
}
// Data copied into the code instead of installed.
add('Unicode CLDR (nombres de los emojis)', '', 'Unicode-3.0', ['LICENSES/Unicode-3.0.txt']);

const list = [...packages.values()].sort((a, b) => a.name.localeCompare(b.name));
writeFileSync(output, JSON.stringify({ packages: list, texts: [...texts.values()].map(({ kind, text }) => ({ kind, text })) }) + '\n');
console.log(`${list.length} paquetes y ${texts.size} textos en ${output}.`);
if (missing.length) console.log(`Sin fichero de licencia propio: ${missing.join(', ')}`);
