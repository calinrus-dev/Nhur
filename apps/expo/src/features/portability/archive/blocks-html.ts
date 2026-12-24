import {
  columnTotal, entryColumnCount, galleryImages, isEntryInk, isGallery, isSpoiler, tableColumns, textSegments, textToBlocks, videoEmbed, widgetOf, type TextMark,
} from "@nhur/blocks";
import { readQuestion, type Block } from "@nhur/domain";
import { esc, inkOf, outside, warned, webAddress } from "./html";

export interface FileInCopy { path: string; mime: string }
/** What a page needs to draw its files. `up` goes from the page to the root of the copy. */
export interface PageFiles { up: string; find: (ref: unknown) => FileInCopy | null }

const text = (value: unknown) => (typeof value === "string" ? value : "");
export function pictureHtml(files: PageFiles, ref: unknown, alt = "", kind = ""): string {
  const file = files.find(ref);
  if (file) return `<img${kind ? ` class="${kind}"` : ""} src="${files.up}${file.path}" alt="${esc(alt)}" loading="lazy">`;
  // Nothing is asked from the internet, not even a picture.
  return webAddress(ref) ? `<p class="dato">${outside(ref, "Imagen en otra web")}</p>` : "";
}
export function fileHtml(files: PageFiles, ref: unknown, name: string, mime = ""): string {
  const file = files.find(ref), label = esc(name || "Archivo");
  if (!file) return `<p class="dato">${label} (no está en la copia)</p>`;
  const type = file.mime || mime, src = files.up + file.path;
  if (type.startsWith("image/")) return `<figure><img src="${src}" alt="${label}" loading="lazy"></figure>`;
  if (type.startsWith("audio/")) return `<figure><audio controls preload="none" src="${src}"></audio><figcaption>${label}</figcaption></figure>`;
  return `<p><a href="${src}" download="${label}">${label}</a></p>`;
}
function rich(content: string, marks: unknown, props: Record<string, unknown> = {}): string {
  const html = textSegments(content, (Array.isArray(marks) ? marks : []) as TextMark[]).map((part) => {
    let piece = esc(part.text).replace(/\n/g, "<br>");
    if (part.code) piece = `<code>${piece}</code>`;
    if (part.bold) piece = `<strong>${piece}</strong>`;
    if (part.italic) piece = `<em>${piece}</em>`;
    if (part.underline) piece = `<u>${piece}</u>`;
    if (part.strike) piece = `<s>${piece}</s>`;
    if (isEntryInk(part.color)) piece = `<span${inkOf(part.color)}>${piece}</span>`;
    return part.link ? outside(part.link, piece) : piece;
  }).join("");
  const whole = (on: unknown, tag: string, inner: string) => (on === true ? `<${tag}>${inner}</${tag}>` : inner);
  return whole(props.bold, "strong", whole(props.italic, "em", whole(props.underline, "u", whole(props.strike, "s", html))));
}
export function blocksHtml(blocks: readonly Block[], files: PageFiles, votes: Record<string, number[]> = {}): string {
  const draw = (list: readonly Block[]): string => list.map(one).join("\n");
  const one = (block: Block): string => {
    const { type, props, children } = block;
    switch (type) {
      case "text": {
        const inner = rich(text(props.content), props.marks, props);
        const align = ["center", "right", "justify"].find((side) => side === props.align);
        const style = [isEntryInk(props.color) && `color:${props.color}`, align && `text-align:${align}`].filter(Boolean).join(";");
        const tag = props.textStyle === "section" ? "h2" : props.textStyle === "subsection" ? "h3" : "p";
        return `<${tag}${style ? ` style="${style}"` : ""}>${inner}</${tag}>`;
      }
      case "callout": return `<div class="caja">${rich(text(props.content), props.marks, props)}</div>`;
      case "quote": return `<blockquote>${esc(props.text).replace(/\n/g, "<br>")}${props.author ? `<br><span class="dato">— ${esc(props.author)}</span>` : ""}</blockquote>`;
      case "code": return `<pre><code>${esc(props.content)}</code></pre>`;
      case "separator":
      case "divider": return "<hr>";
      case "image": {
        const picture = pictureHtml(files, props.url || (props.localMediaId ? `local:${text(props.localMediaId)}` : ""), text(props.alt));
        return picture && warned(props.rating, `<figure>${picture}${props.caption ? `<figcaption>${esc(props.caption)}</figcaption>` : ""}</figure>`);
      }
      case "video": return `<p>${outside(videoEmbed(text(props.url))?.url, "Ver el vídeo en su web")}</p>`;
      case "file": return webAddress(props.url) ? `<p>${outside(props.url, esc(props.label || "Archivo"))}</p>` : fileHtml(files, props.url, text(props.label), text(props.mime));
      case "link": return `<div class="caja">${outside(props.url, `<b>${esc(props.label || props.url)}</b>`)}${props.description ? `<div class="dato">${esc(props.description)}</div>` : ""}</div>`;
      case "list": {
        const tag = props.ordered ? "ol" : "ul", marks = Array.isArray(props.itemMarks) ? props.itemMarks : [];
        return `<${tag}>${(props.items as string[]).map((item, index) => `<li>${rich(item, marks[index])}</li>`).join("")}</${tag}>`;
      }
      case "checklist":
        return `<ul>${(props.items as { text: string; done?: boolean; marks?: TextMark[] }[]).map((item) => `<li>${item.done ? "☑" : "☐"} ${rich(item.text, item.marks)}</li>`).join("")}</ul>`;
      case "table": {
        const rows = props.rows as string[][], head = props.header === true, data = head ? rows.slice(1) : rows;
        const totals = tableColumns(props).map((column, index) => columnTotal(data, index, column));
        const row = (cells: readonly (string | null)[], tag: string) => `<tr>${cells.map((cell) => `<${tag}>${esc(cell)}</${tag}>`).join("")}</tr>`;
        return `<table>${head ? row(rows[0], "th") : ""}${data.map((cells) => row(cells, "td")).join("")}${totals.some(Boolean) ? row(totals, "th") : ""}</table>`;
      }
      case "poll": {
        const question = readQuestion(block), counts = votes[block.id] ?? [], total = counts.reduce((sum, count) => sum + count, 0);
        return question
          ? `<div class="caja"><b>${esc(question.question)}</b><ul>${question.options.map((option, index) => `<li>${esc(option)}${question.answers.includes(index) ? " ✓" : ""}${total ? ` <span class="dato">${counts[index] ?? 0}</span>` : ""}</li>`).join("")}</ul>${question.explanation ? `<p class="dato">${esc(question.explanation)}</p>` : ""}</div>`
          : "";
      }
      case "locked": return `<div class="caja"><b>${esc(props.title)}</b>${draw(children)}</div>`;
      case "donation": return `<div class="caja">${esc(props.title)}</div>`;
      case "container": return container(block);
      default: return "";
    }
  };
  const container = (block: Block): string => {
    const { props, children } = block;
    if (isGallery(block))
      return `<div class="galeria">${galleryImages(block).map(({ source, caption, rating }) => warned(rating, `<figure>${pictureHtml(files, source, caption)}${caption ? `<figcaption>${esc(caption)}</figcaption>` : ""}</figure>`)).join("")}</div>`;
    if (isSpoiler(block)) return `<details class="caja"><summary>${esc(props.title || "Contenido oculto")}</summary>${draw(children)}</details>`;
    switch (widgetOf(block)) {
      case "toggle": return `<details class="caja" open><summary>${esc(props.title)}</summary>${draw(children)}</details>`;
      case "tabs": return children.map((pane) => `<section><h3>${esc(pane.props.title)}</h3>${draw(pane.children)}</section>`).join("");
      case "toc": return "";
      case "ref": return props.title ? `<p class="caja">${esc(props.title)}</p>` : "";
      case "dice": return `<p class="caja">🎲 ${esc([props.label, props.formula].filter(Boolean).join(" · "))}</p>`;
      case "progress": {
        const ratio = Math.round(Math.min(1, Math.max(0, Number(props.value) / Number(props.max))) * 100);
        return `<div class="caja">${esc(props.label)} <span class="dato">${esc(props.value)} de ${esc(props.max)} ${esc(props.unit)}</span><div class="barra"><i style="width:${ratio}%"></i></div></div>`;
      }
      case "countdown": return `<p class="caja">${esc(props.label)} <span class="dato">${esc(new Date(text(props.at)).toLocaleString("es-ES", { dateStyle: "long", timeStyle: "short" }))}</span></p>`;
      case "audio": return fileHtml(files, props.url, text(props.label), text(props.mime) || "audio/*");
      case "columns": return `<div class="columnas">${children.map((pane) => `<div>${draw(pane.children)}</div>`).join("")}</div>`;
      default: return entryColumnCount(block) ? `<div class="columnas">${children.map((pane) => `<div>${draw(pane.children)}</div>`).join("")}</div>` : `<div class="caja">${draw(children)}</div>`;
    }
  };
  return draw(blocks);
}
export const bodyHtml = (body: string, files: PageFiles, votes?: Record<string, number[]>) => blocksHtml(textToBlocks(body), files, votes);
