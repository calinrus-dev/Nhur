import type { Block, BlockType } from "@nhur/domain/entities/block";
import { galleryImages, isGallery } from "./layouts";
import { isWebAddress, joinRich, textSegments, videoEmbed, type RichSlice, type TextMark } from "./rich-text";
import { cellTags, TABLE_COLUMNS, TABLE_ROWS } from "./widgets";

/** Block without identity, as it comes out of a text from somewhere else. */
export interface LooseBlock { type: BlockType; props: Record<string, unknown> }
type Format = Omit<TextMark, "start" | "end">;

const plain = (content: string): RichSlice => ({ content, marks: [] });
const formatted = ({ content, marks }: RichSlice, format: Format): RichSlice =>
  content ? { content, marks: [...marks, { start: 0, end: content.length, ...format }] } : { content, marks };
const TEXT_LIMIT = 12_000, ITEM_LIMIT = 50;
const cut = ({ content, marks }: RichSlice, limit: number): RichSlice => ({
  content: content.slice(0, limit),
  marks: marks.filter((mark) => mark.end <= limit).slice(0, 200),
});
const textBlock = (slice: RichSlice, props: Record<string, unknown> = {}): LooseBlock => {
  const { content, marks } = cut(slice, TEXT_LIMIT);
  return { type: "text", props: { content, ...(marks.length ? { marks } : {}), ...props } };
};
const listBlocks = (items: RichSlice[], ordered: boolean): LooseBlock[] =>
  Array.from({ length: Math.ceil(items.length / ITEM_LIMIT) }, (_, page) => {
    const lines = items.slice(page * ITEM_LIMIT, (page + 1) * ITEM_LIMIT).map((item) => cut(item, 500));
    return {
      type: "list",
      props: { items: lines.map((line) => line.content), ordered, ...(lines.some((line) => line.marks.length) ? { itemMarks: lines.map((line) => line.marks) } : {}) },
    };
  });
const checkBlocks = (items: { text: RichSlice; done: boolean }[]): LooseBlock[] =>
  Array.from({ length: Math.ceil(items.length / ITEM_LIMIT) }, (_, page) => ({
    type: "checklist",
    props: {
      items: items.slice(page * ITEM_LIMIT, (page + 1) * ITEM_LIMIT).map(({ text, done }, index) => {
        const { content, marks } = cut(text, 240);
        return { id: String(index), text: content, done, ...(marks.length ? { marks } : {}) };
      }),
    },
  }));
function tableBlock(rows: string[][], header: boolean): LooseBlock[] {
  const width = Math.min(TABLE_COLUMNS, Math.max(...rows.map((row) => row.length)));
  return width > 0 ? [{
    type: "table",
    props: { rows: rows.slice(0, TABLE_ROWS).map((row) => Array.from({ length: width }, (_, index) => (row[index] ?? "").slice(0, 500))), header, sortable: true },
  }] : [];
}

