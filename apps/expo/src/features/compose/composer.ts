import { createContext, useContext } from "react";
import { Keyboard, type TextInput } from "react-native";
import { useStore } from "zustand";
import { useShallow } from "zustand/react/shallow";
import { createStore } from "zustand/vanilla";
import { ENTRY_DRAFT_BODY_LIMIT, type Block, type EntryDraft, type EntryFormat, type SocialEntry } from "@nhur/domain";
import {
  blocksToText,
  isSpoiler,
  joinRich,
  markdownToBlocks,
  rebaseMarks,
  sliceRich,
  typedFormat,
  widgetOf,
  type LooseBlock,
  type PageStyle,
  type RichSlice,
  type TextMark,
} from "@nhur/blocks";
import type { SocialActions } from "@/features/social/social-context";
import { toast } from "@/ui";
import {
  BLOCK_LIMIT,
  changeBlock,
  countBlocks,
  createBlock,
  findBlock,
  freshCopy,
  fromLoose,
  holdsBlocks,
  isBlank,
  isBlankText,
  isExtra,
  isUntouched,
  kindOf,
  LINE_LIMIT,
  lineLength,
  lineProps,
  makeBlock,
  NESTING_LIMIT,
  openDocument,
  paragraph,
  readExtras,
  readLines,
  readRich,
  richProps,
  shortcutKind,
  starterBlocks,
  textOf,
  withExtras,
  type BlockKind,
  type PageExtras,
} from "./document";

/** What undo brings back. Blocks that did not change are the same objects, so a step weighs very little. */
interface Page extends PageExtras { title: string; order: string[]; blocks: Record<string, Block> }
/** Text with format: a block, or one line of a list. */
export interface Target { node: string; line?: number }
export interface ComposerState extends Page {
  /** Everything else of the draft. Its `title` and `body` are only up to date once saved. */
  draft: EntryDraft;
  /** Block with the cursor. It can be inside another. */
  active: string | null;
  /** Text that has, or had last, the cursor. */
  target: Target | null;
  selection: { start: number; end: number };
  /** Blocks of the page chosen to do something with all of them. */
  picked: string[];
  past: Page[];
  future: Page[];
  saved: "clean" | "saving" | "saved" | "failed";
  failure: string;
  /** Reasons why it cannot be published yet, by block id. `title` and `body` are reserved. */
  problems: Record<string, string>;
  /** Text where the menu of blocks or of mentions was dismissed, so it does not come back while writing. */
  dismissed: string | null;
  /** Row of the open menu that Enter takes. */
  choice: number;
  /** Sheet about one block: everything it can do, or the look of a notice. */
  panel: { kind: "menu" | "notice"; id: string } | null;
  /** Block, or `title`, that the page has to bring into view. A new object asks again. */
  reveal: { id: string } | null;
}
const HISTORY = 100;
const TITLE = "title";
export const titleKey = TITLE;
const TEXT_LIMIT = 12_000;

type Input = TextInput & Partial<Pick<HTMLTextAreaElement, "setSelectionRange">>;
function placeCaret(input: Input, start: number, end = start) {
  if (input.setSelectionRange) input.setSelectionRange(start, end);
  else input.setSelection(start, end);
}
const pageOf = ({ title, order, blocks, focus, look }: Page): Page => ({ title, order, blocks, focus, look });
const inOrder = (blocks: Block[]) => ({ order: blocks.map((block) => block.id), blocks: Object.fromEntries(blocks.map((block) => [block.id, block])) });
export const pageBlocks = (state: Pick<ComposerState, "order" | "blocks">) => state.order.map((id) => state.blocks[id]);
/** A block of the page or inside another. */
export function blockAt({ order, blocks }: Pick<ComposerState, "order" | "blocks">, id: string | null | undefined): Block | undefined {
  if (!id) return undefined;
  if (blocks[id]) return blocks[id];
  for (const root of order) {
    const found = blocks[root].children.length ? findBlock(blocks[root], id) : undefined;
    if (found) return found;
  }
  return undefined;
}
/** The cursor is in this block or in something it holds. */
export const isInside = (state: ComposerState, id: string) =>
  !!state.active && (state.active === id || !!findBlock(blockAt(state, id), state.active));
const without = <V,>(record: Record<string, V>, key: string) => {
  if (!(key in record)) return record;
  const next = { ...record };
  delete next[key];
  return next;
};
const keyOf = ({ node, line }: Target) => (line === undefined ? node : `${node}:${line}`);

