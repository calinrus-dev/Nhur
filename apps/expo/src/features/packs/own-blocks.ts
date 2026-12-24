import { blocksToText, textToBlocks } from "@nhur/blocks";
import { pieceSummary, type Block, type PieceSource } from "@nhur/domain";
import { kindInfo } from "@/features/compose/block-kinds";
import type { Composer } from "@/features/compose/composer";
import { freshCopy, isExtra, kindOf, textOf } from "@/features/compose/document";
import { isFile } from "@/features/library/files";
import { useSocialSelector } from "@/features/social/social-context";
import type { IconName } from "@/ui";
import { openPasteSheet } from "./sheets";

const copies = (body: string) => textToBlocks(body).filter((block) => !isExtra(block)).map(freshCopy);
/** Blocks that this person has kept, one or several together. They are only read when one is used. */
export function useOwnBlocks(): { id: string; title: string; detail: string; icon: IconName; blocks: () => Block[] }[] {
  const single = useSocialSelector((s) => (s.blockTemplates ?? []).filter((item) => !item.archived && !isFile(item) && item.block.type !== "effect"));
  const several = useSocialSelector((s) => s.savedPieces);
  return [
    ...single.map(({ id, title, block }) => ({ id, title, detail: kindInfo[kindOf(block)].label, icon: kindInfo[kindOf(block)].icon, blocks: () => [freshCopy(block)] })),
    ...(several ?? []).flatMap(({ id, title, archived, piece }) => (piece.kind === "blocks" && !archived ? [{ id, title, detail: pieceSummary(piece), icon: "blocks" as const, blocks: () => copies(piece.content.body) }] : [])),
  ];
}
/** Blocks and pages copied anywhere in Nhur, to put them where the cursor is. */
export const pasteHere = (composer: Composer) =>
  openPasteSheet({ spaceId: composer.getState().draft.spaceId, insert: (body) => composer.addBlocks(copies(body)) });
/** Some blocks as something that can be copied, kept or collected in a pack. */
export function blocksSource(blocks: Block[], spaceId: string | null): Extract<PieceSource, { kind: "blocks" }> {
  const words = blocks.map(({ props }) => textOf(props.title) || textOf(props.content) || textOf(props.text) || textOf(props.question) || textOf(props.label)).find((text) => text.trim());
  const name = words?.trim().split("\n")[0].slice(0, 60) || (blocks.length ? kindInfo[kindOf(blocks[0])].label : "Bloques");
  return { kind: "blocks", name, body: blocksToText(blocks), spaceId };
}
