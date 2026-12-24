import {
  colorSelection,
  markSelection,
  rebaseMarks,
  textSegments,
  videoEmbed,
} from "./rich-text";
import { blocksToText, entryPlainText } from "./serializer";
it("combines overlapping formats and toggles the same selection", () => {
  const marks = markSelection(markSelection([], 0, 4, "bold"), 2, 6, "italic");
  expect(textSegments("abcdef", marks)).toMatchObject([
    { text: "ab", bold: true },
    { text: "cd", bold: true, italic: true },
    { text: "ef", italic: true },
  ]);
  expect(markSelection(marks, 0, 4, "bold")).toEqual([
    { start: 2, end: 6, italic: true },
  ]);
});
it("preserves marked text after inserting or removing text ahead of it", () => {
  const marks = [{ start: 5, end: 10, bold: true }];
  expect(rebaseMarks("Hola mundo", "Eh, Hola mundo", marks)).toEqual([
    { start: 9, end: 14, bold: true },
  ]);
  expect(rebaseMarks("Hola mundo", "mundo", marks)).toEqual([
    { start: 0, end: 5, bold: true },
  ]);
});
it("removes marks from part of a combined selection without removing other formats", () => {
  const marks = markSelection(
    [
      { start: 0, end: 3, bold: true, italic: true },
      { start: 3, end: 6, bold: true },
    ],
    1,
    5,
    "bold",
  );
  expect(textSegments("abcdef", marks)).toEqual([
    { text: "a", bold: true, italic: true },
    { text: "bc", italic: true },
    { text: "de" },
    { text: "f", bold: true },
  ]);
});
it("keeps existing formatting when another operation would exceed the mark budget", () => {
  const marks = Array.from({ length: 200 }, (_, index) => ({
    start: index,
    end: index + 1,
    bold: true,
  }));
  expect(markSelection(marks, 200, 201, "italic")).toBe(marks);
});
it("merges adjacent marks without consuming separate budget slots", () => {
  let marks: ReturnType<typeof markSelection> = [];
  for (let i = 0; i < 250; i++) marks = markSelection(marks, i, i + 1, "bold");
  expect(marks).toEqual([{ start: 0, end: 250, bold: true }]);
});
it("recolors the selected part and keeps color when a boolean style is toggled off", () => {
  const base = [{ start: 0, end: 3, bold: true, color: "#EEECE5" }];
  const recolored = colorSelection(base, 1, 2, "#79DAE8");
  const marks = markSelection(recolored, 1, 2, "bold");
  expect(textSegments("abc", marks)).toMatchObject([
    { text: "a", bold: true, color: "#EEECE5" },
    { text: "b", bold: undefined, color: "#79DAE8" },
    { text: "c", bold: true, color: "#EEECE5" },
  ]);
  expect(
    textSegments("abc", colorSelection(marks, 1, 2))[1].color,
  ).toBeUndefined();
});
it("rebases a replacement across the start of a mark without styling the inserted prefix", () => {
  expect(
    rebaseMarks("abcdef", "aXYef", [
      { start: 2, end: 5, underline: true },
      { start: 1, end: 2, italic: true },
    ]),
  ).toEqual([{ start: 3, end: 4, underline: true }]);
});
it("extracts readable excerpts and normalizes allowed videos", () => {
  const source = blocksToText([
    {
      id: "t",
      type: "table",
      props: {
        rows: [
          ["Nombre", "Valor"],
          ["Nhur", "Cian"],
        ],
      },
      children: [],
    },
  ]);
  expect(entryPlainText(source)).toBe("Nombre · Valor\nNhur · Cian");
  expect(entryPlainText("[nhur:document:v1]\ninvalid")).toBe("");
  expect(
    videoEmbed("https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=3")?.src,
  ).toBe("https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ");
  expect(videoEmbed("https://vimeo.com/123456")?.src).toBe(
    "https://player.vimeo.com/video/123456",
  );
});
