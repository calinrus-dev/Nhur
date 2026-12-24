import { blocksToText, textToBlocks } from "@nhur/blocks";
import type { Block } from "@nhur/domain";
import { parseLegacyEntry } from "./legacy-entry-format";

test("imports repeated and combined markers with line breaks and emoji intact", () => {
  const imported = parseLegacyEntry("[c][B] Capítulo 🌒\r\n[bC] Dos\r\n\r[Sui] Cambios\n");
  expect(imported).toEqual([
    { content: " Capítulo 🌒\n Dos", align: "center", bold: true },
    { content: "" },
    { content: " Cambios", italic: true, strike: true, underline: true },
    { content: "" },
  ]);
  const blocks: Block[] = imported.map((props, index) => ({
    id: String(index), type: "text", props, children: [],
  }));
  expect(textToBlocks(blocksToText(blocks))).toEqual(blocks);
});

test("keeps unknown, incomplete and inline markers as literal text", () => {
  const input = "[OC] [B] Ficha\nFicha [B] aquí\n[B]\n[B][C]  ";
  expect(parseLegacyEntry(input)).toEqual([{ content: input }]);
  expect(parseLegacyEntry(" \r\n\t")).toEqual([]);
});
