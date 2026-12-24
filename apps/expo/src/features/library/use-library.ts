import { useEffect, useState } from "react";
import { useRouter } from "@/hooks/use-router";
import { randomUUID } from "expo-crypto";
import { create } from "zustand";
import { blocksToText, entryPlainText, isPageBlock } from "@nhur/blocks";
import { applyMutation, packSummary, pieceSummary, type Block, type EntryDraft, type EntryFolder, type FolderItem, type Pack, type PictureRef, type SavedPiece, type SocialMutation, type SocialState } from "@nhur/domain";
import { fileKind, fileSize } from "@/blocks/renderer/file-card";
import { useOwnerId } from "@/data/social/selectors";
import { kindInfo } from "@/features/compose/block-kinds";
import { kindOf } from "@/features/compose/document";
import { entryParts } from "@/features/content/entry-parts";
import { formatInfo } from "@/features/content/formats";
import { openPack, openUseSheet } from "@/features/packs";
import { pieceIcons } from "@/features/packs/use-pieces";
import { useSocialActions, useSocialSelector } from "@/features/social/social-context";
import { confirm, routes, toast, type IconName } from "@/ui";
import { fileOf, filesIn, measureFiles } from "./files";

/** `file` and `block` are both saved blocks; a file is one that keeps something of the device. */
export type LibraryKind = "draft" | "entry" | "template" | "file" | "block" | "piece" | "pack";
/** What is kept to be used again. They share a tab. */
const reusable: readonly LibraryKind[] = ["template", "block", "piece", "pack"];
export interface LibraryItem {
  key: string;
  kind: LibraryKind;
  id: string;
  title: string;
  /** What it is, and its place or its size. */
  detail: string;
  icon: IconName;
  updatedAt: string;
  archived: boolean;
  size: number;
  body?: string;
  cover?: PictureRef | null;
  block?: Block;
  piece?: SavedPiece["piece"];
  pack?: Pack;
}
/** How a folder names each thing. The server only knows four names, so pieces and packs go in as templates. */
export const folderItem = ({ kind, id }: Pick<LibraryItem, "kind" | "id">): FolderItem => ({ kind: kind === "block" ? "file" : kind === "piece" || kind === "pack" ? "template" : kind, id });
const holds = (folder: EntryFolder, item: LibraryItem) => folder.items.some((other) => other.id === item.id && other.kind === folderItem(item).kind);

export type Sort = "recent" | "name" | "kind" | "size";
/** How this person looks at the library while the app is open. */
export const useLibraryView = create<{ grid: boolean; sort: Sort }>(() => ({ grid: false, sort: "recent" }));