// ── Markdown ────────────────────────────────────────────────────────────────
const inline =
  /`([^`\n]+)`|\[([^\]\n]+)\]\((https?:\/\/[^\s)]+)\)|(?:\*\*|__)(?=\S)([^\n]+?)(?:\*\*|__)|~~(?=\S)([^\n]+?)~~|(?<![\p{L}\p{N}*])\*(?=[^\s*])([^*\n]+)\*|(?<![\p{L}\p{N}_])_(?=[^\s_])([^_\n]+)_(?![\p{L}\p{N}_])/u;
const unescaped = (text: string) => text.replace(/\\([\\`*_~[\]#>.-])/g, "$1");
export function inlineMarkdown(source: string): RichSlice {
  let rest = source, result = plain("");
  for (;;) {
    const match = inline.exec(rest);
    if (!match) return joinRich(result, plain(unescaped(rest)));
    const [whole, code, label, address, bold, strike, star, low] = match;
    const secure = address?.replace(/^http:/, "https:");
    const piece =
      code !== undefined ? formatted(plain(code), { code: true })
      : label !== undefined ? formatted(inlineMarkdown(label), isWebAddress(secure) ? { link: secure } : { underline: true })
      : bold !== undefined ? formatted(inlineMarkdown(bold), { bold: true })
      : strike !== undefined ? formatted(inlineMarkdown(strike), { strike: true })
      : formatted(inlineMarkdown(star ?? low), { italic: true });
    result = joinRich(joinRich(result, plain(unescaped(rest.slice(0, match.index)))), piece);
    rest = rest.slice(match.index + whole.length);
  }
}
const typedMarks: [RegExp, (match: RegExpExecArray) => Format][] = [
  [/\*\*([^*\s](?:[^*\n]*[^*\s])?)\*\*$/, () => ({ bold: true })],
  [/~~([^~\s](?:[^~\n]*[^~\s])?)~~$/, () => ({ strike: true })],
  [/`([^`\n]+)`$/, () => ({ code: true })],
  [/(?<![\p{L}\p{N}*])\*([^*\s](?:[^*\n]*[^*\s])?)\*$/u, () => ({ italic: true })],
  [/(?<![\p{L}\p{N}_])_([^_\s](?:[^_\n]*[^_\s])?)_$/u, () => ({ italic: true })],
  [/\[([^\]\n]+)\]\((https:\/\/[^\s)]+)\)$/, (match) => ({ link: match[2] })],
];
/** Format closed by the last letter written, such as the second `**`. Gives the place it takes and what goes there. */
export function typedFormat(before: string): { start: number; text: string; format: Format } | null {
  for (const [pattern, format] of typedMarks) {
    const match = pattern.exec(before);
    if (match) return { start: match.index, text: match[1], format: format(match) };
  }
  return null;
}

const cells = (line: string) => line.trim().replace(/^\||\|$/g, "").split("|").map((cell) => inlineMarkdown(cell.trim()).content);
const rules = {
  fence: /^\s*(```|~~~)\s*([\w+#.-]*)/, heading: /^(#{1,6})\s+(.*)$/, rule: /^\s*([-*_])(?:\s*\1){2,}\s*$/, quote: /^\s*>\s?(.*)$/,
  check: /^\s*(?:[-*+]\s+)?\[([ xX]?)\]\s+(.*)$/, bullet: /^\s*[-*+•]\s+(.*)$/, number: /^\s*\d{1,3}[.)]\s+(.*)$/,
  picture: /^!\[([^\]\n]*)\]\((https:\/\/[^\s)]+)\)$/, divider: /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/,
};
/** Text with Markdown. Without any, each paragraph is a block. */
export function markdownToBlocks(source: string): LooseBlock[] {
  const lines = source.replace(/\r\n?/g, "\n").split("\n"), blocks: LooseBlock[] = [];
  let paragraph: string[] = [];
  const flush = () => {
    const text = paragraph.join("\n").trim();
    paragraph = [];
    if (text) blocks.push(textBlock(inlineMarkdown(text)));
  };
  /** Takes every line from `at` that follows the pattern. */
  const run = (at: number, pattern: RegExp, except?: RegExp) => {
    const found: RegExpExecArray[] = [];
    for (let index = at; index < lines.length; index++) {
      const match = except?.test(lines[index]) ? null : pattern.exec(lines[index]);
      if (!match) break;
      found.push(match);
    }
    return found;
  };
  for (let at = 0; at < lines.length; at++) {
    const line = lines[at], trimmed = line.trim();
    if (!trimmed) {
      flush();
      continue;
    }
    const fence = rules.fence.exec(line);
    if (fence) {
      flush();
      let end = at + 1;
      while (end < lines.length && !lines[end].trim().startsWith(fence[1])) end++;
      blocks.push({ type: "code", props: { content: lines.slice(at + 1, end).join("\n").slice(0, TEXT_LIMIT), ...(fence[2] ? { language: fence[2].slice(0, 24) } : {}) } });
      at = end;
      continue;
    }
    if (rules.rule.test(line)) {
      flush();
      blocks.push({ type: "separator", props: {} });
      continue;
    }
    const heading = rules.heading.exec(line);
    if (heading) {
      flush();
      blocks.push(textBlock(inlineMarkdown(heading[2].replace(/\s#+$/, "")), { textStyle: heading[1].length === 1 ? "section" : "subsection" }));
      continue;
    }
    const picture = rules.picture.exec(trimmed);
    if (picture) {
      flush();
      blocks.push({ type: "image", props: { url: picture[2], alt: picture[1] } });
      continue;
    }
    if (!/\s/.test(trimmed) && videoEmbed(trimmed)) {
      flush();
      blocks.push({ type: "video", props: { url: trimmed } });
      continue;
    }
    if (trimmed.includes("|") && rules.divider.test(lines[at + 1] ?? "") && lines[at + 1].includes("-")) {
      flush();
      let end = at + 2;
      while (end < lines.length && lines[end].includes("|")) end++;
      blocks.push(...tableBlock([cells(line), ...lines.slice(at + 2, end).map(cells)], true));
      at = end - 1;
      continue;
    }
    const checks = run(at, rules.check);
    if (checks.length) {
      flush();
      blocks.push(...checkBlocks(checks.map((match) => ({ text: inlineMarkdown(match[2]), done: match[1].toLowerCase() === "x" }))));
      at += checks.length - 1;
      continue;
    }
    const bullets = run(at, rules.bullet, rules.check), numbers = bullets.length ? [] : run(at, rules.number);
    if (bullets.length || numbers.length) {
      flush();
      const items = bullets.length ? bullets : numbers;
      blocks.push(...listBlocks(items.map((match) => inlineMarkdown(match[1])), !bullets.length));
      at += items.length - 1;
      continue;
    }
    const quotes = run(at, rules.quote);
    if (quotes.length) {
      flush();
      blocks.push({ type: "quote", props: { text: inlineMarkdown(quotes.map((match) => match[1]).join("\n").trim()).content.slice(0, 2000), author: "" } });
      at += quotes.length - 1;
      continue;
    }
    paragraph.push(line);
  }
  flush();
  return blocks;
}

// ── HTML ────────────────────────────────────────────────────────────────────
const named: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", hellip: "…", mdash: "—", ndash: "–", laquo: "«", raquo: "»", bull: "•" };
const decoded = (text: string) =>
  text.replace(/&(#x[\da-f]{1,6}|#\d{1,7}|[a-z]{2,8});/gi, (whole, code: string) => {
    if (code[0] !== "#") return named[code.toLowerCase()] ?? whole;
    const point = code[1].toLowerCase() === "x" ? parseInt(code.slice(2), 16) : Number(code.slice(1));
    return point > 0 && point <= 0x10ffff ? String.fromCodePoint(point) : "";
  });
const attribute = (attributes: string, name: string) => {
  const match = new RegExp(`(?:^|\\s)${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, "i").exec(attributes);
  return match ? decoded(match[1] ?? match[2] ?? match[3]) : "";
};
const inlineTags: Record<string, Format> = {
  b: { bold: true }, strong: { bold: true }, i: { italic: true }, em: { italic: true }, u: { underline: true }, ins: { underline: true },
  s: { strike: true }, del: { strike: true }, strike: { strike: true }, code: { code: true }, kbd: { code: true }, span: {}, a: {}, font: {},
};
/** Word processors write their formats in `style`, sometimes against the tag that carries it. */
function styleOf(tag: string, attributes: string): Format {
  const css = attribute(attributes, "style").toLowerCase(), format = { ...inlineTags[tag] };
  const weight = /font-weight:\s*(\w+)/.exec(css)?.[1];
  if (weight) format.bold = weight === "bold" || Number(weight) >= 600;
  if (/font-style:\s*italic/.test(css)) format.italic = true;
  if (/text-decoration[^;]*line-through/.test(css)) format.strike = true;
  if (tag === "a") {
    const address = attribute(attributes, "href").replace(/^http:/, "https:");
    if (isWebAddress(address)) format.link = address;
  } else if (/text-decoration[^;]*underline/.test(css)) format.underline = true;
  return format;
}
const breaks = new Set(["p", "div", "section", "article", "header", "footer", "main", "aside", "figure", "figcaption", "dl", "dt", "dd", "address"]);
const silent = new Set(["script", "style", "head", "title", "template", "svg", "noscript"]);
const token = /<!--[\s\S]*?-->|<(\/?)([a-z][\w:-]*)((?:"[^"]*"|'[^']*'|[^'">])*)>|([^<]+|<)/gi;

/** Reads what other applications put on the clipboard, without a browser. */
export function htmlToBlocks(html: string): LooseBlock[] {
  const blocks: LooseBlock[] = [], open: { tag: string; format: Format }[] = [];
  let text = plain(""), heading = 0, quote = 0, pre = 0, depth = 0, muted = "";
  let list: { ordered: boolean; items: { text: RichSlice; done?: boolean }[] } | null = null, tick: boolean | undefined;
  let rows: string[][] | null = null, header = false;
  const take = () => {
    const { content, marks } = text, lead = content.length - content.trimStart().length;
    text = plain("");
    const trimmed = content.trim();
    return {
      content: trimmed,
      marks: marks.map((mark) => ({ ...mark, start: Math.max(0, mark.start - lead), end: Math.min(trimmed.length, mark.end - lead) })).filter((mark) => mark.start < mark.end),
    };
  };
  const flush = () => {
    // Inside a cell the lines stay together until it closes.
    if (rows) {
      if (text.content && !text.content.endsWith("\n")) text = joinRich(text, plain("\n"));
      return;
    }
    if (pre) return;
    const slice = take();
    if (!slice.content) return;
    if (list) list.items.push({ text: slice, done: tick });
    else if (quote) {
      const last = blocks.at(-1);
      if (last?.type === "quote" && quote > 1) last.props.text = `${String(last.props.text)}\n${slice.content}`.slice(0, 2000);
      else blocks.push({ type: "quote", props: { text: slice.content.slice(0, 2000), author: "" } });
      quote = 2;
    } else blocks.push(textBlock(slice, heading ? { textStyle: heading === 1 ? "section" : "subsection" } : {}));
    tick = undefined;
  };
  const closeList = () => {
    if (!list) return;
    const { items, ordered } = list;
    list = null;
    if (!items.length) return;
    if (items.every((item) => item.done !== undefined)) blocks.push(...checkBlocks(items.map((item) => ({ text: item.text, done: !!item.done }))));
    else blocks.push(...listBlocks(items.map((item) => item.text), ordered));
  };
  for (const [, slash, name = "", attributes = "", words] of html.matchAll(token)) {
    const tag = name.toLowerCase(), closing = slash === "/";
    if (muted) {
      if (closing && tag === muted) muted = "";
      continue;
    }
    if (words !== undefined) {
      const raw = decoded(words);
      const value = pre ? raw : raw.replace(/\s+/g, " ");
      const start = !pre && (!text.content || /\s$/.test(text.content)) ? value.trimStart() : value;
      const format = pre ? {} : Object.assign({}, ...open.map((item) => item.format)) as Format;
      const used = Object.fromEntries(Object.entries(format).filter(([key, set]) => set && !(heading && key === "bold"))) as Format;
      text = joinRich(text, Object.keys(used).length && start.trim() ? formatted(plain(start), used) : plain(start));
      continue;
    }
    if (!tag) continue;
    if (silent.has(tag)) {
      if (!closing && !attributes.endsWith("/")) muted = tag;
    } else if (Object.hasOwn(inlineTags, tag)) {
      if (!closing) open.push({ tag, format: styleOf(tag, attributes) });
      else {
        const at = open.findLastIndex((item) => item.tag === tag);
        if (at >= 0) open.splice(at, 1);
      }
    } else if (tag === "br") text = joinRich(text, plain("\n"));
    else if (tag === "hr") {
      flush();
      if (!list && !rows) blocks.push({ type: "separator", props: {} });
    } else if (tag === "img") {
      const url = attribute(attributes, "src");
      if (isWebAddress(url) && url.length <= 500 && !rows && !list) {
        flush();
        blocks.push({ type: "image", props: { url, alt: attribute(attributes, "alt").slice(0, 500) } });
      }
    } else if (tag === "input" && /checkbox/i.test(attributes)) tick = /(^|\s)checked/i.test(attributes);
    else if (/^h[1-6]$/.test(tag)) {
      flush();
      heading = closing ? 0 : Number(tag[1]);
    } else if (tag === "blockquote") {
      flush();
      quote = closing ? 0 : 1;
    } else if (tag === "pre") {
      if (!closing) flush();
      pre = closing ? 0 : 1;
      if (closing) {
        const { content } = text;
        text = plain("");
        if (content.trim()) blocks.push({ type: "code", props: { content: content.replace(/^\n|\n$/g, "").slice(0, TEXT_LIMIT) } });
      }
    } else if (tag === "ul" || tag === "ol") {
      flush();
      depth = Math.max(0, depth + (closing ? -1 : 1));
      if (!closing && !list && !rows) list = { ordered: tag === "ol", items: [] };
      if (closing && !depth) closeList();
    } else if (tag === "li") {
      flush();
      if (!closing && /data-checked|aria-checked/i.test(attributes)) tick = /checked="?true/i.test(attributes);
    } else if (tag === "table") {
      if (!closing) {
        flush();
        rows = [];
        header = false;
      } else if (rows) {
        const found: string[][] = rows;
        rows = null;
        if (found.length) blocks.push(...tableBlock(found, header));
      }
    } else if (tag === "tr" && rows) {
      if (!closing) rows.push([]);
    } else if ((tag === "td" || tag === "th") && rows) {
      if (closing) (rows.at(-1) ?? rows[rows.push([]) - 1]).push(take().content);
      else {
        text = plain("");
        if (tag === "th" && rows.length <= 1) header = true;
      }
    } else if (breaks.has(tag)) flush();
  }
  pre = 0;
  rows = null;
  flush();
  closeList();
  return blocks;
}

// ── Copy ────────────────────────────────────────────────────────────────────
const richMarkdown = (content: string, marks: TextMark[]) =>
  textSegments(content, marks).map(({ text, bold, italic, strike, code, link }) => {
    if (!text.trim()) return text;
    let result = code ? `\`${text}\`` : text;
    if (italic) result = `*${result}*`;
    if (bold) result = `**${result}**`;
    if (strike) result = `~~${result}~~`;
    return link ? `[${result}](${link})` : result;
  }).join("");
/** What is copied for other applications. */
export function blocksToMarkdown(blocks: readonly Block[]): string {
  return blocks.map((block): string => {
    const { type, props, children } = block;
    const content = String(props.content ?? ""), marks = Array.isArray(props.marks) ? (props.marks as TextMark[]) : [];
    switch (type) {
      case "text": return (props.textStyle === "section" ? "# " : props.textStyle === "subsection" ? "## " : "") + richMarkdown(content, marks);
      case "callout": return `> ${richMarkdown(content, marks).replace(/\n/g, "\n> ")}`;
      case "quote": return `> ${String(props.text).replace(/\n/g, "\n> ")}${props.author ? `\n> — ${String(props.author)}` : ""}`;
      case "code": return `\`\`\`${String(props.language ?? "")}\n${content}\n\`\`\``;
      case "separator": return "---";
      case "list": return (props.items as string[]).map((item, index) => `${props.ordered ? `${index + 1}.` : "-"} ${richMarkdown(item, (props.itemMarks as TextMark[][] | undefined)?.[index] ?? [])}`).join("\n");
      case "checklist": return (props.items as { text: string; done?: boolean; marks?: TextMark[] }[]).map((item) => `- [${item.done ? "x" : " "}] ${richMarkdown(item.text, item.marks ?? [])}`).join("\n");
      case "table": {
        const [first, ...rest] = (props.rows as string[][]).map((row) => `| ${row.map((cell) => cellTags(cell).length ? cell.replace(/\n/g, " ") : " ").join(" | ")} |`);
        return [first, `|${" --- |".repeat((props.rows as string[][])[0].length)}`, ...rest].join("\n");
      }
      case "image": return isWebAddress(props.url) ? `![${String(props.alt ?? "")}](${props.url})` : String(props.caption || props.alt || "");
      case "link": case "file": case "video": return isWebAddress(props.url) ? (props.label ? `[${String(props.label)}](${props.url})` : props.url) : String(props.label ?? "");
      case "poll": return [String(props.question), ...(props.options as string[]).map((option) => `- ${option}`)].join("\n");
      case "container":
        if (isGallery(block)) return galleryImages(block).map((image) => image.caption).filter(Boolean).join("\n");
        return [props.title, props.label].filter((words) => typeof words === "string" && words).concat(children.length ? blocksToMarkdown(children) : []).join("\n\n");
      default: return "";
    }
  }).filter(Boolean).join("\n\n");
}
