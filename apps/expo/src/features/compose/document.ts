import { randomUUID } from "expo-crypto";
import type { Block, BlockType, EntryFormat } from "@nhur/domain";
import {
  COVER_EFFECT,
  coverFocus,
  ENTRY_COLUMNS_LAYOUT,
  GALLERY_LAYOUT,
  galleryImages,
  isGallery,
  isPageBlock,
  isQuiz,
  isSpoiler,
  isStoredFile,
  isWebAddress,
  PAGE_EFFECT,
  pageStyle,
  readRef,
  SPOILER_LAYOUT,
  textToBlocks,
  validateBlocks,
  videoEmbed,
  widgetOf,
  type EntryTextStyle,
  type LooseBlock,
  type PageStyle,
  type RichSlice,
  type TextMark,
} from "@nhur/blocks";
import { parseDice } from "@nhur/domain";
import { parseLegacyEntry } from "@/features/social/legacy-entry-format";

/** The document admits 200. Two are kept for the look of the page and the framing of its cover. */
export const BLOCK_LIMIT = 198;
/** Levels of blocks inside others that the editor allows. */
export const NESTING_LIMIT = 5;
type Props = Record<string, unknown>;
export const makeBlock = (type: BlockType, props: Props = {}, children: Block[] = []): Block => ({ id: randomUUID(), type, props, children });
export const paragraph = (content = "", textStyle?: EntryTextStyle) => makeBlock("text", { content, ...(textStyle ? { textStyle } : {}) });
/** Room of a tab or a column. */
export const makePane = (title?: string, children: Block[] = [paragraph()]) => makeBlock("container", title === undefined ? {} : { title }, children);

export const blockKinds = [
  "text", "section", "subsection", "list", "ordered", "checklist", "quote", "callout", "code", "separator",
  "image", "gallery", "video", "audio", "file", "link", "page", "mask",
  "toggle", "spoiler", "tabs", "columns", "table", "toc", "group",
  "poll", "quiz", "dice", "progress", "countdown", "locked", "donation",
] as const;
export type BlockKind = (typeof blockKinds)[number];

/** New block of a kind. Text that was already written is kept in the kinds that can hold it. */
export function createBlock(kind: BlockKind, content = ""): Block {
  switch (kind) {
    case "text": return paragraph(content);
    case "section":
    case "subsection": return paragraph(content, kind);
    case "list": return makeBlock("list", { items: [content.slice(0, 500)], ordered: false });
    case "ordered": return makeBlock("list", { items: [content.slice(0, 500)], ordered: true });
    case "checklist": return makeBlock("checklist", { items: [{ id: randomUUID(), text: content.slice(0, 240), done: false }] });
    case "quote": return makeBlock("quote", { text: content.slice(0, 2000), author: "" });
    case "callout": return makeBlock("callout", { content });
    case "code": return makeBlock("code", { content });
    case "separator": return makeBlock("separator");
    case "image": return makeBlock("image", { url: "", alt: "" });
    case "gallery": return makeBlock("container", { layout: GALLERY_LAYOUT, images: [] });
    case "video": return makeBlock("video", { url: "" });
    case "link":
    case "file": return makeBlock(kind, { url: "", label: "" });
    case "table": return makeBlock("table", { rows: [["", ""], ["", ""], ["", ""]], header: true, sortable: true });
    case "columns": return makeBlock("container", { layout: "columns" }, [makePane(), makePane()]);
    case "tabs": return makeBlock("container", { layout: "tabs" }, [makePane("Primera"), makePane("Segunda")]);
    case "toggle": return makeBlock("container", { layout: "toggle", title: content.slice(0, 240) }, [paragraph()]);
    case "group": return makeBlock("container", {}, [paragraph(content)]);
    case "toc": return makeBlock("container", { layout: "toc" });
    case "page": return makeBlock("container", { layout: "ref", ref: "" });
    case "mask": return makeBlock("container", { layout: "ref", ref: "", of: "mask" });
    case "dice": return makeBlock("container", { layout: "dice", formula: "1d20", label: "" });
    case "progress": return makeBlock("container", { layout: "progress", label: "", value: 3, max: 10 });
    case "countdown": return makeBlock("container", { layout: "countdown", label: "", at: "" });
    case "audio": return makeBlock("container", { layout: "audio", url: "", label: "" });
    case "spoiler": return makeBlock("container", { layout: SPOILER_LAYOUT, title: "" }, [paragraph(content)]);
    case "poll": return makeBlock("poll", { question: "", options: ["", ""] });
    case "quiz": return makeBlock("poll", { question: "", options: ["", "", ""], answers: [] });
    case "locked": return makeBlock("locked", { title: "Contenido extra", price: 10 }, [paragraph()]);
    case "donation": return makeBlock("donation", { title: "Apoya este proyecto", goal: 100 });
  }
}

