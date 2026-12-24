export interface TextMark {
  start: number;
  end: number;
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  strike?: boolean;
  code?: boolean;
  color?: string;
  /** Address the words lead to. */
  link?: string;
  /** Something of Nhur the words name, as `entry:<id>`. See `refKinds`. */
  ref?: string;
}
const markKeys = ["bold", "italic", "underline", "strike", "code"] as const;
export type MarkKey = (typeof markKeys)[number];
export type MarkValue = "color" | "link" | "ref";
const markValues: MarkValue[] = ["color", "link", "ref"];
const says = (mark: TextMark) => [...markKeys, ...markValues].some((key) => mark[key]);

export const refKinds = ["entry", "wiki", "mask", "member"] as const;
export type RefKind = (typeof refKinds)[number];
export function readRef(value: unknown): { kind: RefKind; id: string } | null {
  const match = typeof value === "string" ? /^(entry|wiki|mask|member):([\w:.-]{1,128})$/.exec(value) : null;
  return match && { kind: match[1] as RefKind, id: match[2] };
}
export function isWebAddress(value: unknown): value is string {
  if (typeof value !== "string" || value.length > 2048) return false;
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password;
  } catch {
    return false;
  }
}

/** Text with its formats, on its own. */
export interface RichSlice { content: string; marks: TextMark[] }
export const sliceRich = ({ content, marks }: RichSlice, from: number, to = content.length): RichSlice => ({
  content: content.slice(from, to),
  marks: marks.flatMap((mark) => {
    const start = Math.max(mark.start, from) - from, end = Math.min(mark.end, to) - from;
    return start < end ? [{ ...mark, start, end }] : [];
  }),
});
export const joinRich = (first: RichSlice, second: RichSlice): RichSlice => ({
  content: first.content + second.content,
  marks: [
    ...first.marks,
    ...second.marks.map((mark) => ({ ...mark, start: mark.start + first.content.length, end: mark.end + first.content.length })),
  ].slice(0, 200),
});

export const entryTextStyles = {
  paragraph: { size: 16, bold: false },
  lead: { size: 20, bold: false },
  section: { size: 28, bold: true },
  subsection: { size: 22, bold: true },
  caption: { size: 13, bold: false },
} as const;

export type EntryTextStyle = keyof typeof entryTextStyles;

export function isEntryTextStyle(value: unknown): value is EntryTextStyle {
  return typeof value === "string" && Object.hasOwn(entryTextStyles, value);
}

export const entryFonts = ["outfit", "system", "serif", "mono"] as const;

export function isEntryInk(value: unknown): value is string {
  return typeof value === "string" && /^#[a-f0-9]{6}$/i.test(value);
}

export function isSelectionMarked(
  marks: TextMark[],
  start: number,
  end: number,
  key: MarkKey,
): boolean {
  if (end <= start) return false;
  let coveredUntil = start;
  for (const mark of marks
    .filter((mark) => mark[key])
    .sort((a, b) => a.start - b.start)) {
    if (mark.start > coveredUntil) break;
    coveredUntil = Math.max(coveredUntil, mark.end);
    if (coveredUntil >= end) return true;
  }
  return false;
}

export function markSelection(
  marks: TextMark[],
  start: number,
  end: number,
  key: MarkKey,
): TextMark[] {
  if (end <= start) return marks;
  const remove = isSelectionMarked(marks, start, end, key);
  const ranges = marks
    .filter((mark) => mark[key])
    .flatMap((mark) => {
      if (!remove || mark.end <= start || mark.start >= end)
        return [{ start: mark.start, end: mark.end }];
      return [
        ...(mark.start < start ? [{ start: mark.start, end: start }] : []),
        ...(mark.end > end ? [{ start: end, end: mark.end }] : []),
      ];
    });
  if (!remove) ranges.push({ start, end });
  const merged: TextMark[] = [];
  for (const range of ranges.sort((a, b) => a.start - b.start)) {
    const previous = merged.at(-1);
    if (previous && range.start <= previous.end)
      previous.end = Math.max(previous.end, range.end);
    else merged.push({ ...range, [key]: true });
  }
  const otherMarks = marks.flatMap((mark) => {
    if (!mark[key]) return [mark];
    const remaining = { ...mark };
    delete remaining[key];
    return says(remaining) ? [remaining] : [];
  });
  const next = [...otherMarks, ...merged];
  return next.length <= 200 ? next : marks;
}

