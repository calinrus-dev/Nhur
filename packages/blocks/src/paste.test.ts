import type { Block } from "@nhur/domain/entities/block";
import { blocksToMarkdown, htmlToBlocks, inlineMarkdown, markdownToBlocks, typedFormat, type LooseBlock } from "./paste";
import { validateBlocks } from "./serializer";

const whole = (blocks: LooseBlock[]): Block[] => blocks.map((block, index) => ({ id: String(index), children: [], ...block }));

it("reads the formats of a line of Markdown", () => {
  expect(inlineMarkdown("Hola **mundo** y [web](https://nhur.app)")).toEqual({
    content: "Hola mundo y web",
    marks: [{ start: 5, end: 10, bold: true }, { start: 13, end: 16, link: "https://nhur.app" }],
  });
  expect(inlineMarkdown("snake_case_name y 2 * 3 * 4").marks).toEqual([]);
});
it("turns a Markdown document into blocks that can be published", () => {
  const blocks = markdownToBlocks("# Guía\n\nPrimera línea\nsegunda\n\n- uno\n- **dos**\n\n1. a\n2. b\n\n- [x] hecho\n- [ ] falta\n\n> cita\n\n---\n\n```ts\nconst a = 1;\n```\n\n| A | B |\n|---|---|\n| 1 | 2 |");
  expect(blocks.map((block) => block.type)).toEqual(["text", "text", "list", "list", "checklist", "quote", "separator", "code", "table"]);
  expect(blocks[1].props.content).toBe("Primera línea\nsegunda");
  expect(blocks[2].props).toEqual({ items: ["uno", "dos"], ordered: false, itemMarks: [[], [{ start: 0, end: 3, bold: true }]] });
  expect(blocks[8].props.rows).toEqual([["A", "B"], ["1", "2"]]);
  expect(validateBlocks(whole(blocks))).toBe(true);
});
it("reads what word processors and pages put on the clipboard", () => {
  const blocks = htmlToBlocks(
    '<meta charset="utf-8"><b style="font-weight:normal"><h1>Título</h1><p>Un <span style="font-weight:700">texto</span> &amp; <a href="https://a.com">enlace</a></p>' +
    "<ul><li><p>uno</p></li><li>dos</li></ul><script>alert(1)</script><table><tr><th>A</th><th>B</th></tr><tr><td>1</td><td>2</td></tr></table></b>",
  );
  expect(blocks.map((block) => block.type)).toEqual(["text", "text", "list", "table"]);
  expect(blocks[0].props).toEqual({ content: "Título", textStyle: "section" });
  expect(blocks[1].props.content).toBe("Un texto & enlace");
  expect(blocks[1].props.marks).toEqual([{ start: 3, end: 8, bold: true }, { start: 11, end: 17, link: "https://a.com" }]);
  expect(blocks[2].props.items).toEqual(["uno", "dos"]);
  expect(blocks[3].props).toMatchObject({ header: true, rows: [["A", "B"], ["1", "2"]] });
});
it("closes a format with the last letter typed", () => {
  expect(typedFormat("Muy **bien**")).toEqual({ start: 4, text: "bien", format: { bold: true } });
  expect(typedFormat("**bien*")).toBeNull();
  expect(typedFormat("2 * 3 *")).toBeNull();
});
it("copies blocks as Markdown that reads back the same", () => {
  const source = "# Guía\n\nUn **texto**\n\n- uno\n- dos";
  expect(blocksToMarkdown(whole(markdownToBlocks(source)))).toBe(source);
});
