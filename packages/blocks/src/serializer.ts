import type { Block } from "@nhur/domain/entities/block";
import {
  ENTRY_BODY_LIMIT,
  ENTRY_DRAFT_BODY_LIMIT,
} from "@nhur/domain/entities/entry";
import {
  entryFonts,
  isEntryInk,
  isEntryTextStyle,
  isWebAddress,
  readRef,
  videoEmbed,
} from "./rich-text";
import { isContentRating } from "@nhur/domain/safety/rating";
import { isPictureRef } from "@nhur/domain/social/theme-spec";
import { galleryImages, isGallery, isSpoiler, validLayout } from "./layouts";
import { TABLE_COLUMNS, TABLE_ROWS, validColumns } from "./widgets";
const DOCUMENT_PREFIX = "[nhur:document:v1]\n";
const KNOWN_TYPES = new Set([
  "text",
  "container",
  "separator",
  "image",
  "button",
  "divider",
  "effect",
  "poll",
  "quote",
  "checklist",
  "list",
  "table",
  "video",
  "callout",
  "code",
  "donation",
  "locked",
  "file",
  "link",
]);
const record = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);
export const ENTRY_COLUMNS_LAYOUT = "entry-columns";
export type EntryColumnCount = 2 | 3;

function isEntryColumnCount(count: number): count is EntryColumnCount {
  return count === 2 || count === 3;
}

export function entryColumnCount(block: Block): EntryColumnCount | undefined {
  return block.type === "container" &&
    block.props.layout === ENTRY_COLUMNS_LAYOUT &&
    isEntryColumnCount(block.children.length)
    ? block.children.length
    : undefined;
}