export const colorSelection = (marks: TextMark[], start: number, end: number, color?: string): TextMark[] =>
  color !== undefined && !isEntryInk(color) ? marks : valueSelection(marks, start, end, "color", color);
/** Puts a colour, a link or a reference on part of the text, or takes it off without a value. */
export function valueSelection(marks: TextMark[], start: number, end: number, key: MarkValue, value?: string): TextMark[] {
  if (end <= start) return marks;
  const retained = marks.flatMap((mark) => {
    const current = mark[key];
    if (!current || mark.end <= start || mark.start >= end) return [mark];
    const rest = { ...mark };
    delete rest[key];
    return [
      ...(says(rest) ? [rest] : []),
      ...(mark.start < start ? [{ start: mark.start, end: start, [key]: current }] : []),
      ...(mark.end > end ? [{ start: end, end: mark.end, [key]: current }] : []),
    ];
  });
  if (value) retained.push({ start, end, [key]: value });
  return retained.length <= 200 ? retained : marks;
}
/** Shift marks over a single text replacement; overlapping marks keep the surviving text. */
export function rebaseMarks(
  before: string,
  after: string,
  marks: TextMark[],
): TextMark[] {
  if (before === after) return marks;
  let start = 0;
  while (
    start < before.length &&
    start < after.length &&
    before[start] === after[start]
  )
    start++;
  let end = before.length,
    nextEnd = after.length;
  while (
    end > start &&
    nextEnd > start &&
    before[end - 1] === after[nextEnd - 1]
  ) {
    end--;
    nextEnd--;
  }
  const delta = nextEnd - end;
  return marks
    .flatMap((mark) => {
      if (mark.end <= start) return [mark];
      if (mark.start >= end)
        return [{ ...mark, start: mark.start + delta, end: mark.end + delta }];
      if (mark.start <= start && mark.end >= end)
        return [{ ...mark, end: mark.end + delta }];
      if (mark.start < start) return [{ ...mark, end: start }];
      if (mark.end > end)
        return [{ ...mark, start: nextEnd, end: mark.end + delta }];
      return [];
    })
    .filter((m) => m.end > m.start);
}
export function textSegments(content: string, marks: TextMark[]) {
  const cuts = [
    ...new Set([0, content.length, ...marks.flatMap((m) => [m.start, m.end])]),
  ].sort((a, b) => a - b);
  return cuts.slice(0, -1).map((start, i) => ({
    text: content.slice(start, cuts[i + 1]),
    ...marks
      .filter((m) => m.start <= start && m.end >= cuts[i + 1])
      .reduce(
        (a, m) => ({
          ...a,
          bold: a.bold || m.bold,
          italic: a.italic || m.italic,
          underline: a.underline || m.underline,
          strike: a.strike || m.strike,
          code: a.code || m.code,
          color: m.color ?? a.color,
          link: m.link ?? a.link,
          ref: m.ref ?? a.ref,
        }),
        {} as Partial<TextMark>,
      ),
  }));
}
export function videoEmbed(
  value: string,
): { src: string; url: string; provider: string } | null {
  try {
    const u = new URL(value);
    if (u.protocol !== "https:" || u.username || u.password) return null;
    const host = u.hostname.toLowerCase();
    if (
      ["www.youtube.com", "youtube.com", "m.youtube.com", "youtu.be"].includes(
        host,
      )
    ) {
      const id =
        host === "youtu.be"
          ? u.pathname.slice(1)
          : (u.searchParams.get("v") ??
            u.pathname.match(/^\/(?:shorts|embed)\/([^/]+)$/)?.[1]);
      if (!id || !/^[\w-]{11}$/.test(id)) return null;
      return {
        src: "https://www.youtube-nocookie.com/embed/" + id,
        url: "https://www.youtube.com/watch?v=" + id,
        provider: "YouTube",
      };
    }
    if (
      ["vimeo.com", "www.vimeo.com"].includes(host) &&
      /^\/\d{1,12}$/.test(u.pathname)
    )
      return {
        src: "https://player.vimeo.com/video" + u.pathname,
        url: "https://vimeo.com" + u.pathname,
        provider: "Vimeo",
      };
  } catch {
    /* Invalid URLs remain editable drafts. */
  }
  return null;
}
