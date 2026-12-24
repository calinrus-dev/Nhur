import {
  colorSelection,
  entryTextStyles,
  isEntryTextStyle,
  isSelectionMarked,
  markSelection,
  valueSelection,
  type EntryTextStyle,
  type MarkKey,
  type RichSlice,
} from "@nhur/blocks";
import type { Block } from "@nhur/domain";
import { toast } from "@/ui";
import { blockAt, targetKey, type Composer, type ComposerState, type Target } from "./composer";
import { readRich, richProps, textOf } from "./document";

export type { MarkKey };
export type Align = "left" | "center" | "right" | "justify";
export const aligns: Align[] = ["left", "center", "right", "justify"];

interface Current extends RichSlice { target: Target; node: Block; start: number; end: number }
/** Text with format that has the cursor, and what is selected in it. */
function current(state: ComposerState): Current | null {
  const { target, selection, active } = state;
  const node = target && target.node === active ? blockAt(state, active) : undefined;
  if (!target || !node) return null;
  const { content, marks } = readRich(node, target.line);
  return { target, node, content, marks, start: Math.min(selection.start, content.length), end: Math.min(selection.end, content.length) };
}
const styleOf = (node: Block): EntryTextStyle => (isEntryTextStyle(node.props.textStyle) ? node.props.textStyle : "paragraph");
/** Lines of a list have no format of their own: all of it is in their marks. */
const whole = ({ node, target }: Current, key: MarkKey) =>
  key !== "code" && target.line === undefined && Boolean(node.props[key] ?? (key === "bold" && entryTextStyles[styleOf(node)].bold));

export interface Format extends Record<MarkKey, boolean> { textStyle: EntryTextStyle; font: string; align: Align; color?: string; link?: string; selecting: boolean; isText: boolean }
/** Format under the cursor. Null where text has none, such as a table. */
export function readFormat(state: ComposerState): Format | null {
  const at = current(state);
  if (!at) return null;
  const { node, marks, start, end } = at, { props } = node;
  const on = (key: MarkKey) => whole(at, key) || isSelectionMarked(marks, start, end, key);
  const under = marks.findLast((mark) => mark.color && mark.start <= start && mark.end >= end && end > start)?.color;
  return {
    bold: on("bold"), italic: on("italic"), underline: on("underline"), strike: on("strike"), code: on("code"),
    textStyle: styleOf(node),
    font: textOf(props.font),
    align: aligns.find((align) => align === props.align) ?? "left",
    color: under ?? (typeof props.color === "string" ? props.color : undefined),
    link: marks.find((mark) => mark.link && mark.start <= start && mark.end >= Math.max(end, start))?.link,
    selecting: end > start,
    isText: node.type === "text",
  };
}

const full = () => toast.info("Este bloque ya tiene demasiados cambios de formato. Divídelo en dos.");
/** On the selection, or on the whole text when nothing is selected. */
export function toggleMark(composer: Composer, key: MarkKey) {
  const at = current(composer.getState());
  if (!at) return;
  const { target, node, content, marks } = at, all = whole(at, key), selecting = at.end > at.start;
  if (!selecting && target.line === undefined && key !== "code") return composer.patch(node.id, { [key]: !all });
  const start = selecting ? at.start : 0, end = selecting ? at.end : content.length;
  if (end <= start) return;
  // Taking it off a part of a block that has it everywhere needs it written as a mark first.
  const base = all ? [...marks, { start: 0, end: content.length, [key]: true }] : marks;
  const next = markSelection(base, start, end, key);
  if (next === base) return full();
  composer.patch(node.id, { ...richProps(node, { content, marks: next }, target.line), ...(all ? { [key]: false } : {}) });
}
export function paintText(composer: Composer, color: string | undefined) {
  const at = current(composer.getState());
  if (!at) return;
  const { target, node, content, marks, start, end } = at, tag = `color:${node.id}`;
  if (end <= start) return composer.patch(node.id, { color }, tag);
  const next = colorSelection(marks, start, end, color);
  if (next === marks && marks.length >= 199) return full();
  composer.patch(node.id, richProps(node, { content, marks: next }, target.line), tag);
}
/** Word around the cursor when nothing is selected. */
export function linkRange(state: ComposerState): { start: number; end: number; text: string; link: string } | null {
  const at = current(state);
  if (!at) return null;
  const { content, marks } = at;
  const linked = marks.find((mark) => mark.link && mark.start <= at.start && mark.end >= at.end);
  let { start, end } = linked ?? at;
  if (start === end) {
    while (start > 0 && /\S/.test(content[start - 1])) start--;
    while (end < content.length && /\S/.test(content[end])) end++;
  }
  return { start, end, text: content.slice(start, end), link: linked?.link ?? "" };
}
/** Links that stretch, or writes the address where there are no words. */
export function setLink(composer: Composer, range: { start: number; end: number }, link: string | undefined) {
  const at = current(composer.getState());
  if (!at) return;
  const { target, node } = at, { start } = range, empty = range.end <= start;
  const words = empty && link ? link.replace(/^https:\/\/(www\.)?/, "").replace(/\/$/, "") : "";
  const content = at.content.slice(0, start) + words + at.content.slice(start), end = empty ? start + words.length : range.end;
  const marks = empty ? at.marks.map((mark) => (mark.start >= start ? { ...mark, start: mark.start + words.length, end: mark.end + words.length } : mark.end > start ? { ...mark, end: mark.end + words.length } : mark)) : at.marks;
  composer.patch(node.id, richProps(node, { content, marks: valueSelection(marks, start, end, "link", link) }, target.line));
  composer.focus(targetKey(target), end);
}
export function setLook(composer: Composer, look: { textStyle?: EntryTextStyle; font?: string | null; align?: Align }) {
  const at = current(composer.getState());
  if (!at) return;
  composer.patch(at.node.id, {
    ...(look.textStyle ? { textStyle: look.textStyle === "paragraph" ? undefined : look.textStyle, bold: undefined, fontSize: undefined } : {}),
    ...(look.font !== undefined ? { font: look.font ?? undefined } : {}),
    ...(look.align ? { align: look.align === "left" ? undefined : look.align } : {}),
  });
}
/** Returns the cursor to where it was after choosing in a panel. */
export function backToText(composer: Composer) {
  const { target, selection } = composer.getState();
  if (target) composer.focus(targetKey(target), selection.start, selection.end);
}