type ValidationMode = "publish" | "draft" | "local-preview";
function validMarks(marks: unknown, content: string): boolean {
  return (
    marks === undefined ||
    (Array.isArray(marks) &&
      marks.length <= 200 &&
      marks.every(
        (m) =>
          record(m) &&
          Number.isInteger(m.start) &&
          Number.isInteger(m.end) &&
          Number(m.start) >= 0 &&
          Number(m.end) <= content.length &&
          Number(m.start) < Number(m.end) &&
          (m.color === undefined || isEntryInk(m.color)) &&
          (m.link === undefined || isWebAddress(m.link)) &&
          (m.ref === undefined || !!readRef(m.ref)) &&
          ["bold", "italic", "underline", "strike", "code"].every(
            (key) => m[key] === undefined || typeof m[key] === "boolean",
          ),
      ))
  );
}
function validTree(
  block: unknown,
  depth: number,
  budget: { remaining: number },
  ids: Set<string>,
  mode: ValidationMode = "publish",
): block is Block {
  if (
    depth > 8 ||
    --budget.remaining < 0 ||
    !record(block) ||
    typeof block.id !== "string" ||
    !block.id ||
    block.id.length > 128 ||
    ids.has(block.id) ||
    typeof block.type !== "string" ||
    !KNOWN_TYPES.has(block.type) ||
    !record(block.props) ||
    !Array.isArray(block.children)
  )
    return false;
  ids.add(block.id);
  if (
    block.type === "text" &&
    (typeof block.props.content !== "string" ||
      block.props.content.length > 12000)
  )
    return false;
  const p = block.props;
  const draft = mode === "draft";
  if (!validLayout({ type: block.type, props: p, children: block.children }, draft)) return false;
  if (
    draft &&
    typeof p.content === "string" &&
    Array.isArray(p.marks) &&
    p.marks.length <= 200
  ) {
    const length = p.content.length;
    p.marks = p.marks.flatMap((mark: unknown) => {
      if (
        !record(mark) ||
        !Number.isInteger(mark.start) ||
        !Number.isInteger(mark.end)
      )
        return [mark];
      const start = Math.max(0, Math.min(length, Number(mark.start)));
      const end = Math.max(0, Math.min(length, Number(mark.end)));
      return start < end ? [{ ...mark, start, end }] : [];
    });
  }
  if (
    block.type === "locked" &&
    (typeof p.title !== "string" ||
      p.title.length > 120 ||
      !Number.isSafeInteger(p.price) ||
      Number(p.price) < 1 ||
      Number(p.price) > 100000 ||
      block.children.length !== 1 ||
      !record(block.children[0]) ||
      !["text", "image", "video", "file", "link"].includes(
        String(block.children[0].type),
      ))
  )
    return false;
  if (
    ["file", "link"].includes(block.type) &&
    (typeof p.label !== "string" || p.label.length > 240)
  )
    return false;
  if (
    block.type === "donation" &&
    (typeof p.title !== "string" ||
      p.title.length > 120 ||
      !Number.isInteger(p.goal) ||
      Number(p.goal) < 1 ||
      Number(p.goal) > 100000)
  )
    return false;
  if (
    p.align !== undefined &&
    !["left", "center", "right", "justify"].includes(String(p.align))
  )
    return false;
  if (
    p.fontSize !== undefined &&
    (!Number.isFinite(p.fontSize) ||
      Number(p.fontSize) < 12 ||
      Number(p.fontSize) > 48)
  )
    return false;
  if (p.textStyle !== undefined && !isEntryTextStyle(p.textStyle)) return false;
  if (p.font !== undefined && !entryFonts.some((font) => font === p.font))
    return false;
  if (["color", "backgroundColor", "borderColor"].some(
    (key) => p[key] !== undefined && !isEntryInk(p[key]),
  )) return false;
  if (
    ["bold", "italic", "underline", "strike", "header", "ordered"].some(
      (key) => p[key] !== undefined && typeof p[key] !== "boolean",
    )
  )
    return false;
  if (!validMarks(p.marks, String(p.content ?? ""))) return false;
  if (
    block.type === "list" &&
    (!Array.isArray(p.items) ||
      p.items.length < 1 ||
      p.items.length > 50 ||
      !p.items.every((it) => typeof it === "string" && it.length <= 500) ||
      (p.itemMarks !== undefined &&
        (!Array.isArray(p.itemMarks) ||
          p.itemMarks.length > p.items.length ||
          !p.itemMarks.every((marks, index) => validMarks(marks, (p.items as string[])[index])))))
  )
    return false;
  if (
    block.type === "table" &&
    ((p.sortable !== undefined && typeof p.sortable !== "boolean") ||
      !validColumns(p.columns) ||
      !Array.isArray(p.rows) ||
      p.rows.length < 1 ||
      p.rows.length > TABLE_ROWS ||
      !p.rows.every(
        (row) =>
          Array.isArray(row) &&
          row.length >= 1 &&
          row.length <= TABLE_COLUMNS &&
          row.length === (p.rows as unknown[][])[0].length &&
          row.every((cell) => typeof cell === "string" && cell.length <= 500),
      ))
  )
    return false;
  if (
    ["callout", "code"].includes(block.type) &&
    (typeof p.content !== "string" || p.content.length > 12000)
  )
    return false;
  if (
    block.type === "video" &&
    (typeof p.url !== "string" ||
      p.url.length > 2048 ||
      (!draft && !videoEmbed(p.url)))
  )
    return false;
  const localImage = block.type === "image" && p.localMediaId !== undefined;
  if (block.type === "image") {
    if (
      (p.width !== undefined &&
        (!Number.isInteger(Number(p.width)) ||
          Number(p.width) < 25 ||
          Number(p.width) > 100)) ||
      (p.ratio !== undefined &&
        ![0.75, 1, 1.5, 1.7778].includes(Number(p.ratio))) ||
      (p.alt !== undefined &&
        (typeof p.alt !== "string" || p.alt.length > 500)) ||
      (p.caption !== undefined &&
        (typeof p.caption !== "string" || p.caption.length > 500)) ||
      (p.rating !== undefined && !isContentRating(p.rating)) ||
      (p.fit !== undefined && p.fit !== "contain" && p.fit !== "cover") ||
      (localImage &&
        (mode === "publish" ||
          typeof p.localMediaId !== "string" ||
          !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(
            p.localMediaId,
          ) ||
          p.url !== ""))
    )
      return false;
  }
  if (block.type === "quote") {
    if (
      typeof block.props.text !== "string" ||
      block.props.text.length > 2000 ||
      (block.props.author !== undefined &&
        (typeof block.props.author !== "string" ||
          block.props.author.length > 80))
    )
      return false;
  }
  if (block.type === "checklist") {
    if (
      !Array.isArray(block.props.items) ||
      block.props.items.length === 0 ||
      block.props.items.length > 50 ||
      !block.props.items.every(
        (it) =>
          record(it) &&
          typeof it.text === "string" &&
          it.text.length <= 240 &&
          validMarks(it.marks, it.text) &&
          (it.done === undefined || typeof it.done === "boolean"),
      )
    )
      return false;
  }
  if (block.type === "poll") {
    if (
      typeof block.props.question !== "string" ||
      block.props.question.length > 240 ||
      !Array.isArray(block.props.options) ||
      block.props.options.length < 2 ||
      block.props.options.length > 10 ||
      !block.props.options.every(
        (opt) =>
          typeof opt === "string" &&
          (draft || opt.trim().length > 0) &&
          opt.length <= 100,
      )
    )
      return false;
  }
  const ownPicture = (block.type === "image" || block.type === "file") && typeof p.url === "string" && /^(asset|local|media):/i.test(p.url);
  if (ownPicture && !isPictureRef(p.url)) return false;
  if (!localImage && !ownPicture && ["image", "file", "link"].includes(block.type)) {
    if (typeof block.props.url !== "string" || block.props.url.length > 2048)
      return false;
    try {
      const url = new URL(block.props.url);
      if (!draft && (url.protocol !== "https:" || url.username || url.password))
        return false;
    } catch {
      if (!draft) return false;
    }
  }
  if (
    !["container", "locked"].includes(block.type) &&
    block.children.length > 0
  )
    return false;
  if (block.type === "container" && p.layout === ENTRY_COLUMNS_LAYOUT) {
    if (
      !isEntryColumnCount(block.children.length) ||
      !block.children.every((column: unknown) =>
        record(column) &&
        column.type === "container" &&
        Array.isArray(column.children) &&
        column.children.length === 2 &&
        column.children.every((field: unknown) => record(field) && field.type === "text"),
      )
    ) return false;
  }
  return block.children.every((child) =>
    validTree(child, depth + 1, budget, ids, mode),
  );
}
export function validateBlock(block: unknown): block is Block {
  return validTree(block, 0, { remaining: 200 }, new Set());
}
function validateBlockList(
  blocks: unknown,
  mode: ValidationMode,
): blocks is Block[] {
  if (!Array.isArray(blocks)) return false;
  const budget = { remaining: 200 },
    ids = new Set<string>();
  return blocks.every((block) => validTree(block, 0, budget, ids, mode));
}
export function validateBlocks(blocks: unknown): blocks is Block[] {
  return validateBlockList(blocks, "publish");
}
export function validateLocalEntryPreview(blocks: unknown): blocks is Block[] {
  return validateBlockList(blocks, "local-preview");
}

