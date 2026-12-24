import { create } from "zustand";
import { housePack, type Pack, type Piece, type PieceSource } from "@nhur/domain";

/** Where something is pasted: a Space, one of its groups or Channels, or the page being written. */
export type PasteTarget = { spaceId: string; groupId?: string | null; channelId?: string } 
  | { insert: (body: string) => void; /** Where the page will be published. */ spaceId: string | null };
export type PlaceTarget = Exclude<PasteTarget, { insert: unknown }>;
export interface UseRequest {
  title: string;
  pieces: Piece[];
  target?: PlaceTarget;
  /** Space where they were copied. */
  fromSpaceId?: string | null;
  /** Pack that they come from, to begin a Space with it. */
  packId?: string;
  /** Made by someone else. */
  brought?: boolean;
}
export type PackView =
  | { name: "copy"; source: PieceSource }
  | { name: "paste"; target: PasteTarget }
  | ({ name: "use" } & UseRequest)
  | { name: "pack"; id: string }
  /** Read from a code or a file and not kept yet. */
  | { name: "arrived"; pack: Pack }
  | { name: "edit"; pack: Pack }
  | { name: "bring"; code?: string };
export const usePackSheets = create<{ view: PackView | null; open: boolean; turn: number }>(() => ({ view: null, open: false, turn: 0 }));
export const showPackView = (view: PackView) => usePackSheets.setState(({ turn }) => ({ view, open: true, turn: turn + 1 }));
export const closePackView = () => usePackSheets.setState({ open: false });

/** Copy, keep as a template or add to a pack. It explains why when something cannot be copied. */
export const openCopySheet = (source: PieceSource) => showPackView({ name: "copy", source });
/** What was copied, the templates and the packs that fit there. */
export const openPasteSheet = (target: PasteTarget) => showPackView({ name: "paste", target });
export const openPack = (id: string) => showPackView({ name: "pack", id });
/** Shows what the pieces would add and asks before doing it. Without a target, it asks for the Space too. */
export const openUseSheet = (request: UseRequest) => showPackView({ name: "use", ...request });
/** Reads a pack from a code or a file. With a code, it opens what is in it. */
export const openBringSheet = (code?: string) => showPackView({ name: "bring", code });

export const findPack = (packs: readonly Pack[] | undefined, id: string) => packs?.find((pack) => pack.id === id) ?? housePack(id);
export const isHouse = (pack: Pick<Pack, "id">) => !!housePack(pack.id);
