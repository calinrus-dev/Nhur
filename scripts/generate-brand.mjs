// Deterministic exports of the editorial Nhur mark, also rendered by Brand.tsx.
import { mkdir, writeFile } from "node:fs/promises";
import { Buffer } from "node:buffer";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
const destination = new URL("../apps/expo/assets/brand/", import.meta.url);
await mkdir(destination, { recursive: true });
const shape = (ink) =>
  `<path d="M4 27V5h7l10 15V5h7v22h-7L11 12v15H4Z" fill="${ink}"/><path d="M4 5h7l17 22h-7L4 5Z" fill="#151616" stroke="${ink}" stroke-width="1.3"/>`;
const svg = (body) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 32 32">${body}</svg>`;
const mark = svg(shape("#EEECE5"));
const icon = svg(
  '<rect width="32" height="32" fill="#151616"/>' +
    `<g transform="translate(4 4) scale(.75)">${shape("#EEECE5")}</g>`,
);
const adaptive = svg(
  `<g transform="translate(6.4 6.4) scale(.6)">${shape("#EEECE5")}</g>`,
);
const monochrome = svg(
  '<g transform="translate(6.4 6.4) scale(.6)"><path d="M4 27V5h7l10 15V5h7v22h-7L11 12v15H4Z" fill="white"/></g>',
);
// Android paints the notices with a single colour, so only the outline counts.
const notice = svg('<path d="M4 27V5h7l10 15V5h7v22h-7L11 12v15H4Z" fill="white"/>');
await writeFile(new URL("nhur-mark.svg", destination), mark);
await writeFile(new URL("nhur-icon.svg", destination), icon);
for (const [filename, source, size] of [
  ["nhur-icon.png", icon, 1024],
  ["nhur-adaptive.png", adaptive, 1024],
  ["nhur-monochrome.png", monochrome, 1024],
  ["nhur-splash.png", mark, 512],
  ["nhur-favicon.png", icon, 64],
  ["nhur-notice.png", notice, 96],
]) {
  const raster = sharp(Buffer.from(source)).resize(size, size);
  if (filename === "nhur-icon.png" || filename === "nhur-favicon.png")
    raster.removeAlpha();
  await raster.png().toFile(fileURLToPath(new URL(filename, destination)));
}
console.log(
  "Editorial Nhur icon, adaptive foreground, monochrome, splash, favicon and notice exported.",
);
