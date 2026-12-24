import type { Block } from "@nhur/domain/entities/block";
import { isPictureRef, themeFonts, type PictureRef, type ThemeFont } from "@nhur/domain/social/theme-spec";
import { isEntryInk, readRef } from "./rich-text";

/**
 * Pieces of version 1 of the document added after it was published. Each one is a `container` with its own `layout`,
 * so a reader that does not know it draws its children and nothing breaks. The rule for growing the format is:
 * add layouts and optional props, never change what an existing one means.
 */
export const widgetLayouts = ["toggle", "tabs", "columns", "toc", "ref", "dice", "progress", "countdown", "audio"] as const;
export type WidgetLayout = (typeof widgetLayouts)[number];
/** `effect` block with the look of the page. It draws nothing. */
export const PAGE_EFFECT = "page";
export const TAB_LIMIT = 8;
export const COLUMN_LIMIT = 4;

type Shape = Pick<Block, "type" | "props">;
const record = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);
const words = (value: unknown, max: number) => value === undefined || (typeof value === "string" && value.length <= max);
const amount = (value: unknown, min: number, max: number) => typeof value === "number" && value >= min && value <= max;
const picture = (value: unknown) => value === undefined || value === null || isPictureRef(value);

export const widgetOf = ({ type, props }: Shape): WidgetLayout | null =>
  type === "container" ? (widgetLayouts.find((layout) => layout === props.layout) ?? null) : null;
/** Address of a file: something of this app or a web page. */
export const isFileAddress = (value: unknown): value is PictureRef => isPictureRef(value) && !value.startsWith("asset:");
export const isStoredFile = (value: unknown): value is PictureRef => typeof value === "string" && /^(local|media):[a-f0-9-]{36}$/i.test(value);

const panes = (children: unknown[], min: number, max: number) =>
  children.length >= min && children.length <= max &&
  children.every((pane) => record(pane) && pane.type === "container" && record(pane.props) && pane.props.layout === undefined && words(pane.props.title, 60) && Array.isArray(pane.children) && pane.children.length > 0);
const validDate = (value: unknown) => typeof value === "string" && value.length <= 40 && Number.isFinite(Date.parse(value));

/** Checks of the pieces above. Any other container passes. */
export function validWidget(props: Record<string, unknown>, children: unknown[], draft: boolean): boolean {
  switch (props.layout) {
    case "toggle": return words(props.title, 240) && children.length > 0;
    case "tabs": return panes(children, 1, TAB_LIMIT);
    case "columns":
      return panes(children, 2, COLUMN_LIMIT) &&
        (props.widths === undefined || (Array.isArray(props.widths) && props.widths.length === children.length && props.widths.every((width) => amount(width, 10, 90))));
    case "toc": return !children.length;
    case "ref": return !children.length && words(props.title, 240) && ((draft && props.ref === "") || !!readRef(props.ref));
    case "dice": return !children.length && words(props.label, 80) && typeof props.formula === "string" && props.formula.length <= 20;
    case "progress": return !children.length && words(props.label, 120) && words(props.unit, 12) && amount(props.value, 0, 1_000_000) && amount(props.max, 1, 1_000_000);
    case "countdown": return !children.length && words(props.label, 120) && words(props.done, 120) && ((draft && props.at === "") || validDate(props.at));
    case "audio":
      return !children.length && words(props.label, 240) && words(props.mime, 100) && (props.size === undefined || amount(props.size, 0, 1e9)) &&
        ((draft && props.url === "") || isFileAddress(props.url));
    default: return true;
  }
}
/** Optional looks added to the blocks of always. A look that is not known is drawn as the usual one. */
export function validExtras(type: unknown, props: Record<string, unknown>): boolean {
  switch (type) {
    case "callout": return words(props.icon, 40) && (props.tint === undefined || isEntryInk(props.tint));
    case "quote": return words(props.look, 20) && picture(props.picture);
    case "separator": return words(props.look, 20);
    case "link": return words(props.description, 300) && picture(props.picture);
    case "file": return words(props.mime, 100) && (props.size === undefined || amount(props.size, 0, 1e9));
    default: return true;
  }
}

// ── Page ────────────────────────────────────────────────────────────────────
export const pageWidths = ["narrow", "full"] as const;
export const pageSizes = ["small", "large", "huge"] as const;
export interface PageStyle {
  /** Without it, the text has the width of the place. */
  width?: (typeof pageWidths)[number];
  size?: (typeof pageSizes)[number];
  font?: ThemeFont;
  /** Colour of the sheet, `#RRGGBB`. The ink adapts to it. */
  paper?: string;
  accent?: string;
  /** One emoji that goes before the text. */
  icon?: string;
}
export const pageScale = (size: PageStyle["size"]) => (size === "small" ? 0.9 : size === "large" ? 1.14 : size === "huge" ? 1.3 : 1);
export const isPageBlock = ({ type, props }: Shape) => type === "effect" && props.effect === PAGE_EFFECT;
export const validPage = (props: Record<string, unknown>) =>
  words(props.width, 20) && words(props.size, 20) && words(props.font, 20) && words(props.icon, 16) &&
  [props.paper, props.accent].every((color) => color === undefined || isEntryInk(color));
