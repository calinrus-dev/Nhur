import * as Clipboard from "expo-clipboard";
import { randomUUID } from "expo-crypto";
import { ok, type Failure, type Result } from "@nhur/core";
import {
  keepPiece, packLimits, readPack, readPiece, rememberCopy, type Pack, type PackContent, type Piece, type PieceKind, type SocialState,
} from "@nhur/domain";
import { useSocialActions, useSocialSelector, useSocialStore } from "@/features/social/social-context";
import { toast, type IconName } from "@/ui";
import { clipboardText, own } from "./land";

export const pieceIcons: Record<PieceKind | "create", IconName> = {
  create: "spaces", blocks: "blocks", entry: "template", mask: "mask", channel: "hash", channels: "hash", roles: "crown", theme: "palette", home: "home", details: "scrollText", wiki: "book", space: "spaces",
};
export const useOwnPacks = () => useSocialSelector((s) => (s.packs ?? []).filter((pack) => !pack.archived));
export const useSavedPieces = () => useSocialSelector((s) => (s.savedPieces ?? []).filter((item) => !item.archived));

/** Copying and keeping. All of it stays on this device. */
export function usePieces() {
  const { update } = useSocialActions(), store = useSocialStore();
  async function change(edit: (state: SocialState) => SocialState, done?: string): Promise<boolean> {
    const result = await update(edit);
    if (!result.ok) toast.error(result.error.message);
    else if (done) toast.success(done);
    return result.ok;
  }
  const checked = (piece: Piece): Piece | null => {
    const result = readPiece(piece, own);
    if (!result.ok) toast.error(result.error.message);
    return result.ok ? result.value : null;
  };
  async function savePack(pack: Omit<Pack, "id" | "updatedAt"> & { id?: string }, done?: string): Promise<Pack | null> {
    const read: Result<PackContent, Failure> = pack.pieces.length ? readPack(pack, own) : ok(pack);
    if (!read.ok) {
      toast.error(read.error.message);
      return null;
    }
    const saved: Pack = { ...read.value, id: pack.id ?? randomUUID(), updatedAt: new Date().toISOString(), ...(pack.brought ? { brought: true } : {}) };
    const stored = await change((s) => ({ ...s, packs: s.packs?.some((item) => item.id === saved.id) ? s.packs.map((item) => (item.id === saved.id ? saved : item)) : [...(s.packs ?? []), saved] }), done);
    return stored ? saved : null;
  }
  return {
    /** One function for every kind of piece, checked by its own shape. */
    async savePiece(piece: Piece) {
      const ready = checked(piece);
      return !!ready && change((s) => keepPiece(s, ready, { id: randomUUID(), at: new Date().toISOString() }), "Guardado en tu Biblioteca.");
    },
    /** Goes to the clipboard as text and to the short list of this device whole. */
    async copyPiece(piece: Piece, spaceId: string | null) {
      const ready = checked(piece);
      if (!ready) return false;
      // The list is what matters inside Nhur: a browser that refuses the clipboard does not stop it.
      await Clipboard.setStringAsync(clipboardText(ready)).catch(() => {});
      return change((s) => rememberCopy(s, { id: randomUUID(), piece: ready, spaceId, at: new Date().toISOString() }), "Copiado. Pégalo donde quieras.");
    },
    savePack,
    /** Into an own pack, or into a new one when there is no id. */
    async addToPack(id: string | null, piece: Piece): Promise<Pack | null> {
      const { packs, profile } = store.getState(), pack = packs?.find((item) => item.id === id);
      if (pack && pack.pieces.length >= packLimits.pieces) {
        toast.error(`Un pack admite hasta ${packLimits.pieces} piezas.`);
        return null;
      }
      return pack
        ? savePack({ ...pack, pieces: [...pack.pieces, piece] }, `Añadido a «${pack.title}».`)
        : savePack({ title: piece.name.slice(0, packLimits.title), description: "", cover: null, author: profile.name.slice(0, packLimits.author), pieces: [piece] });
    },
    trashPack: (id: string, archived: boolean) => change((s) => ({ ...s, packs: s.packs?.map((pack) => (pack.id === id ? { ...pack, archived } : pack)) })),
    forgetCopy: (id: string) => change((s) => ({ ...s, copies: s.copies?.filter((copy) => copy.id !== id) })),
  };
}