const starters: Record<EntryFormat, BlockKind[]> = {
  blog: ["text"], question: ["text"], poll: ["poll", "text"], quiz: ["quiz"], gallery: ["gallery", "text"], link: ["link", "text"],
};
export const starterBlocks = (format: EntryFormat) => starters[format].map((kind) => createBlock(kind));

/** Stored document ready to edit, always with something to write on. */
export function openDocument(body: string, format: EntryFormat): Block[] {
  const blocks = textToBlocks(body).map(currentForm);
  return blocks.some((block) => block.type !== "effect") ? blocks : [...blocks, ...starterBlocks(format)];
}
/** Shapes of earlier versions, written the way the editor works now. */
function currentForm(block: Block): Block {
  const children = block.children.map(currentForm);
  if (block.type === "container" && block.props.layout === ENTRY_COLUMNS_LAYOUT)
    return {
      ...block,
      props: { ...block.props, layout: "columns" },
      children: children.map((pane) => {
        const written = pane.children.filter((child) => !isBlankText(child));
        return { ...pane, children: written.length ? written : pane.children.slice(-1) };
      }),
    };
  if (block.type !== "image" || typeof block.props.localMediaId !== "string") return { ...block, children };
  const { localMediaId, ...props } = block.props;
  return { ...block, props: { ...props, url: `local:${localMediaId}` }, children };
}
export const fromLoose = ({ type, props }: LooseBlock) => makeBlock(type, props);

/** Copy with its own identifiers, to insert the same design several times. */
export const freshCopy = ({ type, props, children }: Pick<Block, "type" | "props"> & { children?: Block[] }): Block =>
  makeBlock(type, structuredCloneProps(props), (children ?? []).map(freshCopy));
const structuredCloneProps = (props: Props) => JSON.parse(JSON.stringify(props)) as Props;

export const countBlocks = (blocks: readonly Block[]): number => blocks.reduce((total, block) => total + 1 + countBlocks(block.children), 0);
export const findBlock = (root: Block | undefined, id: string): Block | undefined => {
  if (!root || root.id === id) return root;
  for (const child of root.children) {
    const found = findBlock(child, id);
    if (found) return found;
  }
  return undefined;
};
/** Only the branch that leads to the changed block is new. */
export function changeBlock(root: Block, id: string, change: (block: Block) => Block): Block {
  if (root.id === id) return change(root);
  let touched = false;
  const children = root.children.map((child) => {
    const next = changeBlock(child, id, change);
    touched ||= next !== child;
    return next;
  });
  return touched ? { ...root, children } : root;
}

export const textOf = (value: unknown) => (typeof value === "string" ? value : "");
/** Blocks whose children are written like the page itself. Tabs and columns hold panes instead. */
export const holdsBlocks = ({ type, props }: Block) =>
  type === "container" && !["tabs", "columns", ENTRY_COLUMNS_LAYOUT, GALLERY_LAYOUT].includes(textOf(props.layout));

// ── Text with format, wherever a block keeps it ─────────────────────────────
const marksIn = (value: unknown) => (Array.isArray(value) ? (value as TextMark[]) : []);
/** Text of a block or of one of the lines of a list. */
export function readRich({ type, props }: Block, line?: number): RichSlice {
  if (line === undefined) return { content: textOf(props.content), marks: marksIn(props.marks) };
  if (type === "checklist") {
    const item = (props.items as ChecklistItem[])[line];
    return { content: item?.text ?? "", marks: marksIn(item?.marks) };
  }
  return { content: (props.items as string[])[line] ?? "", marks: marksIn(marksIn(props.itemMarks)[line]) };
}
/** Lines of a list, and letters of each one. */
export const LINE_LIMIT = 50;
export const lineLength = ({ type }: Pick<Block, "type">) => (type === "checklist" ? 240 : 500);
export const readLines = (block: Block): RichSlice[] => (block.props.items as unknown[]).map((_, line) => readRich(block, line));
/** Props of a list with these lines. `from` tells which old line each one comes from, to keep its tick. */
export function lineProps({ type, props }: Block, lines: RichSlice[], from: (line: number) => number | undefined = (line) => line): Props {
  if (type !== "checklist")
    return { items: lines.map((line) => line.content), itemMarks: lines.some((line) => line.marks.length) ? lines.map((line) => line.marks) : undefined };
  const before = props.items as ChecklistItem[];
  return {
    items: lines.map(({ content, marks }, line): ChecklistItem => {
      const old = before[from(line) ?? -1];
      return { id: old?.id ?? randomUUID(), done: old?.done ?? false, text: content, ...(marks.length ? { marks } : {}) };
    }),
  };
}
export const richProps = (block: Block, { content, marks }: RichSlice, line?: number): Props =>
  line === undefined
    ? { content, marks: marks.length ? marks : undefined }
    : lineProps(block, readLines(block).map((old, index) => (index === line ? { content, marks } : old)));