export function hasLocalEntryImages(blocks: Block[]): boolean {
  return blocks.some(
    (block) =>
      (block.type === "image" &&
        typeof block.props.localMediaId === "string") ||
      hasLocalEntryImages(block.children),
  );
}
export function serializeBlocks(blocks: Block[]): string {
  if (!validateBlocks(blocks)) throw new Error("Invalid block payload");
  const json = JSON.stringify(blocks);
  if (json.length > 100000) throw new Error("Block payload too large");
  return json;
}
export function deserializeBlocks(json: string): Block[] {
  if (json.length > 100000) throw new Error("Block payload too large");
  const parsed: unknown = JSON.parse(json);
  if (!validateBlocks(parsed)) throw new Error("Invalid block payload");
  return parsed;
}
/** Initial editor supports text paragraphs, separators, quotes, checklists and polls. */
export function textToBlocks(text: string): Block[] {
  if (text.startsWith(DOCUMENT_PREFIX)) {
    if (text.length > ENTRY_DRAFT_BODY_LIMIT) return [];
    try {
      const parsed: unknown = JSON.parse(text.slice(DOCUMENT_PREFIX.length));
      if (validateBlockList(parsed, "draft")) return parsed;
    } catch {
      /* Malformed documents are never rendered as source. */
    }
    return [];
  }
  return text
    .slice(0, ENTRY_BODY_LIMIT)
    .split(/\n\s*\n|\n(?=---\s*(?:\n|$))|(?<=---)\n/)
    .filter((p) => p.trim())
    .slice(0, 200)
    .map((part, index) => {
      const trimmed = part.trim();
      if (trimmed === "---") {
        return {
          id: "separator-" + index,
          type: "separator",
          props: {},
          children: [],
        };
      }
      const image = trimmed.match(/^!\[([^\]\n]*)\]\((https?:\/\/[^\s)]+|)\)$/);
      if (image)
        return {
          id: "image-" + index,
          type: "image",
          props: { url: image[2], alt: image[1] },
          children: [],
        };
      // Quote: starts with >
      if (trimmed === ">" || trimmed.startsWith("> ")) {
        const raw = trimmed === ">" ? "" : trimmed.slice(2).trim();
        const authorMatch = raw.match(/^(.*?)\s*—\s*(.*?)$/s);
        const quoteText = authorMatch ? authorMatch[1].trim() : raw;
        const quoteAuthor = authorMatch ? authorMatch[2].trim() : undefined;
        return {
          id: "quote-" + index,
          type: "quote",
          props: {
            text: quoteText.replace(/^["“](.*)["”]$/, "$1"),
            ...(quoteAuthor ? { author: quoteAuthor } : {}),
          },
          children: [],
        };
      }
      // Checklist: lines each starting with - [ ] or - [x]
      const lines = trimmed
        .split("\n")
        .map((l) => l.trim())
        .filter(Boolean);
      if (
        lines.length > 0 &&
        lines.every((l) => /^(\-?\s*\[[ xX]\])/.test(l))
      ) {
        const items = lines.map((l, i) => ({
          id: String(i),
          text: l.replace(/^(\-?\s*\[[ xX]\]\s*)/, "").trim(),
          done: /^(\-?\s*\[[xX]\])/.test(l),
        }));
        return {
          id: "checklist-" + index,
          type: "checklist",
          props: { items },
          children: [],
        };
      }
      // Poll: [poll: Question] followed by options or separated with |
      if (trimmed.startsWith("[poll:")) {
        const pollContent = trimmed
          .replace(/^\[poll:\s*/, "")
          .replace(/\[\/poll\]$/, "")
          .trim();
        if (pollContent.includes("|")) {
          const parts = pollContent
            .replace(/\]$/, "")
            .split("|")
            .map((s) => s.trim())
            .filter(Boolean);
          const question = parts[0];
          const options = parts.slice(1);
          if (options.length >= 2) {
            return {
              id: "poll-" + index,
              type: "poll",
              props: { question, options },
              children: [],
            };
          }
        } else {
          const pollLines = pollContent
            .split("\n")
            .map((l) => l.trim())
            .filter(Boolean);
          const question = pollLines[0]?.replace(/\]$/, "").trim() ?? "";
          const options = pollLines
            .slice(1)
            .map((l) => l.replace(/^[-*•]\s*/, "").trim());
          if (options.length >= 2) {
            return {
              id: "poll-" + index,
              type: "poll",
              props: { question, options },
              children: [],
            };
          }
        }
      }
      // Default: regular text
      return {
        id: "paragraph-" + index,
        type: "text",
        props: { content: trimmed },
        children: [],
      };
    });
}

