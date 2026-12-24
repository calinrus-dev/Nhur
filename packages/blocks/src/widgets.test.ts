import type { Block } from "@nhur/domain/entities/block";
import { blocksToText, entryPlainText, textToBlocks, validateBlocks } from "./serializer";
import { cellNumber, columnTotal, pageStyle, sortedRows, tableColumns } from "./widgets";

const block = (id: string, props: Record<string, unknown>, children: Block[] = [], type: Block["type"] = "container"): Block => ({ id, type, props, children });
const text = (id: string, content: string) => block(id, { content }, [], "text");

it("keeps the pieces of the page in drafts and published Entries", () => {
  const blocks = [
    block("toggle", { layout: "toggle", title: "Más" }, [text("inside", "Dentro")]),
    block("tabs", { layout: "tabs" }, [block("tab", { title: "Uno" }, [text("one", "Primera")])]),
    block("columns", { layout: "columns", widths: [30, 70] }, [block("left", {}, [text("l", "Izquierda")]), block("right", {}, [text("r", "Derecha")])]),
    block("ref", { layout: "ref", ref: "entry:abc", title: "Otra" }),
    block("dice", { layout: "dice", formula: "2d6+1" }),
    block("progress", { layout: "progress", value: 3, max: 10 }),
    block("countdown", { layout: "countdown", at: "2027-01-01T00:00:00Z", label: "Estreno" }),
    block("audio", { layout: "audio", url: "local:68271db1-547a-471a-9477-42bbf94dbdad", label: "Tema" }),
    block("file", { url: "media:68271db1-547a-471a-9477-42bbf94dbdad", label: "Mapa.pdf", size: 2048 }, [], "file"),
    block("page", { effect: "page", paper: "#F5EBD8", font: "serif", width: "narrow" }, [], "effect"),
  ];
  const body = blocksToText(blocks);
  expect(validateBlocks(blocks)).toBe(true);
  expect(textToBlocks(body)).toEqual(blocks);
  expect(entryPlainText(body)).toContain("Más\nDentro");
  expect(pageStyle(blocks)).toEqual({ paper: "#F5EBD8", font: "serif", width: "narrow" });
});
it("rejects broken pieces and leaves room for the ones to come", () => {
  expect(validateBlocks([block("x", { layout: "tabs" }, [text("t", "suelto")])])).toBe(false);
  expect(validateBlocks([block("x", { layout: "ref", ref: "javascript:1" })])).toBe(false);
  expect(validateBlocks([block("x", { layout: "audio", url: "http://a.com/a.mp3" })])).toBe(false);
  expect(validateBlocks([block("x", { layout: "from-the-future" }, [text("t", "Se lee")])])).toBe(true);
});
it("sorts, adds up and reads typed columns", () => {
  const rows = [["b", "1.200,5", "✓"], ["a", "", ""], ["c", "300 €", "✓"]];
  expect(cellNumber("1.200,5")).toBe(1200.5);
  expect(sortedRows(rows, 0, "text", false)).toEqual([1, 0, 2]);
  expect(sortedRows(rows, 1, "number", true)).toEqual([0, 2, 1]);
  expect(columnTotal(rows, 1, { type: "number", total: "sum" })).toBe("1500,5");
  expect(columnTotal(rows, 2, { type: "check", total: "count" })).toBe("2 de 3");
  expect(tableColumns({ rows })).toEqual([{ type: "text" }, { type: "text" }, { type: "text" }]);
});
