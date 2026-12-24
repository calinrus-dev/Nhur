import { emptySocialState, type RolePermission, type SocialState } from "../social/model";
import { channelHandlers } from "./handlers";
import type { RoleShape } from "./role-look";

const role = (id: string, rank: number, permissions: RolePermission[], memberIds: string[] = []) =>
  ({ id, name: id, color: "mint" as const, rank, permissions, memberIds });
const world = (ownerId: string): SocialState => ({
  ...emptySocialState(ownerId),
  memberships: ["s"],
  spaces: [{
    id: "s", name: "S", description: "", category: "", art: "role", accent: "cyan", rules: [], visibility: "public",
    ownerId: "boss", admins: ["admin"], moderators: ["mod"],
    presentation: {
      icon: "", layout: "list", welcome: "", slowMode: 0, requireReview: false, allowLinks: true,
      roles: [role("keeper", 600, ["manage_roles"], ["keeper"]), role("plain", 10, []), role("banner", 10, ["ban_members"])],
    },
  }],
});
const assign = (as: string, roleId: string, userId: string, on = true) => {
  const result = channelHandlers.role_assign(world(as), { type: "role_assign", spaceId: "s", roleId, userId, on });
  return result.ok ? result.value.spaces[0] : null;
};

it("names and removes the team, one level per person", () => {
  expect(assign("boss", "admin", "mod")).toMatchObject({ admins: ["admin", "mod"], moderators: [] });
  expect(assign("admin", "moderator", "bob")).toMatchObject({ admins: ["admin"], moderators: ["mod", "bob"] });
  expect(assign("boss", "moderator", "mod", false)).toMatchObject({ admins: ["admin"], moderators: [] });
  expect(assign("boss", "moderator", "admin", false)).toMatchObject({ admins: ["admin"], moderators: ["mod"] });
  expect(assign("admin", "admin", "bob")).toBeNull();
  expect(assign("boss", "admin", "boss")).toBeNull();
  expect(assign("mod", "moderator", "bob")).toBeNull();
});
it("gives only roles whose permissions the person also has", () => {
  expect(assign("keeper", "plain", "bob")?.presentation?.roles[1].memberIds).toEqual(["bob"]);
  expect(assign("keeper", "banner", "bob")).toBeNull();
  expect(assign("admin", "banner", "bob")?.presentation?.roles[2].memberIds).toEqual(["bob"]);
});
it("keeps the crest of a role and rejects a shape that cannot be drawn", () => {
  const save = (shape: RoleShape) => {
    const { memberIds: _members, ...plain } = role("plain", 10, []);
    return channelHandlers.role_save(world("boss"), { type: "role_save", spaceId: "s", role: { ...plain, icon: "gem", shape } });
  };
  const saved = save("star");
  expect(saved.ok && saved.value.spaces[0].presentation?.roles[1]).toMatchObject({ icon: "gem", shape: "star" });
  expect(save("blob" as RoleShape).ok).toBe(false);
});

it("changes a closed Channel only from inside, and leaves inside whoever closes it", () => {
  const state = world("arranger"), look = state.spaces[0].presentation!;
  state.spaces = [{ ...state.spaces[0], presentation: { ...look, roles: [...look.roles, role("arranger", 20, ["manage_channels"], ["arranger"])] } }];
  state.channels = [{ id: "team", spaceId: "s", name: "Equipo", description: "", access: "invite", memberIds: ["boss"] }, { id: "plaza", spaceId: "s", name: "Plaza", description: "" }];
  const change = (channelId: string, access: "open" | "invite") => channelHandlers.channel_update(state, { type: "channel_update", channelId, patch: { access } });
  expect(change("team", "open").ok).toBe(false);
  expect(change("team", "invite").ok).toBe(false);
  const closed = change("plaza", "invite");
  expect(closed.ok && closed.value.channels[1].memberIds).toEqual(["arranger"]);
});
it("does not let anyone undo what someone above them decided", () => {
  const at = "2026-12-24T10:00:00.000Z", state = world("low"), look = state.spaces[0].presentation!;
  state.spaces = [{ ...state.spaces[0], presentation: { ...look, roles: [...look.roles, role("guard", 20, ["ban_members"], ["low"])] } }];
  const ban = (actorId: string) => ({ ...state, moderationActions: [{ id: "a", spaceId: "s", targetId: "bob", actorId, kind: "ban" as const, reason: "Motivo", createdAt: at, expiresAt: null }] });
  const restore = (actorId: string) => channelHandlers.member_restore(ban(actorId), { type: "member_restore", actionId: "a", at }).ok;
  expect([restore("boss"), restore("low")]).toEqual([false, true]);
});
