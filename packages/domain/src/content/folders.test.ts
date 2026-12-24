import type { EntryFolder } from "../social/features";
import { applyMutation, emptySocialState, type SocialState } from "../social/model";

const folder = (id: string, values: Partial<EntryFolder> = {}): EntryFolder => ({
  id, ownerId: "me", parentId: null, name: id, icon: "folder", color: "#8B5CF6", items: [], updatedAt: "2026-12-24T10:00:00Z", ...values,
});
const save = (state: SocialState, value: EntryFolder) => applyMutation(state, { type: "entry_folder_save", folder: value });
const saved = (...folders: EntryFolder[]) =>
  folders.reduce((state, value) => {
    const result = save(state, value);
    if (!result.ok) throw result.error;
    return result.value;
  }, emptySocialState("me"));
const draft = { kind: "draft", id: "one" } as const;

it("keeps each thing in one folder at most", () => {
  const state = saved(folder("a", { items: [draft, draft] }), folder("b", { items: [draft] }));
  expect(state.entryFolders?.map((item) => [item.id, item.items.length])).toEqual([["a", 0], ["b", 1]]);
});
it("rejects a folder inside itself, a missing parent and other people's folders", () => {
  const state = saved(folder("a"), folder("b", { parentId: "a" }));
  expect(save(state, folder("a", { parentId: "b" })).ok).toBe(false);
  expect(save(state, folder("c", { parentId: "gone" })).ok).toBe(false);
  expect(save(state, folder("c", { ownerId: "other" })).ok).toBe(false);
  expect(save(state, folder("c", { name: "  " })).ok).toBe(false);
});
it("moves what a removed folder had to the one that held it", () => {
  const state = saved(folder("a"), folder("b", { parentId: "a", items: [draft] }), folder("c", { parentId: "b" }));
  const result = applyMutation(state, { type: "entry_folder_remove", folderId: "b" });
  if (!result.ok) throw result.error;
  expect(result.value.entryFolders).toEqual([folder("a", { items: [draft] }), folder("c", { parentId: "a" })]);
});
