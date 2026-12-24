import { err, ok, ValidationFailure, type Failure, type Result } from "@nhur/core";
import type { ContentMutation, EntryFolder } from "../social/features";
import type { SocialState } from "../social/model";

type Of<K extends ContentMutation["type"]> = Extract<ContentMutation, { type: K }>;
export type FolderItem = EntryFolder["items"][number];
export const folderLimits = { name: 60, icon: 40, folders: 200, items: 500, depth: 8 } as const;

const fail = (message: string) => err(new ValidationFailure(message));
const same = (a: FolderItem, b: FolderItem) => a.kind === b.kind && a.id === b.id;
const myFolders = (state: SocialState) => (state.entryFolders ?? []).filter((folder) => folder.ownerId === state.ownerId);

/** From the root to the folder, itself included. */
export function folderPath(folders: readonly EntryFolder[], id: string | null): EntryFolder[] {
  const path: EntryFolder[] = [];
  for (let next = id; next; ) {
    const folder = folders.find((item) => item.id === next);
    if (!folder || path.includes(folder)) break;
    path.unshift(folder);
    next = folder.parentId;
  }
  return path;
}

/** Creates or changes a folder. Each thing is in one folder at most, so putting it here takes it out of where it was. */
export function saveEntryFolder(state: SocialState, { folder }: Of<"entry_folder_save">): Result<SocialState, Failure> {
  const folders = myFolders(state), name = folder.name.trim();
  if (folder.ownerId !== state.ownerId) return fail("Esta carpeta es de otra cuenta.");
  if (!name || name.length > folderLimits.name) return fail(`Ponle un nombre de hasta ${folderLimits.name} caracteres.`);
  if (!/^#[0-9a-f]{6}$/i.test(folder.color) || folder.icon.length > folderLimits.icon) return fail("Elige otro color o icono.");
  if (folder.items.length > folderLimits.items) return fail(`Una carpeta admite hasta ${folderLimits.items.toLocaleString("es-ES")} elementos.`);
  if (!folders.some((item) => item.id === folder.id) && folders.length >= folderLimits.folders) return fail(`Puedes tener hasta ${folderLimits.folders} carpetas.`);
  if (folder.parentId) {
    const path = folderPath(folders, folder.parentId);
    if (!path.length) return fail("La carpeta donde quieres ponerla ya no está.");
    if (path.some((item) => item.id === folder.id)) return fail("Una carpeta no puede ir dentro de sí misma.");
    if (path.length >= folderLimits.depth) return fail("Hay demasiadas carpetas una dentro de otra.");
  }
  const items = folder.items.filter((item, index) => folder.items.findIndex((other) => same(item, other)) === index);
  const others = (state.entryFolders ?? [])
    .filter((item) => item.id !== folder.id)
    .map((other) => (other.ownerId === state.ownerId && other.items.some((item) => items.some((mine) => same(item, mine)))
      ? { ...other, items: other.items.filter((item) => !items.some((mine) => same(item, mine))) }
      : other));
  return ok({ ...state, entryFolders: [...others, { ...folder, name, items }] });
}

/** Only the folder goes away: what it had moves to the one that held it. */
export function removeEntryFolder(state: SocialState, { folderId }: Of<"entry_folder_remove">): Result<SocialState, Failure> {
  const folder = myFolders(state).find((item) => item.id === folderId);
  if (!folder) return fail("Esta carpeta ya no está.");
  return ok({
    ...state,
    entryFolders: (state.entryFolders ?? [])
      .filter((item) => item.id !== folderId)
      .map((item) => {
        if (item.parentId === folderId) return { ...item, parentId: folder.parentId };
        return item.id === folder.parentId ? { ...item, items: [...item.items, ...folder.items] } : item;
      }),
  });
}