export function pageStyle(blocks: readonly Shape[]): PageStyle {
  const props = blocks.find(isPageBlock)?.props;
  if (!props) return {};
  const pick = <V,>(options: readonly V[], value: unknown) => options.find((option) => option === value);
  const style: PageStyle = {
    width: pick(pageWidths, props.width),
    size: pick(pageSizes, props.size),
    font: pick(themeFonts, props.font),
    paper: isEntryInk(props.paper) ? props.paper : undefined,
    accent: isEntryInk(props.accent) ? props.accent : undefined,
    icon: typeof props.icon === "string" && props.icon ? props.icon : undefined,
  };
  return Object.fromEntries(Object.entries(style).filter(([, value]) => value !== undefined));
}

// ── Table ───────────────────────────────────────────────────────────────────
export const columnTypes = ["text", "number", "check", "date", "tag", "person"] as const;
export type ColumnType = (typeof columnTypes)[number];
export const columnTotals = ["count", "sum", "average", "min", "max"] as const;
export type ColumnTotal = (typeof columnTotals)[number];
export interface TableColumn { type: ColumnType; total?: ColumnTotal; tags?: { label: string; color: string }[] }
/** What a ticked cell keeps, readable for whoever only sees text. */
export const TICK = "✓";
export const TABLE_ROWS = 50;
export const TABLE_COLUMNS = 8;

export const validColumns = (value: unknown) =>
  value === undefined ||
  (Array.isArray(value) && value.length <= TABLE_COLUMNS &&
    value.every((column) => record(column) && words(column.type, 20) && words(column.total, 20) &&
      (column.tags === undefined || (Array.isArray(column.tags) && column.tags.length <= 24 && column.tags.every((tag) => record(tag) && words(tag.label, 40) && isEntryInk(tag.color))))));
/** One column for each cell of the first row. Tables written before the types existed are all text. */
export function tableColumns(props: Record<string, unknown>): TableColumn[] {
  const stored = Array.isArray(props.columns) ? (props.columns as Partial<TableColumn>[]) : [];
  return ((props.rows as string[][])[0] ?? []).map((_, index) => {
    const { type, total, tags } = stored[index] ?? {};
    return {
      type: columnTypes.find((item) => item === type) ?? "text",
      ...(columnTotals.some((item) => item === total) ? { total } : {}),
      ...(tags ? { tags } : {}),
    };
  });
}
/** Reads `1.234,5`, `1234.5` and amounts with their unit. */
export function cellNumber(text: string): number | null {
  const digits = /-?\d[\d.,]*/.exec(text.replace(/\s/g, ""))?.[0];
  if (!digits) return null;
  const plain = digits.includes(",") ? digits.replace(/\./g, "").replace(",", ".") : /^-?\d{1,3}(\.\d{3})+$/.test(digits) ? digits.replace(/\./g, "") : digits;
  const value = Number(plain);
  return Number.isFinite(value) ? value : null;
}
export const cellTags = (text: string) => text.split(",").map((tag) => tag.trim()).filter(Boolean);
const collator = new Intl.Collator("es", { numeric: true, sensitivity: "base" });
/** Order of the rows, as positions of the original. Empty cells always go last. */
export function sortedRows(rows: readonly string[][], column: number, type: ColumnType, descending: boolean): number[] {
  const side = descending ? -1 : 1;
  return rows.map((_, index) => index).sort((a, b) => {
    const first = rows[a][column], second = rows[b][column];
    if (type === "check") return (Number(!!second) - Number(!!first)) * side;
    if (!first || !second) return Number(!first) - Number(!second);
    if (type === "number") return ((cellNumber(first) ?? 0) - (cellNumber(second) ?? 0)) * side;
    // Dates are kept as `YYYY-MM-DD`, which sorts by itself.
    return collator.compare(first, second) * side;
  });
}
export function columnTotal(rows: readonly string[][], column: number, { type, total }: TableColumn): string | null {
  if (!total) return null;
  const cells = rows.map((row) => row[column]).filter(Boolean);
  if (total === "count") return type === "check" ? `${cells.length} de ${rows.length}` : String(cells.length);
  const numbers = cells.flatMap((cell) => cellNumber(cell) ?? []);
  if (!numbers.length) return "—";
  const sum = numbers.reduce((all, value) => all + value, 0);
  const value = total === "sum" ? sum : total === "average" ? sum / numbers.length : total === "min" ? Math.min(...numbers) : Math.max(...numbers);
  return value.toLocaleString("es-ES", { maximumFractionDigits: 2 });
}