interface FieldSpot { key: string; length: number }
/** Every field of a block that can be written, in reading order. */
function fieldsOf(block: Block): FieldSpot[] {
  const { id, type, props, children } = block;
  const spot = (name: string, value: unknown): FieldSpot => ({ key: `${id}:${name}`, length: textOf(value).length });
  switch (type) {
    case "text":
    case "callout":
    case "code": return [{ key: id, length: textOf(props.content).length }];
    case "quote": return [spot("text", props.text), spot("author", props.author)];
    case "list":
    case "checklist": return readLines(block).map((line, index) => spot(String(index), line.content));
    case "table": return (props.rows as string[][]).flatMap((row, at) => row.map((cell, column) => spot(`${at}:${column}`, cell)));
    case "poll": return [spot("question", props.question), ...(props.options as string[]).map((option, index) => spot(String(index), option))];
    case "link": return [spot("label", props.label), spot("url", props.url)];
    case "file": return [spot("label", props.label)];
    case "video": return [spot("url", props.url)];
    case "image": return [spot("caption", props.caption)];
    case "donation": return [spot("title", props.title)];
    case "locked": return [spot("title", props.title), ...children.flatMap(fieldsOf)];
    case "container": {
      const own = isSpoiler(block) || widgetOf(block) === "toggle" ? [spot("title", props.title)]
        : !props.layout && typeof props.title === "string" ? [spot("title", props.title)]
        : ["dice", "progress", "countdown", "audio"].includes(textOf(props.layout)) ? [spot("label", props.label)] : [];
      return [...own, ...children.flatMap(fieldsOf)];
    }
    default: return [];
  }
}
const lastField = (block: Block) => fieldsOf(block).at(-1);

/** Where a text changed: what was between `start` and `end` is now `added`. */
function difference(before: string, after: string) {
  const shortest = Math.min(before.length, after.length);
  // From the start: the second `*` of `**bold**` is the one just typed, not the first.
  let start = 0;
  while (start < shortest && before[start] === after[start]) start++;
  let tail = 0;
  while (tail < shortest - start && before[before.length - 1 - tail] === after[after.length - 1 - tail]) tail++;
  return { start, end: before.length - tail, added: after.slice(start, after.length - tail), caret: after.length - tail };
}
interface Spot { /** Block that holds the list, or null for the page. */ parent: string | null; list: Block[]; index: number; depth: number }

/** What was copied here, to paste it whole. Other applications get it as text. */
let copied: { text: string; blocks: Block[] } | null = null;
let heard: ((blocks: Block[]) => void) | null = null;
export const keepCopy = (text: string, blocks: Block[]) => {
  copied = { text, blocks };
  heard?.(blocks);
};
/** Tells the open editor what has been copied, so it is also there in another page and another day. */
export function listenCopies(listener: (blocks: Block[]) => void) {
  heard = listener;
  return () => {
    if (heard === listener) heard = null;
  };
}
export const readCopy = (text: string) => (copied?.text === text.replace(/\r\n/g, "\n") ? copied.blocks : null);