export function useLibraryItems(): LibraryItem[] {
  const [drafts, templates, saved, spaces, pieces, packs] = useSocialSelector((s) => [s.drafts, s.templates, s.blockTemplates, s.spaces, s.savedPieces, s.packs] as const);
  const entries = useSocialSelector((s) => s.entries.filter((entry) => entry.authorId === s.ownerId));
  const place = (id: string | null) => spaces.find((space) => space.id === id)?.name ?? "Global";
  return [
    ...drafts.map((value): LibraryItem => ({
      key: `draft:${value.id}`, kind: "draft", id: value.id, title: value.title, icon: "edit", updatedAt: value.updatedAt, archived: !!value.archived, size: 0, body: value.body, cover: value.cover,
      detail: value.editingEntryId ? "Cambios sin publicar" : value.kind === "template" ? "Plantilla a medias" : `Borrador · ${place(value.spaceId)}`,
    })),
    ...entries.map((value): LibraryItem => ({
      key: `entry:${value.id}`, kind: "entry", id: value.id, title: value.title, icon: formatInfo[value.format ?? "blog"].icon, updatedAt: value.editedAt ?? value.createdAt, archived: false, size: 0, body: value.body,
      cover: value.cover ?? (value.art ? `asset:${value.art}` : null), detail: `${formatInfo[value.format ?? "blog"].label} · ${place(value.spaceId)}`,
    })),
    ...(templates ?? []).map((value): LibraryItem => ({ key: `template:${value.id}`, kind: "template", id: value.id, title: value.title, icon: "template", updatedAt: value.updatedAt, archived: !!value.archived, size: 0, body: value.body, detail: "Plantilla" })),
    ...(saved ?? []).map((value): LibraryItem => {
      const file = fileOf(value.block), look = file && fileKind(value.title, file.mime), kind = kindInfo[kindOf(value.block)], page = isPageBlock(value.block);
      return {
        key: `${file ? "file" : "block"}:${value.id}`, kind: file ? "file" : "block", id: value.id, title: value.title, icon: look?.icon ?? (page ? "palette" : kind.icon), updatedAt: value.updatedAt, archived: !!value.archived,
        size: file?.size ?? 0, block: value.block, cover: file?.type === "image" ? file.url : null, detail: file ? [look?.label, file.size ? fileSize(file.size) : ""].filter(Boolean).join(" · ") : page ? "Estilo de página" : `Bloque · ${kind.label}`,
      };
    }),
    ...(pieces ?? []).map((value): LibraryItem => ({
      key: `piece:${value.id}`, kind: "piece", id: value.id, title: value.title, icon: pieceIcons[value.piece.kind], updatedAt: value.updatedAt, archived: !!value.archived, size: 0, piece: value.piece,
      detail: pieceSummary(value.piece), ...(value.piece.kind === "blocks" ? { body: value.piece.content.body } : {}),
    })),
    ...(packs ?? []).map((value): LibraryItem => ({ key: `pack:${value.id}`, kind: "pack", id: value.id, title: value.title, icon: "gift", updatedAt: value.updatedAt, archived: !!value.archived, size: 0, cover: value.cover, pack: value, detail: `Pack · ${packSummary(value.pieces)}` })),
  ];
}
export const useFolders = (): EntryFolder[] => useSocialSelector((s) => (s.entryFolders ?? []).filter((folder) => folder.ownerId === s.ownerId));

export type Filter = "all" | "draft" | "entry" | "file" | "reuse" | "trash";
const matches = (kind: LibraryKind, filter: Filter) => filter === "all" || filter === "trash" || (filter === "reuse" ? reusable.includes(kind) : kind === filter);
const plain = (text: string) => text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
const order: Record<Sort, (a: LibraryItem, b: LibraryItem) => number> = {
  recent: (a, b) => b.updatedAt.localeCompare(a.updatedAt),
  name: (a, b) => a.title.localeCompare(b.title, "es", { numeric: true }),
  kind: (a, b) => a.kind.localeCompare(b.kind) || b.updatedAt.localeCompare(a.updatedAt),
  size: (a, b) => b.size - a.size,
};
/** What is shown in a place. A search and the bin look everywhere; the rest, only in the open folder. */
export function selectItems(items: LibraryItem[], folders: EntryFolder[], { folder, filter, query, sort }: { folder: string | null; filter: Filter; query: string; sort: Sort }) {
  const term = plain(query.trim()), open = folders.find((item) => item.id === folder);
  const shown = items.filter((item) => {
    if (item.archived !== (filter === "trash")) return false;
    if (!matches(item.kind, filter)) return false;
    if (term) return plain(item.title).includes(term) || (item.body !== undefined && plain(entryPlainText(item.body)).includes(term));
    if (filter === "trash") return true;
    if (open) return holds(open, item);
    // Without a folder open, each kind shows everything it has and «Todo» only what has not been put away.
    return filter !== "all" || !folders.some((other) => holds(other, item));
  });
  const inside = filter !== "all" ? [] : folders.filter((item) => (term ? plain(item.name).includes(term) : item.parentId === (open?.id ?? null))).sort((a, b) => a.name.localeCompare(b.name, "es", { numeric: true }));
  return { items: shown.sort(order[sort]), folders: inside };
}
/** First lines and picture of a document. */
export function previewOf(item: LibraryItem): { text: string; picture: PictureRef | null } {
  if (item.body === undefined) return { text: "", picture: item.cover ?? null };
  const { excerpt, pictures } = entryParts(item.body);
  return { text: excerpt, picture: item.cover ?? pictures[0]?.source ?? null };
}
/** Space that the files of the library and of the own pages take on this device. */
export function useSpaceUsed(items: LibraryItem[]): { bytes: number; count: number } | null {
  const ownerId = useOwnerId();
  const refs = [...new Set(items.flatMap((item) => filesIn([item.body, item.cover, item.block ? JSON.stringify(item.block) : ""].join(" "))))], key = refs.join(" ");
  const [used, setUsed] = useState<{ bytes: number; count: number } | null>(null);
  useEffect(() => {
    let active = true;
    const list = key ? key.split(" ") : [];
    void measureFiles(ownerId, list).then((bytes) => active && setUsed({ bytes, count: list.length }), () => {});
    return () => {
      active = false;
    };
  }, [key, ownerId]);
  return used;
}