/** Keep plain paragraphs compact and retain all fields and boundaries of structured Entries. */
export function blocksToText(blocks: Block[]): string {
  if (!blocks.length) return "";
  if (
    blocks.every(
      (block) => block.type === "text" && Object.keys(block.props).length === 1,
    )
  ) {
    const plain = blocks
      .map((block) => String(block.props.content ?? ""))
      .join("\n\n");
    if (!plain.startsWith(DOCUMENT_PREFIX)) {
      const parsed = textToBlocks(plain);
      if (
        parsed.length === blocks.length &&
        parsed.every(
          (block, index) =>
            block.type === "text" &&
            block.props.content === blocks[index].props.content,
        )
      )
        return plain;
    }
  }
  return DOCUMENT_PREFIX + JSON.stringify(blocks);
}

/** Text for search and excerpts; never expose the document wire format. */
export function entryPlainText(body: string): string {
  if (!body.startsWith(DOCUMENT_PREFIX)) return body;
  return documentText(textToBlocks(body));
}

/** The caller supplies validated, access-filtered blocks. */
export function visibleBlocksPlainText(blocks: Block[]): string {
  return documentText(blocks);
}

function documentText(blocks: Block[]): string {
  return blocks
    .filter((b) => b.type !== "effect")
    .map((b) => {
      if (b.type === "table")
        return (b.props.rows as string[][])
          .map((row) => row.join(" · "))
          .join("\n");
      if (b.type === "list") return (b.props.items as string[]).join("\n");
      if (b.type === "checklist")
        return (b.props.items as { text: string }[])
          .map((i) => i.text)
          .join("\n");
      if (b.type === "poll")
        return [b.props.question, ...(b.props.options as string[])].join(" · ");
      // The caption of a covered picture would tell what is under it.
      if (b.type === "image")
        return b.props.rating ? "Imagen" : String(b.props.caption || b.props.alt || "Imagen");
      if (b.type === "video") return "Vídeo";
      if (b.type === "locked")
        return "Contenido desbloqueable: " + String(b.props.title || "Extra");
      if (["file", "link"].includes(b.type))
        return String(b.props.label || "Enlace");
      if (b.type === "donation") return String(b.props.title || "Apoyo en LX");
      if (isGallery(b))
        return galleryImages(b).map((image) => !image.rating && image.caption).filter(Boolean).join("\n") || "Galería";
      // The index of a search would give the secret away.
      if (isSpoiler(b)) return String(b.props.title || "Contenido oculto");
      if (b.type === "container")
        return [b.props.title, b.props.label].filter((words) => typeof words === "string" && words)
          .concat(b.children.length ? documentText(b.children) : []).join("\n");
      return String(b.props.content ?? b.props.text ?? "");
    })
    .join("\n\n");
}