export type Composer = ReturnType<typeof createComposer>;
export function createComposer(initial: EntryDraft, { update, onStored }: Pick<SocialActions, "update"> & { onStored: (id: string) => void }) {
  const opened = openDocument(initial.body, initial.format ?? "blog");
  const store = createStore<ComposerState>(() => ({
    title: initial.title,
    ...inOrder(opened.filter((block) => !isExtra(block))),
    ...readExtras(opened),
    draft: initial,
    active: null,
    target: null,
    selection: { start: 0, end: 0 },
    picked: [],
    past: [],
    future: [],
    saved: "clean",
    failure: "",
    problems: {},
    dismissed: null,
    choice: 0,
    panel: null,
    reveal: null,
  }));
  const get = store.getState, set = store.setState;

  // ── Fields ────────────────────────────────────────────────────────────────
  const inputs = new Map<string, Input>();
  let waiting: { key: string; start: number; end: number } | null = null;
  function enter(input: Input) {
    const caret = waiting;
    waiting = null;
    input.focus();
    // The text that comes with this change reaches the field one frame later.
    if (caret) requestAnimationFrame(() => placeCaret(input, caret.start, caret.end));
  }
  function focus(key: string, start = 0, end = start) {
    waiting = { key, start, end };
    const input = inputs.get(key);
    if (input) enter(input);
  }
  function register(key: string, input: Input | null) {
    if (!input) {
      inputs.delete(key);
      return;
    }
    inputs.set(key, input);
    if (waiting?.key === key) requestAnimationFrame(() => waiting?.key === key && inputs.get(key) === input && enter(input));
  }

  /** Where each block is on the page. Kept out of the state because nothing is drawn from it. */
  const places = new Map<string, { top: number; height: number }>();

  // ── Saving ────────────────────────────────────────────────────────────────
  let timer: ReturnType<typeof setTimeout> | undefined, turn = 0, stored = false, finished = false, dirty = false;
  const isPlain = (state: ComposerState) => state.focus === 0.5 && !Object.values(state.look).some(Boolean);
  function currentDraft(): EntryDraft {
    const state = get(), blocks = pageBlocks(state);
    return {
      ...state.draft,
      title: state.title,
      body: isBlank(blocks) && blocks.length < 2 && isPlain(state) ? "" : blocksToText(withExtras(blocks, state)),
      updatedAt: new Date().toISOString(),
    };
  }
  async function save(): Promise<boolean> {
    clearTimeout(timer);
    if (finished || !dirty) return true;
    dirty = false;
    const draft = currentDraft(), mine = ++turn;
    if (draft.body.length > ENTRY_DRAFT_BODY_LIMIT) {
      dirty = true;
      set({ saved: "failed", failure: "El borrador es demasiado largo para guardarlo. Quita algo de contenido." });
      return false;
    }
    const result = await update((s) => ({ ...s, drafts: [...s.drafts.filter((item) => item.id !== draft.id), draft] }));
    if (!result.ok) dirty = true;
    if (mine === turn && !finished) set(result.ok ? { saved: dirty ? "saving" : "saved", failure: "" } : { saved: "failed", failure: result.error.message });
    if (result.ok && !stored) {
      stored = true;
      if (!finished) onStored(draft.id);
    }
    return result.ok;
  }
  function touch() {
    if (finished) return;
    dirty = true;
    if (get().saved !== "saving") set({ saved: "saving" });
    clearTimeout(timer);
    timer = setTimeout(() => void save(), 600);
  }

  // ── Changes ───────────────────────────────────────────────────────────────
  let lastTag = "", lastAt = 0;
  /** Applies a step that undo can revert. Consecutive steps with the same `tag` count as one. */
  function edit(change: (page: Page) => Partial<Page>, tag = "", also: Partial<ComposerState> = {}) {
    const state = get(), page = pageOf(state), now = Date.now();
    const joined = !!tag && tag === lastTag && now - lastAt < 1500;
    lastTag = tag;
    lastAt = now;
    set({ ...also, ...change(page), future: [], ...(joined ? {} : { past: [...state.past.slice(1 - HISTORY), page] }) });
    touch();
  }
  function travel(from: "past" | "future", to: "past" | "future") {
    const state = get(), page = state[from].at(-1);
    if (!page) return;
    lastTag = "";
    set({
      ...page,
      [from]: state[from].slice(0, -1),
      [to]: [...state[to], pageOf(state)],
      active: blockAt(page, state.active) ? state.active : null,
      target: blockAt(page, state.target?.node) ? state.target : null,
      picked: state.picked.filter((id) => page.blocks[id]),
      problems: {},
    });
    touch();
  }
  const undo = () => travel("past", "future"), redo = () => travel("future", "past");
  /** Block of the page that holds this one, which can be inside another. */
  const rootOf = (id: string) => {
    const { blocks, order } = get();
    return blocks[id] ? id : order.find((root) => blocks[root].children.length && findBlock(blocks[root], id));
  };
  function change(id: string, apply: (block: Block) => Block, tag?: string, also?: Partial<ComposerState>) {
    const root = rootOf(id);
    if (!root) return;
    const { problems } = get();
    edit((page) => ({ blocks: { ...page.blocks, [root]: changeBlock(page.blocks[root], id, apply) } }), tag, { problems: without(without(problems, id), root), ...also });
  }
  const patch = (id: string, props: Record<string, unknown>, tag?: string, also?: Partial<ComposerState>) =>
    change(id, (block) => ({ ...block, props: { ...block.props, ...props } }), tag, also);

  /** The list a block is in. Inside something that does not take more blocks, it is the one of what holds it. */
  function locate(id: string | null | undefined): Spot | null {
    const root = id && rootOf(id);
    if (!root) return null;
    const state = get(), top: Spot = { parent: null, list: pageBlocks(state), index: state.order.indexOf(root), depth: 0 };
    if (root === id) return top;
    const dive = (block: Block, outer: Spot): Spot | null => {
      for (const [index, child] of block.children.entries()) {
        const here = holdsBlocks(block) ? { parent: block.id, list: block.children, index, depth: outer.depth + 1 } : outer;
        const found = child.id === id ? here : dive(child, here);
        if (found) return found;
      }
      return null;
    };
    return dive(state.blocks[root], top);
  }
  const fits = (added: Block[], removed = 0) => {
    if (countBlocks(pageBlocks(get())) - removed + countBlocks(added) <= BLOCK_LIMIT) return true;
    toast.error(`Una Entrada admite hasta ${BLOCK_LIMIT} bloques.`);
    return false;
  };
  /** Puts `added` in the place of `count` blocks of a list. A list never stays empty. */
  function swap({ parent, list }: Spot, index: number, count: number, blocks: Block[], also?: Partial<ComposerState>) {
    const added = blocks.length || list.length > count ? blocks : [paragraph()];
    if (parent)
      return change(parent, (block) => {
        const children = [...block.children];
        children.splice(index, count, ...added);
        return { ...block, children };
      }, undefined, also);
    edit((page) => {
      const order = [...page.order], next = { ...page.blocks };
      for (const id of order.splice(index, count, ...added.map((block) => block.id))) delete next[id];
      for (const block of added) next[block.id] = block;
      return { order, blocks: next };
    }, "", also);
  }
  function start(block: Block) {
    set({ active: block.id, target: null });
    const first = fieldsOf(block)[0];
    if (first) focus(first.key);
  }
  function insertAfter(id: string | null, added: Block[]) {
    if (!added.length || !fits(added)) return false;
    const spot = locate(id) ?? { parent: null, list: pageBlocks(get()), index: get().order.length - 1, depth: 0 };
    swap(spot, spot.index + 1, 0, added);
    start(added[0]);
    return true;
  }
  function remove(id: string) {
    const spot = locate(id);
    if (!spot) return;
    swap(spot, spot.index, 1, [], { active: null, target: null });
    toast.info("Bloque eliminado.", { label: "Deshacer", run: undo });
  }
  function move(id: string, to: number) {
    const spot = locate(id);
    if (!spot || to < 0 || to >= spot.list.length || to === spot.index) return;
    const first = Math.min(spot.index, to), list = [...spot.list];
    list.splice(to, 0, ...list.splice(spot.index, 1));
    swap(spot, first, Math.abs(to - spot.index) + 1, list.slice(first, Math.max(spot.index, to) + 1));
  }
  /** One place up or down. At the end of what holds it, it goes out. */
  function nudge(id: string, by: 1 | -1) {
    const spot = locate(id);
    if (!spot) return;
    const to = spot.index + by;
    if (to >= 0 && to < spot.list.length) return move(id, to);
    if (spot.parent) takeOut(id, by);
  }
  /** Out of the block that holds it, before or after it. */
  function takeOut(id: string, by: 1 | -1 = 1) {
    const spot = locate(id), block = spot?.list[spot.index];
    if (!spot?.parent || !block) return;
    const outer = locate(spot.parent);
    if (!outer) return;
    const root = outer.list[outer.index];
    const inner = changeBlock(root, spot.parent, (parent) => {
      const children = parent.children.filter((child) => child !== block);
      return { ...parent, children: children.length ? children : [paragraph()] };
    });
    swap(outer, outer.index, 1, by > 0 ? [inner, block] : [block, inner], { active: block.id });
  }
  /** Adds a block where the person is, taking the place of the paragraph if there is nothing else in it. */
  function addKind(kind: BlockKind) {
    addBlocks(kind === "separator" || kind === "toc" ? [createBlock(kind), paragraph()] : [createBlock(kind)]);
  }
  function addBlocks(added: Block[]) {
    const state = get(), menu = openMenu(state), spot = locate(state.active);
    if (!spot) return void insertAfter(null, added);
    if (spot.depth >= NESTING_LIMIT && added.some((block) => block.children.length)) return void toast.error("Hay demasiados bloques uno dentro de otro.");
    const current = spot.list[spot.index];
    const words = readRich(current);
    // What was written to look for the block goes away with the search.
    const left = menu?.kind === "blocks" ? joinRich(sliceRich(words, 0, menu.start), sliceRich(words, menu.end)) : words;
    const reuse = current.type === "text" && !left.content.trim();
    if (!fits(added, reuse ? 1 : 0)) return;
    const kept = menu?.kind === "blocks" && !reuse ? { ...current, props: { ...current.props, ...richProps(current, left) } } : current;
    swap(spot, spot.index, 1, reuse ? added : [kept, ...added]);
    start(added[added.length - 1]);
  }
  /** Changes what a written block is and keeps its words and their format. */
  function convert(id: string, kind: BlockKind) {
    const spot = locate(id);
    const block = spot?.list[spot.index];
    if (!spot || !block) return;
    if (block.type === "locked" || kindOf(block) === kind) return;
    const next = converted(block, kind);
    if (!fits(next, countBlocks([block]))) return;
    swap(spot, spot.index, 1, next, { active: next[0].id, target: null });
    const end = fieldsOf(next[0])[0];
    if (end) focus(end.key, end.length);
  }

  // ── Several at once ───────────────────────────────────────────────────────
  const pickedBlocks = () => {
    const { order, blocks, picked } = get();
    return order.filter((id) => picked.includes(id)).map((id) => blocks[id]);
  };
  function pick(ids: string[]) {
    if (ids.length) Keyboard.dismiss();
    set({ picked: ids, active: null, target: null, dismissed: null });
  }
  /** Replaces the chosen blocks. They end up together where the first one was. */
  function editPicked(replace: (blocks: Block[]) => Block[], keep = true) {
    const chosen = pickedBlocks(), next = replace(chosen);
    if (!chosen.length || !fits(next, countBlocks(chosen))) return false;
    edit((page) => {
      const at = page.order.indexOf(chosen[0].id), rest = page.order.filter((id) => !chosen.some((block) => block.id === id)).map((id) => page.blocks[id]);
      rest.splice(at, 0, ...next);
      return inOrder(rest.length ? rest : [paragraph()]);
    }, "", { picked: keep ? next.map((block) => block.id) : [], problems: {} });
    return true;
  }
  function movePicked(by: 1 | -1) {
    const { order, picked } = get(), places = picked.map((id) => order.indexOf(id)).sort((a, b) => a - b);
    const edge = by < 0 ? places[0] - 1 : places[places.length - 1] + 1;
    if (edge < 0 || edge >= order.length) return;
    edit((page) => {
      const rest = page.order.filter((id) => !picked.includes(id));
      rest.splice(by < 0 ? edge : edge - picked.length + 1, 0, ...page.order.filter((id) => picked.includes(id)));
      return { order: rest };
    });
  }
  /** Grows or shrinks the choice from the block where it began. */
  function extendPick(by: 1 | -1) {
    const { order, picked } = get(), last = order.indexOf(picked[picked.length - 1]) + by;
    const next = order[last];
    if (!next) return;
    pick(picked.includes(next) ? picked.slice(0, -1) : [...picked, next]);
    set({ reveal: { id: next } });
  }
  function removePicked() {
    const count = get().picked.length;
    if (editPicked(() => [], false)) toast.info(count === 1 ? "Bloque eliminado." : `${count} bloques eliminados.`, { label: "Deshacer", run: undo });
  }

  // ── Writing ───────────────────────────────────────────────────────────────
  /** New text of a field with format. */
  function write(target: Target, content: string) {
    const { node, line } = target, block = blockAt(get(), node);
    if (!block) return;
    const before = readRich(block, line), { start: from, end, added, caret } = difference(before.content, content);
    const spot = locate(node), own = line === undefined && block.type === "text" && spot?.list[spot.index] === block;
    if (own && added.length > 1 && added.includes("\n")) return paste(node, from, end, markdownToBlocks(added));
    if (line !== undefined && added.includes("\n")) return spread(block, line, content);
    if (line !== undefined && content.length > lineLength(block)) return;
    const after: RichSlice = { content, marks: before.marks.length ? rebaseMarks(before.content, content, before.marks) : before.marks };
    if (added.length === 1 && from === end) {
      const kind = own && !block.props.textStyle ? shortcutKind(content.slice(0, caret)) : undefined;
      const rest = sliceRich(after, caret);
      if (kind && (kind !== "separator" || !rest.content)) {
        const next = kind === "separator" ? [createBlock(kind), paragraph()] : converted({ ...block, props: richProps(block, rest) }, kind);
        if (fits(next, 1)) {
          swap(spot!, spot!.index, 1, next);
          return start(next[next.length - 1]);
        }
      }
      const format = /[*_`~)]/.test(added) ? typedFormat(content.slice(0, caret)) : null;
      if (format) {
        const { start: at, text, format: look } = format;
        const inner = sliceRich(after, at + content.slice(at, caret).indexOf(text), at + content.slice(at, caret).indexOf(text) + text.length);
        const styled: RichSlice = { content: text, marks: [...inner.marks, { start: 0, end: text.length, ...look }] };
        patch(node, richProps(block, joinRich(joinRich(sliceRich(after, 0, at), styled), rest), line));
        return focus(keyOf(target), at + text.length);
      }
    }
    const state = get();
    patch(node, richProps(block, after, line), `write:${keyOf(target)}`, {
      selection: { start: caret, end: caret },
      choice: 0,
      ...(state.dismissed && !/[/@]/.test(content) ? { dismissed: null } : {}),
    });
  }
  /** A line of a list that gets several at once becomes that many. */
  function spread(block: Block, line: number, content: string) {
    const parts = content.split("\n").map((part) => part.replace(/^\s*(?:[-*•]|\d{1,3}[.)]|\[[ xX]?\])\s+/, "").slice(0, lineLength(block))).filter(Boolean);
    const lines = readLines(block), last = Math.min(line + parts.length, LINE_LIMIT) - 1;
    if (!parts.length) return;
    const next = [...lines.slice(0, line), ...parts.map((part): RichSlice => ({ content: part, marks: [] })), ...lines.slice(line + 1)].slice(0, LINE_LIMIT);
    patch(block.id, lineProps(block, next, (index) => (index <= line ? index : index < line + parts.length ? undefined : index - parts.length + 1)));
    focus(`${block.id}:${last}`, next[last].content.length);
  }
  /** Puts blocks from somewhere else in the place of the selected text. */
  function paste(node: string, from: number, to: number, loose: (LooseBlock | Block)[]) {
    const spot = locate(node), current = spot?.list[spot.index];
    if (!spot || !current || current.id !== node || !loose.length) return;
    const added = loose.map((block) => ("id" in block ? freshCopy(block) : fromLoose(block)));
    if (current.type !== "text") return void insertAfter(node, added);
    const rich = readRich(current), head = sliceRich(rich, 0, from), tail = sliceRich(rich, to);
    const flows = (block: Block) => block.type === "text" && !block.props.textStyle;
    if (head.content.trim()) {
      if (flows(added[0])) added[0] = { ...current, props: { ...current.props, ...richProps(current, joinRich(head, readRich(added[0]))) } };
      else added.unshift({ ...current, props: { ...current.props, ...richProps(current, head) } });
    }
    const last = added[added.length - 1];
    let caret = lastField(last);
    if (tail.content.trim()) {
      if (last.type === "text") added[added.length - 1] = { ...last, props: { ...last.props, ...richProps(last, joinRich(readRich(last), tail)) } };
      else {
        const rest = paragraph();
        added.push({ ...rest, props: richProps(rest, tail) });
      }
    } else if (!caret) {
      added.push(paragraph());
      caret = lastField(added[added.length - 1]);
    }
    if (!fits(added, 1)) return;
    swap(spot, spot.index, 1, added, { active: caret ? caret.key.split(":")[0] : null, target: null });
    if (caret) focus(caret.key, caret.length);
  }
  /** Enter: what is after the cursor starts a new paragraph. */
  function split(id: string, at: number, to = at) {
    const spot = locate(id), block = spot?.list[spot.index];
    if (!spot || !block || block.id !== id) return;
    const rich = readRich(block), look = { ...block.props };
    const heading = block.props.textStyle === "section" || block.props.textStyle === "subsection";
    // At the start of a heading the line goes above it, and the heading stays what it is.
    if (heading && !at && !to && rich.content) return void swap(spot, spot.index, 0, [paragraph()]);
    const head: Block = { ...block, props: { ...look, ...richProps(block, sliceRich(rich, 0, at)) } };
    const tail = paragraph();
    tail.props = { ...(heading ? {} : look), ...richProps(tail, sliceRich(rich, to)) };
    if (!fits([tail])) return;
    swap(spot, spot.index, 1, [head, tail], { active: tail.id });
    focus(tail.id);
  }
  /** Delete at the start of a block: it joins the one before. */
  function mergeUp(id: string) {
    const spot = locate(id), block = spot?.list[spot.index];
    if (!spot || !block) return;
    if (block.props.textStyle || block.props.backgroundColor || block.props.borderColor)
      return patch(id, { textStyle: undefined, backgroundColor: undefined, borderColor: undefined });
    const empty = isBlankText(block), previous = spot.list[spot.index - 1];
    if (!previous) {
      const above = neighbour(id, -1);
      if (empty && spot.list.length > 1) swap(spot, spot.index, 1, []);
      return above && focus(above.key, above.length);
    }
    const end = lastField(previous), words = readRich(block);
    if (empty) {
      swap(spot, spot.index, 1, [], { active: previous.id, target: null });
      if (end) focus(end.key, end.length);
    } else if (previous.type === "separator") swap(spot, spot.index - 1, 1, []);
    else if (previous.type === "text" || previous.type === "callout" || previous.type === "list" || previous.type === "checklist") {
      const line = previous.type === "list" || previous.type === "checklist" ? readLines(previous).length - 1 : undefined;
      const before = readRich(previous, line), joined = joinRich(before, words);
      // Two long texts may not fit in one, and nothing written can be lost.
      if (joined.content.length > (line === undefined ? TEXT_LIMIT : lineLength(previous))) return focus(end!.key, end!.length);
      swap(spot, spot.index - 1, 2, [{ ...previous, props: { ...previous.props, ...richProps(previous, joined, line) } }], { active: previous.id });
      focus(end!.key, before.content.length);
    } else if (end) focus(end.key, end.length);
    else set({ active: previous.id });
  }
  /** Leaves a list from its empty last line, or puts a paragraph after any block. */
  function continueBelow(from: string, patchBefore?: Record<string, unknown>) {
    const added = paragraph(), spot = locate(from);
    if (!spot || !fits([added])) return;
    const block = spot.list[spot.index];
    swap(spot, spot.index, 1, [patchBefore ? { ...block, props: { ...block.props, ...patchBefore } } : block, added]);
    start(added);
  }
  /** Pasted blocks after the chosen ones. */
  function continueBelowWith(id: string, loose: (LooseBlock | Block)[]) {
    const added = loose.map((block) => ("id" in block ? freshCopy(block) : fromLoose(block))), at = get().order.indexOf(id);
    if (!added.length || !fits(added)) return;
    swap({ parent: null, list: pageBlocks(get()), index: at, depth: 0 }, at + 1, 0, added);
    pick(added.map((block) => block.id));
  }
  /** Touching the blank part of the page continues writing at its end. */
  function writeAtEnd() {
    const { order, blocks, picked } = get(), last = blocks[order[order.length - 1]];
    if (picked.length) return pick([]);
    if (last.type === "text") {
      set({ active: last.id });
      focus(last.id, textOf(last.props.content).length);
    } else insertAfter(last.id, [paragraph()]);
  }
  /** Field before or after another, skipping those that are folded. */
  function neighbour(key: string, by: 1 | -1): FieldSpot | undefined {
    const state = get();
    const fields = [{ key: TITLE, length: state.title.length }, ...pageBlocks(state).flatMap(fieldsOf)].filter((field) => inputs.has(field.key));
    const at = fields.findIndex((field) => field.key === key);
    return at < 0 ? undefined : fields[at + by];
  }
  /** Moves the cursor to the field above or below when it cannot go further inside its own. */
  function step(key: string, by: 1 | -1) {
    const next = neighbour(key, by);
    if (next) focus(next.key, by > 0 ? 0 : next.length);
  }

  return {
    ...store,
    register,
    focus,
    /** Field that a drawn element belongs to. */
    fieldNode: (key: string): unknown => inputs.get(key),
    fieldOf: (node: unknown) => [...inputs].find(([, input]) => input === node)?.[0],
    measure: (id: string, top: number, height: number) => void places.set(id, { top, height }),
    placeOf: (id: string) => places.get(id),
    edit,
    patch,
    change,
    write,
    paste,
    split,
    mergeUp,
    continueBelow,
    continueBelowWith,
    writeAtEnd,
    step,
    insertAfter,
    remove,
    move,
    nudge,
    takeOut,
    addKind,
    addBlocks,
    convert,
    save,
    currentDraft,
    locate,
    duplicate: (id: string) => {
      const block = blockAt(get(), id);
      return !!block && insertAfter(id, [freshCopy(block)]);
    },
    pick,
    togglePick: (id: string) => pick(get().picked.includes(id) ? get().picked.filter((item) => item !== id) : [...get().picked, id]),
    /** Everything between the last chosen block and this one. */
    pickUntil: (id: string) => {
      const { order, picked, active } = get(), from = order.indexOf(picked.at(-1) ?? rootOf(active ?? "") ?? id), to = order.indexOf(id);
      const range = order.slice(Math.min(from, to), Math.max(from, to) + 1);
      pick([...new Set([...picked, ...(from > to ? range.reverse() : range)])]);
    },
    pickedBlocks,
    extendPick,
    movePicked,
    removePicked,
    duplicatePicked: () => {
      const { order } = get(), copies = pickedBlocks().map(freshCopy);
      if (!copies.length || !fits(copies)) return;
      const at = Math.max(...get().picked.map((id) => order.indexOf(id)));
      swap({ parent: null, list: pageBlocks(get()), index: at, depth: 0 }, at + 1, 0, copies);
      pick(copies.map((block) => block.id));
    },
    convertPicked: (kind: BlockKind) => editPicked((blocks) => blocks.flatMap((block) => converted(block, kind))),
    /** Puts them inside one that can be folded. */
    foldPicked: () => editPicked((blocks) => [makeBlock("container", { layout: "toggle", title: "", open: true }, blocks)], false),
    paintPicked: (props: Record<string, unknown>) => editPicked((blocks) => blocks.map((block) => ({ ...block, props: { ...block.props, ...props } }))),
    undo,
    redo,
    setTitle: (title: string) => edit(() => ({ title }), "title", { problems: without(get().problems, TITLE) }),
    setCoverFocus: (focus: number) => edit(() => ({ focus }), "cover"),
    setLook: (look: PageStyle, tag = "look") => edit(() => ({ look }), tag),
    meta: (values: Partial<EntryDraft>) => {
      set((state) => ({ draft: { ...state.draft, ...values } }));
      touch();
    },
    /** Starts over a blank page as another kind of Entry. */
    setFormat: (format: EntryFormat) => {
      const blocks = starterBlocks(format);
      edit(() => inOrder(blocks), "", { draft: { ...get().draft, format }, problems: {}, active: null, target: null });
      focus(TITLE, get().title.length);
    },
    /** A design takes the place of a blank page, or goes at the end of what is written. */
    applyDesign: (design: Block[], title = "") => {
      const state = get(), blank = isUntouched(pageBlocks(state));
      const added = design.filter((block) => !isExtra(block)).map(freshCopy), extras = readExtras(design);
      if (!added.length || !fits(added, blank ? countBlocks(pageBlocks(state)) : 0)) return false;
      edit((page) => ({
        ...inOrder(blank ? added : [...pageBlocks(page), ...added]),
        title: page.title || title,
        ...(blank && Object.keys(extras.look).length ? { look: extras.look } : {}),
      }));
      start(added[0]);
      return true;
    },
    openPanel: (kind: "menu" | "notice", id: string) => {
      Keyboard.dismiss();
      set({ panel: { kind, id }, active: id, picked: [] });
    },
    /** The cursor, or a touch, has reached this block. */
    enterField: (id: string | null, target: Target | null) => {
      const state = get();
      if (state.active !== id || state.picked.length || state.target?.node !== target?.node || state.target?.line !== target?.line) set({ active: id, target, picked: [], choice: 0 });
    },
    /** Nothing more is written to the draft: it has been published or discarded. */
    finish: () => {
      finished = true;
      clearTimeout(timer);
    },
    resume: () => {
      finished = false;
    },
  };
}

/** The same words as another kind of block. What a folded block held comes out after it. */
function converted(block: Block, kind: BlockKind): Block[] {
  const { props, children } = block;
  const lines: RichSlice[] =
    block.type === "quote" ? [{ content: textOf(props.text), marks: [] }]
    : block.type === "list" || block.type === "checklist" ? readLines(block)
    : block.type === "container" ? [{ content: textOf(props.title), marks: [] }]
    : [readRich(block)];
  const next = createBlock(kind);
  const inner = children.length && !children.every(isBlankText) ? children : [];
  if (next.type === "list" || next.type === "checklist") {
    const parts = lines.flatMap((line) => {
      let from = 0;
      return line.content.split("\n").map((part) => {
        const slice = sliceRich(line, from, from + part.length);
        from += part.length + 1;
        return slice;
      });
    });
    if (parts.length <= LINE_LIMIT && parts.every((part) => part.content.length <= lineLength(next))) return [{ ...next, props: { ...next.props, ...lineProps(next, parts) } }, ...inner];
    return [block];
  }
  const joined = lines.reduce((all, line) => joinRich(joinRich(all, { content: "\n", marks: [] }), line));
  if (kind === "toggle" || kind === "spoiler") {
    const { content } = joined, cut = content.indexOf("\n") >= 0 ? content.indexOf("\n") : content.length, limit = kind === "toggle" ? 240 : 120;
    if (cut > limit) return [{ ...next, children: [{ ...paragraph(), props: richProps(paragraph(), joined) }, ...inner] }];
    const rest = sliceRich(joined, cut + 1), body = paragraph();
    return [{ ...next, props: { ...next.props, title: content.slice(0, cut) }, children: rest.content ? [{ ...body, props: richProps(body, rest) }, ...inner] : inner.length ? inner : [body] }];
  }
  if (kind === "quote") return joined.content.length > 2000 ? [block] : [{ ...next, props: { ...next.props, text: joined.content } }, ...inner];
  if (kind === "code") return [{ ...next, props: { content: joined.content } }, ...inner];
  return [{ ...next, props: { ...next.props, ...richProps(next, joined) } }, ...inner];
}

export interface OpenMenu { kind: "blocks" | "mentions"; query: string; start: number; end: number }
/** Menu asked for with `/` or `@` right before the cursor, or null. */
export function openMenu(state: ComposerState): OpenMenu | null {
  const { target, selection, dismissed, active } = state;
  if (!target || target.node !== active || selection.start !== selection.end || dismissed === keyOf(target)) return null;
  const block = blockAt(state, target.node);
  if (!block) return null;
  const { content } = readRich(block, target.line), end = Math.min(selection.end, content.length), before = content.slice(Math.max(0, end - 40), end);
  const slash = target.line === undefined && block.type === "text" ? /(?:^|\s)\/([\p{L}\d][\p{L}\d ]{0,24})?$/u.exec(before) : null;
  if (slash) return { kind: "blocks", query: slash[1] ?? "", start: end - (slash[1]?.length ?? 0) - 1, end };
  const at = /(?:^|[\s(«"¿¡])@([\p{L}\d][\p{L}\d _'-]{0,28})?$/u.exec(before);
  return at && { kind: "mentions", query: at[1] ?? "", start: end - (at[1]?.length ?? 0) - 1, end };
}
export const dismissMenu = (composer: Composer) => {
  const { target } = composer.getState();
  if (target) composer.setState({ dismissed: keyOf(target) });
};
/** Writes something that leads to its page in the place of what was typed after `@`. */
export function mention(composer: Composer, menu: OpenMenu, name: string, ref: string) {
  const { target } = composer.getState(), block = blockAt(composer.getState(), target?.node);
  if (!target || !block) return;
  const words = readRich(block, target.line), named: TextMark = { start: 0, end: name.length, ref };
  const tail = sliceRich(words, menu.end), gap = /^\s/.test(tail.content) ? "" : " ";
  const next = joinRich(joinRich(sliceRich(words, 0, menu.start), { content: name + gap, marks: [named] }), tail);
  composer.patch(target.node, richProps(block, next, target.line));
  composer.focus(keyOf(target), menu.start + name.length + 1);
}
export const targetKey = keyOf;

/** Saving an edition that changed nothing would leave a useless draft behind. */
export const sameAsEntry = (draft: EntryDraft, entry: SocialEntry) =>
  (["title", "body", "category", "spaceId", "channelId", "audience", "unlockPrice"] as const).every((key) => (draft[key] ?? null) === (entry[key] ?? null)) &&
  (draft.cover ?? null) === (entry.cover ?? null) &&
  JSON.stringify([draft.tags ?? [], draft.collaborators ?? []]) === JSON.stringify([entry.tags ?? [], entry.collaborators ?? []]);

const ComposerContext = createContext<Composer | null>(null);
export const ComposerProvider = ComposerContext.Provider;
export function useComposer(): Composer {
  const composer = useContext(ComposerContext);
  if (!composer) throw new Error("ComposerProvider required");
  return composer;
}
export function useCompose<T>(selector: (state: ComposerState) => T): T {
  return useStore(useComposer(), useShallow(selector));
}