const blank = (draft: Pick<EntryDraft, "title" | "body" | "art">): EntryDraft => ({ ...draft, id: randomUUID(), spaceId: null, channelId: null, updatedAt: new Date().toISOString() });
const apply = (state: SocialState, mutation: SocialMutation) => {
  const result = applyMutation(state, mutation);
  if (!result.ok) throw result.error;
  return result.value;
};
/** Changes the rows of a kind that are in `items`. Published Entries are not touched from here. */
function change(state: SocialState, items: LibraryItem[], edit: <R extends { id: string; title: string; archived?: boolean; updatedAt: string }>(row: R) => R | null): SocialState {
  const ids = (kinds: LibraryKind[]) => new Set(items.filter((item) => kinds.includes(item.kind)).map((item) => item.id));
  const rows = <R extends { id: string; title: string; archived?: boolean; updatedAt: string }>(list: R[], chosen: Set<string>) => (chosen.size ? list.flatMap((row) => (chosen.has(row.id) ? edit(row) ?? [] : row)) : list);
  return { ...state, drafts: rows(state.drafts, ids(["draft"])), templates: rows(state.templates ?? [], ids(["template"])), blockTemplates: rows(state.blockTemplates ?? [], ids(["file", "block"])), savedPieces: rows(state.savedPieces ?? [], ids(["piece"])), packs: rows(state.packs ?? [], ids(["pack"])) };
}
/** Folders and drafts live on this device, so nothing here waits for the network. */
export function useLibraryActions() {
  const router = useRouter(), { update } = useSocialActions(), ownerId = useOwnerId();

  async function save(edit: (s: SocialState) => SocialState, message?: string, undo?: (s: SocialState) => SocialState): Promise<boolean> {
    const result = await update(edit);
    if (!result.ok) toast.error(result.error.message);
    else if (message) toast.success(message, undo && { label: "Deshacer", run: () => void save(undo) });
    return result.ok;
  }
  const compose = (params: Record<string, string>) => router.push({ pathname: "/compose", params });
  async function openCopy(draft: EntryDraft) {
    if (await save((s) => ({ ...s, drafts: [...s.drafts, draft] }))) compose({ draft: draft.id });
  }
  const count = (items: LibraryItem[], one: string, many: string) => (items.length === 1 ? one : `${items.length} ${many}`);
  const place = (items: LibraryItem[], folderId: string | null) => (s: SocialState) => {
    const moved = items.map(folderItem), isMoved = (item: FolderItem) => moved.some((other) => other.kind === item.kind && other.id === item.id);
    const updatedAt = new Date().toISOString(), target = s.entryFolders?.find((folder) => folder.id === folderId);
    if (target) return apply(s, { type: "entry_folder_save", folder: { ...target, items: [...target.items.filter((item) => !isMoved(item)), ...moved], updatedAt } });
    return { ...s, entryFolders: (s.entryFolders ?? []).map((folder) => (folder.items.some(isMoved) ? { ...folder, items: folder.items.filter((item) => !isMoved(item)), updatedAt } : folder)) };
  };
  return {
    open(item: LibraryItem) {
      if (item.kind === "draft") return compose({ draft: item.id });
      if (item.kind === "entry") return router.push(routes.entry(item.id));
      if (item.kind === "pack") return openPack(item.id);
      if (item.piece && item.piece.kind !== "blocks") return openUseSheet({ title: item.title, pieces: [{ ...item.piece, name: item.title }] });
      const body = item.block ? blocksToText([{ ...item.block, id: randomUUID() }]) : (item.body ?? "");
      void openCopy(blank({ title: item.kind === "template" ? item.title : "", body, art: null }));
    },
    editEntry: (item: LibraryItem) => router.push(routes.editEntry(item.id)),
    editTemplate: (item: LibraryItem) => void openCopy({ ...blank({ title: item.title, body: item.body ?? "", art: null }), kind: "template", editingTemplateId: item.id }),
    rename: (item: LibraryItem, title: string) => save((s) => change(s, [item], (row) => ({ ...row, title: title.slice(0, 120) }))),
    trash(items: LibraryItem[], archived: boolean) {
      const own = items.filter((item) => item.kind !== "entry");
      if (!own.length) return void toast.info("Lo publicado se retira desde su propia página.");
      const set = (value: boolean) => (s: SocialState) => change(s, own, (row) => ({ ...row, archived: value }));
      void save(set(archived), archived ? count(own, "En la papelera.", "elementos en la papelera.") : count(own, "Recuperado.", "elementos recuperados."), set(!archived));
    },
    async erase(items: LibraryItem[]) {
      if (!items.length || !(await confirm({ title: items.length === 1 ? `¿Borrar «${items[0].title || "Sin título"}»?` : `¿Borrar ${items.length} elementos?`, body: "Se borra de este dispositivo y no se puede recuperar. Lo que ya publicaste no cambia.", action: "Borrar para siempre", danger: true }))) return false;
      return save((s) => change(place(items, null)(s), items, () => null), "Borrado.");
    },
    duplicate(items: LibraryItem[]) {
      const own = items.filter((item) => item.kind !== "entry"), updatedAt = new Date().toISOString();
      const copies = new Map(own.map((item) => [item.id, randomUUID()]));
      const copy = <R extends { id: string; title: string }>(rows: R[] | undefined): R[] =>
        (rows ?? []).flatMap((row) => (copies.has(row.id) ? [row, { ...row, id: copies.get(row.id)!, title: `${row.title.slice(0, 110) || "Sin título"} · copia`, archived: false, updatedAt }] : [row]));
      const folders = (s: SocialState) => s.entryFolders?.map((folder) => ({ ...folder, items: folder.items.flatMap((item) => (copies.has(item.id) ? [item, { ...item, id: copies.get(item.id)! }] : [item])) }));
      if (own.length) void save((s) => ({
        ...s,
        drafts: copy(s.drafts).map((draft) => ([...copies.values()].includes(draft.id) ? { ...draft, editingTemplateId: undefined, editingEntryId: undefined, sourceRevision: undefined } : draft)),
        templates: copy(s.templates), blockTemplates: copy(s.blockTemplates), savedPieces: copy(s.savedPieces), packs: copy(s.packs), entryFolders: folders(s),
      }), count(own, "Copia creada.", "copias creadas."));
    },
    async move(items: LibraryItem[], folderId: string | null, name: string) {
      return items.length > 0 && save(place(items, folderId), `${count(items, "Movido", "elementos movidos")} a ${name}.`);
    },
    saveAsTemplate: (item: LibraryItem) =>
      save((s) => ({ ...s, templates: [...(s.templates ?? []), { id: randomUUID(), title: item.title.trim() || "Plantilla sin título", body: item.body ?? "", art: null, updatedAt: new Date().toISOString() }] }), "La plantilla está en tu biblioteca."),
    async saveFolder(folder: Pick<EntryFolder, "name" | "icon" | "color" | "parentId"> & { id?: string }): Promise<string | null> {
      const id = folder.id ?? randomUUID();
      const saved = await save((s) => apply(s, { type: "entry_folder_save", folder: { items: s.entryFolders?.find((item) => item.id === id)?.items ?? [], ...folder, id, ownerId, updatedAt: new Date().toISOString() } }));
      return saved ? id : null;
    },
    removeFolder: async (folder: EntryFolder) =>
      (await confirm({ title: `¿Quitar la carpeta «${folder.name}»?`, body: "Lo que tiene dentro no se borra: pasa a donde estaba la carpeta.", action: "Quitar carpeta", danger: true })) &&
      save((s) => apply(s, { type: "entry_folder_remove", folderId: folder.id }), "Carpeta quitada."),
  };
}
