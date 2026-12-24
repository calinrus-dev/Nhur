import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, extname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const walk = (directory) => readdirSync(directory, { withFileTypes: true })
  .flatMap((entry) => entry.isDirectory()
    ? walk(resolve(directory, entry.name))
    : [resolve(directory, entry.name)]);
const files = [
  ...readdirSync(root).filter((file) => extname(file) === '.md').map((file) => resolve(root, file)),
  ...walk(resolve(root, 'docs')),
  ...walk(resolve(root, '.github')),
].filter((file) => extname(file) === '.md');
const broken = [];
for (const file of files) {
  const text = readFileSync(file, 'utf8').replace(/```[\s\S]*?```/g, '');
  for (const match of text.matchAll(/\[[^\]]*\]\(([^)]+)\)/g)) {
    const target = match[1].replace(/^<|>$/g, '').split(/[?#]/)[0];
    if (!target || /^[a-z][a-z0-9+.-]*:/i.test(target)) continue;
    if (!existsSync(resolve(dirname(file), decodeURIComponent(target)))) {
      broken.push(`${file}: ${target}`);
    }
  }
}
if (broken.length) {
  console.error('Broken local documentation links:\n' + broken.join('\n'));
  process.exitCode = 1;
} else {
  console.log(`Local links checked in ${files.length} Markdown files.`);
}
