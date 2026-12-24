import { blocksToText, textToBlocks, validateBlocks } from "@nhur/blocks";
import { decodePack, emptySocialState, encodePack, ENTRY_BODY_LIMIT, housePacks, plainPieces, type Block, type PackContent, type Piece, type PieceWikiCategory } from "@nhur/domain";
import { packsDemo } from "@/data/social/demo/packs";
import { forOthers, landed, outside, own, privatePictures } from "./land";

jest.mock("expo-crypto", () => ({ randomUUID: () => "00000000-0000-4000-8000-000000000001" }));

const local = "local:0b0f5a3e-0000-4000-8000-000000000000", media = "media:0b0f5a3e-0000-4000-8000-000000000000";
const block = (id: string, type: Block["type"], props: Block["props"], children: Block[] = []): Block => ({ id, type, props, children });
const pack = (...pieces: Piece[]): PackContent => ({ title: "Prueba", description: "", cover: null, author: "Yo", pieces });
const blocks = (...list: Block[]): Piece => ({ kind: "blocks", name: "Bloques", content: { body: blocksToText(list) } });
const bodyOf = (piece: Piece) => textToBlocks((piece as Extract<Piece, { kind: "blocks" }>).content.body);

it("writes the wikis of the house as documents that can be published", () => {
  const pages = (categories: PieceWikiCategory[]): string[] => categories.flatMap((item) => [...item.pages.map((page) => page.body), ...pages(item.children)]);
  for (const house of housePacks()) {
    for (const piece of plainPieces(house.pieces)) if (piece.kind === "wiki") for (const body of pages(piece.content.categories)) {
      const read = textToBlocks(body);
      expect(read.length).toBeGreaterThan(0);
      expect(validateBlocks(read)).toBe(true);
      expect(body.length).toBeLessThan(ENTRY_BODY_LIMIT);
    }
    expect(forOthers(house).ok).toBe(true);
  }
});
it("leaves out what nobody else could open, also in the middle of a text", () => {
  const mine = pack(blocks(
    block("a", "text", { content: "Hola Bruma", marks: [{ start: 5, end: 10, bold: true, ref: "mask:bruma" }] }),
    block("b", "image", { url: local, alt: "" }),
    block("c", "container", { layout: "toggle", title: "Más" }, [block("d", "image", { url: media, alt: "" })]),
  ));
  const shared = forOthers(mine);
  if (!shared.ok) throw shared.error;
  expect(privatePictures(mine)).toBe(2);
  expect(privatePictures(shared.value)).toBe(0);
  const [text, toggle] = bodyOf(shared.value.pieces[0]);
  expect(text.props.marks).toEqual([{ start: 5, end: 10, bold: true }]);
  expect(toggle.children).toMatchObject([{ type: "text" }]);
});
it("keeps the pictures of the device, and those of a Space only inside it", () => {
  const piece = blocks(block("a", "image", { url: local, alt: "" }), block("b", "image", { url: media, alt: "" }));
  expect(bodyOf(landed([piece], true)[0])).toHaveLength(2);
  expect(bodyOf(landed([piece], false)[0]).map((item) => item.props.url)).toEqual([local]);
});
it("takes the address off a link that is not one, and refuses a body that is not a document", () => {
  const read = decodePack(encodePack(pack(blocks(block("a", "link", { url: "javascript:alert(1)", label: "Pulsa" })))), outside);
  if (!read.ok) throw read.error;
  expect(bodyOf(read.value.pieces[0])[0].props.url).toBe("");
  expect(outside.body('[nhur:document:v1]\n[{"type":"script"}]')).toBeNull();
});
it("starts the demonstration with a library that passes its own checks", () => {
  const state = packsDemo(emptySocialState("demo-v1"));
  expect(landed(state.savedPieces!.map((item) => item.piece), true)).toHaveLength(2);
  expect(forOthers(state.packs![0]).ok).toBe(true);
  expect(own.body("Texto suelto")).toBe("Texto suelto");
});