export const isBlankText = (block: Block) => block.type === "text" && !textOf(block.props.content).trim();
/** Nothing to lose: it can be replaced by a template. */
export const isBlank = (blocks: readonly Block[]) => blocks.every((block) => isBlankText(block) || block.type === "effect");

const looksLikeHost = /^[\w-]+(\.[\w-]+)+(:\d+)?([/?#]\S*)?$/;
/** People paste addresses without their beginning. */
export const fullAddress = (value: string) => {
  const url = value.trim();
  return looksLikeHost.test(url) ? `https://${url}` : url.replace(/^http:\/\//i, "https://");
};
export const isAddress = isWebAddress;

export interface ChecklistItem { id?: string; text: string; done?: boolean; marks?: TextMark[] }
export interface Finished { blocks: Block[]; problems: Record<string, string> }
/**
 * The document as it will be read. What was left empty is dropped in silence,
 * and what is half done is reported with the block that has to be completed.
 */
export function finishDocument(blocks: readonly Block[], format: EntryFormat): Finished {
  const problems: Record<string, string> = {};
  const required = format === "poll" || format === "quiz" || format === "gallery" || format === "link" ? starters[format][0] : null;
  // Only the first of its kind is required: extra ones left empty are just forgotten.
  const needed = required && blocks.find((block) => kindOf(block) === required)?.id;
  const finished = finishAll(blocks, problems, needed ?? undefined);
  while (finished.length && isBlankText(finished[0])) finished.shift();
  while (finished.length && isBlankText(finished[finished.length - 1])) finished.pop();
  return { blocks: finished, problems };
}
export function kindOf(block: Block): BlockKind {
  const { type, props } = block;
  if (isGallery(block)) return "gallery";
  if (isSpoiler(block)) return "spoiler";
  if (isQuiz(block)) return "quiz";
  if (type === "container") {
    const widget = widgetOf(block);
    return widget === "ref" ? (props.of === "mask" || readRef(props.ref)?.kind === "mask" ? "mask" : "page") : (widget ?? "group");
  }
  if (type === "text") return props.textStyle === "section" || props.textStyle === "subsection" ? props.textStyle : "text";
  if (type === "list") return props.ordered ? "ordered" : "list";
  return (blockKinds as readonly string[]).includes(type) ? (type as BlockKind) : "separator";
}
function finishAll(blocks: readonly Block[], problems: Record<string, string>, needed?: string): Block[] {
  return blocks.flatMap((block) => {
    const before = Object.keys(problems).length;
    const result = finishBlock(block, block.id === needed, problems);
    if (typeof result === "string") problems[block.id] = result;
    else if (result && Object.keys(problems).length === before && !validateBlocks([result])) problems[block.id] = "Revisa este bloque: tiene algo que no se puede publicar.";
    else if (result) return [result];
    return [];
  });
}
/** Nobody has written anything yet, although the page can have the empty blocks its kind starts with. */
export function isUntouched(blocks: readonly Block[]): boolean {
  if (blocks.length > 3) return false;
  const problems: Record<string, string> = {};
  return finishAll(blocks, problems).every((block) => isBlankText(block) || block.type === "effect") && !Object.keys(problems).length;
}
/** The finished block, a reason why it cannot be published, or null when there is nothing in it. */
function finishBlock(block: Block, needed: boolean, problems: Record<string, string>): Block | string | null {
  const { props } = block;
  const withProps = (next: Props): Block => ({ ...block, props: { ...props, ...next } });
  switch (block.type) {
    case "callout":
    case "code":
      return textOf(props.content).trim() ? block : null;
    case "quote":
      return textOf(props.text).trim() ? block : null;
    case "list": {
      const lines = readLines(block).filter((line) => line.content.trim());
      return lines.length ? withProps(lineProps(block, lines)) : null;
    }
    case "checklist": {
      const items = (props.items as ChecklistItem[]).filter((item) => item.text.trim());
      return items.length ? withProps({ items }) : null;
    }
    case "table":
      return (props.rows as string[][]).some((row) => row.some((cell) => cell.trim())) ? block : null;
    case "image":
      return textOf(props.url) ? block : null;
    case "video": {
      const url = fullAddress(textOf(props.url));
      return !url ? null : videoEmbed(url) ? withProps({ url }) : "Pega la dirección de un vídeo de YouTube o Vimeo.";
    }
    case "link":
    case "file": {
      if (isStoredFile(props.url)) return withProps({ label: textOf(props.label).trim() || "Archivo" });
      const url = fullAddress(textOf(props.url));
      if (!url && !textOf(props.label).trim()) return needed ? "Pega el enlace que quieres compartir." : null;
      return isAddress(url) ? withProps({ url }) : "Pega una dirección completa, como https://ejemplo.com.";
    }
    case "poll":
      return finishQuestion(block, needed);
    case "locked": {
      const child = finishBlock(block.children[0], false, problems);
      if (!child || typeof child === "string" || isBlankText(child)) return "Añade lo que se verá al desbloquear.";
      return { ...block, children: [child] };
    }
    case "container":
      return finishContainer(block, needed, problems);
    default:
      return block;
  }
}
function finishContainer(block: Block, needed: boolean, problems: Record<string, string>): Block | string | null {
  const { props, children } = block;
  const inside = (parent: Block) => {
    const finished = finishAll(parent.children, problems);
    return { ...parent, children: finished.length ? finished : [paragraph()] };
  };
  const blank = (parent: Block) => parent.children.every(isBlankText);
  switch (kindOf(block)) {
    case "gallery": return galleryImages(block).length ? block : needed ? "Añade al menos una imagen." : null;
    case "tabs":
    case "columns": {
      const panes = children.map(inside);
      return panes.every(blank) ? null : { ...block, children: panes };
    }
    case "page":
    case "mask": return readRef(props.ref) ? block : null;
    case "dice": return "problem" in parseDice(textOf(props.formula)) ? "Escribe la tirada como 2d6+3." : block;
    case "countdown": return textOf(props.at) ? block : textOf(props.label).trim() ? "Elige la fecha de la cuenta atrás." : null;
    case "audio": return textOf(props.url) ? block : null;
    case "toc":
    case "progress": return block;
    default: {
      const next = inside(block);
      return children.length && blank(next) && !textOf(props.title).trim() ? null : children.length ? next : block;
    }
  }
}
function finishQuestion(block: Block, needed: boolean): Block | string | null {
  const { props } = block, quiz = isQuiz(block);
  const options = (props.options as string[]).map((text, index) => ({ text: text.trim(), index })).filter((option) => option.text);
  const question = textOf(props.question).trim();
  if (!options.length && !question && !needed) return null;
  if (quiz && !question) return "Escribe la pregunta.";
  if (options.length < 2) return "Escribe al menos dos respuestas.";
  const next: Props = { ...props, question, options: options.map((option) => option.text) };
  if (quiz) {
    const right = props.answers as number[];
    const answers = options.flatMap((option, position) => (right.includes(option.index) ? [position] : []));
    if (!answers.length) return "Marca cuál es la respuesta correcta.";
    next.answers = answers;
  }
  return { ...block, props: next };
}

/** Everything that can already be read, for the preview. */
export const readableBlocks = (blocks: readonly Block[]) => finishDocument(blocks, "blog").blocks;

export interface PageExtras { focus: number; look: PageStyle }
export const isExtra = (block: Block) => isPageBlock(block) || (block.type === "effect" && block.props.effect === COVER_EFFECT);
export const readExtras = (blocks: readonly Block[]): PageExtras => ({ focus: coverFocus(blocks), look: pageStyle(blocks) });
/** What the page has besides its blocks goes at the end of the document, where an older reader skips it. Fixed names keep an unchanged page equal to itself. */
export function withExtras(blocks: Block[], { focus, look }: PageExtras): Block[] {
  return [
    ...blocks,
    ...(focus === 0.5 ? [] : [{ id: "page-cover", type: "effect" as const, props: { effect: COVER_EFFECT, focus: Math.round(focus * 1000) / 1000 }, children: [] }]),
    ...(Object.values(look).some(Boolean) ? [{ id: "page-look", type: "effect" as const, props: { effect: PAGE_EFFECT, ...look }, children: [] }] : []),
  ];
}

/** Text with the classic `[BC]` marks, one block per change of format. Null when it is too long. */
export function importClassic(source: string): Block[] | null {
  if (source.length > 12_000) return null;
  const paragraphs = parseLegacyEntry(source).filter((part) => part.content.trim());
  return paragraphs.length > BLOCK_LIMIT ? null : paragraphs.map((props) => makeBlock("text", { ...props, content: props.content.trim() }));
}

const shortcuts: [RegExp, BlockKind][] = [
  [/^# $/, "section"], [/^#{2,3} $/, "subsection"], [/^[-*•] $/, "list"], [/^1[.)] $/, "ordered"], [/^(- )?\[ ?\] $/, "checklist"],
  [/^> $/, "quote"], [/^\+ $/, "toggle"], [/^! $/, "callout"], [/^```$/, "code"], [/^(---|\*\*\*)$/, "separator"],
];
/** Typing the start of a list, a heading or a quote turns the paragraph into it. `start` is what is before the cursor. */
export const shortcutKind = (start: string) => shortcuts.find(([pattern]) => pattern.test(start))?.[1];
