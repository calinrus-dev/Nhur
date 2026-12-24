import { applyMutation, emptySocialState, queueMutation, type EntryDraft, type SocialEntry, type SocialMutation, type SocialState } from "../social/model";
import { canResolveReport } from "../social/reports";
import { isSocialState } from "../social/validation";
import { entryEdit } from "./editing";

const at = "2026-12-20T10:00:00.000Z", later = "2026-12-21T10:00:00.000Z";
const entry: SocialEntry = {
  id: "e", spaceId: "s", channelId: null, authorId: "ana", authorName: "Ana", title: "Hola", body: "Cuerpo", art: null, createdAt: at,
  category: "Dudas", collaborators: [{ userId: "leo", name: "Leo", role: "editor" }],
};
const state = (ownerId: string, extra: Partial<SocialState> = {}): SocialState => ({
  ...emptySocialState(ownerId),
  spaces: [{ id: "s", name: "Casa", description: "", category: "", art: "role", accent: "cyan", rules: [], visibility: "public", ownerId: "eva", moderators: ["mod"] }],
  channels: [{ id: "c", spaceId: "s", name: "General", description: "" }],
  memberships: ["s"],
  entries: [entry],
  messages: [{ id: "m", channelId: "c", authorId: "ana", authorName: "Ana", body: "Algo feo", createdAt: at }],
  ...extra,
});
const draft = (extra: Partial<EntryDraft> = {}): EntryDraft => ({ ...entry, id: "d", editingEntryId: "e", sourceRevision: 1, updatedAt: at, ...extra });
function apply(start: SocialState, ...mutations: SocialMutation[]) {
  return mutations.reduce((current, mutation) => {
    const result = applyMutation(current, mutation);
    if (!result.ok) throw result.error;
    return result.value;
  }, start);
}
const rejects = (start: SocialState, mutation: SocialMutation) => expect(applyMutation(start, mutation).ok).toBe(false);

test("an edit carries only what changed and closes its draft", () => {
  const start = state("leo", { drafts: [draft(), draft({ id: "other", editingEntryId: "x" })] });
  const edit = entryEdit(start, draft({ title: " Nuevo ", category: undefined, format: "blog", cover: "asset:world", audience: "global" }), later);
  if (!edit.ok) throw edit.error;
  expect(edit.value.patch).toEqual({ title: "Nuevo", category: "", format: "blog", cover: "asset:world" });
  const next = apply(start, edit.value);
  expect(next.entries[0]).toMatchObject({ title: "Nuevo", format: "blog", cover: "asset:world", revision: 2, authorId: "ana" });
  expect(next.entries[0].category).toBeUndefined();
  expect(next.drafts.map((item) => item.id)).toEqual(["other"]);
  rejects(next, edit.value);
  rejects(state("mod"), edit.value);
  rejects(state("leo", { memberships: [] }), edit.value);
  rejects(start, { ...edit.value, patch: { audience: "global" } });
  expect(entryEdit(start, draft({ spaceId: null }), later).ok).toBe(false);
});
test("with an account, pictures of this device stop the edit", () => {
  const picture = "local:11111111-1111-4111-8111-111111111111";
  const edit = (patch: object): SocialMutation => ({ type: "entry_edit", entryId: "e", revision: 1, patch, at });
  for (const patch of [{ cover: picture }, { body: `[nhur:document:v1]\n[{"url":"${picture}"}]` }]) {
    expect(queueMutation(state("ana"), edit(patch), "op", false).ok).toBe(false);
    expect(queueMutation(state("ana"), edit(patch), "op", true).ok).toBe(true);
  }
});
test("the team hides with a reason, and only who can delete withdraws or brings that back", () => {
  const hide = (extra: object = {}): SocialMutation => ({ type: "entry_moderate", entryId: "e", action: "hide", reason: "Spam", expiresAt: null, at, ...extra });
  const remove: SocialMutation = { type: "entry_remove", entryId: "e", reason: "Spam", at };
  rejects(state("leo"), hide());
  rejects(state("mod"), hide({ reason: " " }));
  rejects(state("mod"), hide({ expiresAt: at }));
  const hidden = apply(state("mod"), hide({ expiresAt: later }));
  expect(hidden.entries[0].moderation).toMatchObject({ kind: "hide", expiresAt: later });
  expect(apply(hidden, hide({ action: "restore", reason: "" })).entries[0].reviewStatus).toBe("published");
  rejects(state("mod"), remove);
  const withdrawn = apply(state("eva"), remove);
  rejects({ ...withdrawn, ownerId: "mod" }, hide({ action: "restore", reason: "" }));
  expect(apply(state("ana"), { ...remove, reason: "" }).entries).toEqual([]);
});
test("a report is closed once by someone above the person", () => {
  const report: SocialMutation = { type: "message_report", id: "r", messageId: "m", reason: "Acoso", at };
  rejects(state("ana"), report);
  const sent = apply(state("leo"), report, { ...report, id: "again" });
  expect(sent.memberReports).toMatchObject([{ id: "r", userId: "ana", spaceId: "s", excerpt: "Algo feo" }]);
  expect(isSocialState(sent, "leo")).toBe(true);
  const resolve: SocialMutation = { type: "report_resolve", reportId: "r", outcome: "acted", note: "", at: later };
  rejects(sent, resolve);
  const closed = apply({ ...sent, ownerId: "mod" }, resolve, { ...resolve, outcome: "dismissed" });
  expect(closed.memberReports![0].resolution).toEqual({ outcome: "acted", note: "", actorId: "mod", at: later });
  expect(closed.memberReports![0].excerpt).toBeUndefined();
  expect(isSocialState(closed, "mod")).toBe(true);
  expect(canResolveReport(state("mod"), { id: "x", spaceId: "s", userId: "eva", reason: "x", createdAt: at })).toBe(false);
});
