import { err, ok, ValidationFailure } from "@nhur/core";
import type { SocialState } from "./model";
import { isNewEntityId } from "./space-creation";

export type ConversationKey = `${"channel" | "chat" | "dm"}:${string}`;
export type ConversationFolder = { id: string; name: string; members: ConversationKey[] };
export const folderNameLimit = 36;
const folderLimit = 20;
const folderMemberLimit = 250;

type FolderChange =
  | { kind: "create"; id: string; name: string; members: ReadonlySet<ConversationKey> }
  | { kind: "add" | "remove"; id: string; members: ReadonlySet<ConversationKey> };

function validKey(value: unknown): value is ConversationKey {
  return typeof value === "string" && /^(channel|chat|dm):[^\s]{1,160}$/u.test(value);
}

function nameKey(name: string) {
  return name.normalize("NFKC").trim().replace(/\s+/gu, " ").toLocaleLowerCase("es");
}

export function isConversationFolderList(value: unknown): value is ConversationFolder[] {
  if (!Array.isArray(value) || value.length > folderLimit) return false;
  const names = new Set<string>();
  const ids = new Set<string>();
  return value.every((item) => {
    if (typeof item !== "object" || item === null || !isNewEntityId(item.id) ||
      typeof item.name !== "string" || !item.name.trim() || item.name.length > folderNameLimit ||
      !Array.isArray(item.members) || item.members.length > folderMemberLimit || !item.members.every(validKey) ||
      new Set(item.members).size !== item.members.length) return false;
    const name = nameKey(item.name);
    if (names.has(name) || ids.has(item.id)) return false;
    names.add(name);
    ids.add(item.id);
    return true;
  });
}

export function changeConversationFolders(state: SocialState, change: FolderChange) {
  const folders = state.conversationFolders ?? [];
  if (change.kind === "create") {
    const name = change.name.trim().replace(/\s+/gu, " ");
    if (!name || name.length > folderNameLimit) return err(new ValidationFailure("Escribe un nombre para la carpeta."));
    if (folders.length >= folderLimit) return err(new ValidationFailure("Has alcanzado el límite de carpetas."));
    if (folders.some((folder) => nameKey(folder.name) === nameKey(name)))
      return err(new ValidationFailure("Ya tienes una carpeta con ese nombre."));
    const next = [...folders, { id: change.id, name, members: [...change.members] }];
    if (!isConversationFolderList(next)) return err(new ValidationFailure("No se pudo crear la carpeta con esa selección."));
    return ok({ ...state, conversationFolders: next });
  }
  const folder = folders.find((item) => item.id === change.id);
  if (!folder) return err(new ValidationFailure("La carpeta ya no está disponible."));
  const members = change.kind === "add"
    ? [...new Set([...folder.members, ...change.members])]
    : folder.members.filter((key) => !change.members.has(key));
  if (members.length > folderMemberLimit || !members.every(validKey))
    return err(new ValidationFailure("No hay espacio para toda la selección en esta carpeta."));
  return ok({ ...state, conversationFolders: folders.map((item) => item.id === folder.id ? { ...item, members } : item) });
}
