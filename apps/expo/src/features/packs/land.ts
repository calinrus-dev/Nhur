import { randomUUID } from "expo-crypto";
import { blocksToMarkdown, blocksToText, isWebAddress, readRef, textToBlocks, widgetOf, type TextMark } from "@nhur/blocks";
import { decodeTheme, encodeTheme, isPictureRef, isSharedPicture, pieceText, readPack, readPiece, type Block, type PackContent, type Piece, type ReadOptions } from "@nhur/domain";

interface Rules { picture: ReadOptions["picture"]; /** Links to things of Nhur, which mean nothing to someone else. */ refs: boolean }
const blank = (): Block => ({ id: randomUUID(), type: "text", props: { content: "" }, children: [] });
const withoutRefs = (marks: unknown) =>
  (marks as TextMark[]).flatMap(({ ref: _ref, ...mark }) => (Object.keys(mark).length > 2 ? [mark] : []));

/** The block without what cannot be seen where it lands, or null if nothing is left of it. */
function clean(block: Block, rules: Rules): Block | null {
  const props = { ...block.props }, stays = (value: unknown) => !isPictureRef(value) || rules.picture(value);
  if (!stays(props.url) || (typeof props.localMediaId === "string" && !rules.picture(`local:${props.localMediaId}`))) return null;
  // The rest of the address is checked by whoever draws it, but a strange one does not even come in.
  if (typeof props.url === "string" && !isPictureRef(props.url) && !isWebAddress(props.url)) {
    if (widgetOf(block) === "audio") return null;
    props.url = "";
  }
  if (!stays(props.picture)) delete props.picture;
  if (Array.isArray(props.images)) props.images = props.images.filter((image: { source: unknown }) => stays(image.source));
  if (!rules.refs) {
    if (widgetOf(block) === "ref" && readRef(props.ref)) return null;
    if (Array.isArray(props.marks)) props.marks = withoutRefs(props.marks);
    if (Array.isArray(props.itemMarks)) props.itemMarks = props.itemMarks.map(withoutRefs);
    if (block.type === "checklist") props.items = (props.items as { marks?: unknown }[]).map((item) => (item.marks ? { ...item, marks: withoutRefs(item.marks) } : item));
  }
  const children = block.children.flatMap((child) => clean(child, rules) ?? []);
  if (block.children.length && !children.length) {
    if (block.type === "locked") return null;
    children.push(blank());
  }
  return { ...block, props, children };
}
/** Checks a document and leaves out what cannot be seen. Null when it is not one. */
const cleanBody = (rules: Rules) => (body: string) => {
  if (!body.trim()) return "";
  const blocks = textToBlocks(body);
  return blocks.length ? blocksToText(blocks.flatMap((block) => clean(block, rules) ?? [])) : null;
};
const reading = (rules: Rules): ReadOptions => ({ picture: rules.picture, body: cleanBody(rules) });

/** For what comes from outside or goes out: nothing that only this device or this account can open. */
export const outside = reading({ picture: isSharedPicture, refs: false });
/** For what this person keeps, with everything they can see. */
export const own = reading({ picture: () => true, refs: true });
// A private picture of a Space cannot be opened from another one. The files of this device go up again with whoever pastes them.
const elsewhere = reading({ picture: (ref) => !ref.startsWith("media:"), refs: true });

/** The pieces as they can be seen in the Space where they land. */
export const landed = (pieces: readonly Piece[], sameSpace: boolean): Piece[] =>
  pieces.flatMap((piece) => {
    const result = readPiece(piece, sameSpace ? own : elsewhere);
    return result.ok ? [result.value] : [];
  });
export const forOthers = (pack: PackContent) => readPack(pack, outside);
const privatePicture = /\b(?:local|media):[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}\b/g;
/** Pictures that nobody else could open. */
export const privatePictures = (value: unknown) => new Set(JSON.stringify(value).match(privatePicture)).size;

/** What other applications get when a piece is copied. A look has its own code, which the studio also reads. */
export const clipboardText = (piece: Piece) =>
  piece.kind === "theme" ? encodeTheme(piece.content.theme) : pieceText(piece, (body) => blocksToMarkdown(textToBlocks(body)));
export function themePiece(code: string): Piece | null {
  const theme = code.includes("nhur-tema:") ? decodeTheme(code) : null;
  return theme?.ok ? { kind: "theme", name: "Aspecto copiado", content: { theme: theme.value } } : null;
}
