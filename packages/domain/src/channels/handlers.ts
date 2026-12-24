import { err, ok, ValidationFailure, type Failure, type Result } from "@nhur/core";
import type { ChannelMutation, ChannelPatch, FeatureHandlers } from "../social/features";
import type { SocialChannel, SocialSpace, SocialState, SpacePresentation, SpaceRole } from "../social/model";
import { reportMember, resolveReport } from "../social/reports";
import {
  archiveChannel,
  hasSpacePermission,
  memberRank,
  moderateMember,
  revokeModeration,
  rolePermissions,
} from "../social/roles";
import { isPictureRef, isThemeSpec } from "../social/theme-spec";
import { isContentRating } from "../safety/rating";
import { canReadChannel, channelKinds, slowModeSteps } from "./access";
import { roleShapes } from "./role-look";

const fail = (message: string) => err(new ValidationFailure(message));
const hex = (value: string | undefined) => value === undefined || /^#[0-9a-f]{6}$/i.test(value);
const accents = ["cyan", "violet", "rose", "amber", "mint", "blue", "coral", "lime", "stone"];

const patchChecks: Record<keyof ChannelPatch, (value: never) => boolean> = {
  name: (value: string) => !!value.trim() && value.length <= 60,
  description: (value: string) => value.length <= 240,
  topic: (value: string) => value.length <= 240,
  rules: (value: string) => value.length <= 2000,
  icon: (value: string) => value.length <= 24,
  kind: (value: never) => channelKinds.includes(value),
  access: (value: string) => value === "open" || value === "invite",
  accent: (value: string) => accents.includes(value),
  customColor: hex,
  cover: (value: string | null) => value === null || isPictureRef(value),
  theme: isThemeSpec,
  slowMode: (value: number) => slowModeSteps.includes(value),
  position: (value: number) => Number.isSafeInteger(value) && value >= 0,
  groupId: () => true,
  roleAccess: () => true,
  rating: isContentRating,
  features: (value: NonNullable<ChannelPatch["features"]>) =>
    ["off", "optional", "required"].includes(value.masks) &&
    [value.dice, value.media, value.links, value.reactions].every((flag) => typeof flag === "boolean"),
};

type Change = Result<SocialState, Failure>;

/** Runs `change` with the Space when this account holds `permission` there. */
function inSpace(
  state: SocialState,
  spaceId: string | undefined,
  permission: Parameters<typeof hasSpacePermission>[2],
  change: (space: SocialSpace) => Change,
): Change {
  const space = state.spaces.find((item) => item.id === spaceId);
  if (!space) return fail("El Entorno no está disponible.");
  if (!hasSpacePermission(state, space, permission)) return fail("No tienes permiso para hacer esto en el Entorno.");
  return change(space);
}
const hasGroup = (state: SocialState, spaceId: string, groupId: string | null) =>
  groupId === null || !!state.channelGroups?.some((group) => group.id === groupId && group.spaceId === spaceId);

const plainPresentation: SpacePresentation = {
  icon: "",
  layout: "list",
  welcome: "",
  slowMode: 0,
  requireReview: false,
  allowLinks: true,
  roles: [],
};
const withRoles = (state: SocialState, space: SocialSpace, roles: SpaceRole[]): SocialState => ({
  ...state,
  spaces: state.spaces.map((item) =>
    item.id === space.id ? { ...item, presentation: { ...(item.presentation ?? plainPresentation), roles } } : item,
  ),
});
/** Built-in levels of the team, named like roles in `role_assign`. */
const staffLevels = { admin: { rank: 900, list: "admins" }, moderator: { rank: 500, list: "moderators" } } as const;
const outranked = "Solo puedes gestionar roles por debajo de tu jerarquía.";

export const channelHandlers: FeatureHandlers<ChannelMutation> = {
  channel_update(state, { channelId, patch }) {
    const channel = state.channels.find((item) => item.id === channelId);
    if (!channel) return fail("Este Canal ya no existe.");
    return inSpace(state, channel.spaceId, "manage_channels", (space) => {
      // Arranging Channels is not reading them: a closed one is changed by whoever is inside.
      if (!canReadChannel(state, { ...channel, archivedAt: undefined })) return fail("No estás dentro de este Canal.");
      for (const [key, value] of Object.entries(patch) as [keyof ChannelPatch, never][]) {
        if (value !== undefined && !(Object.hasOwn(patchChecks, key) && patchChecks[key](value)))
          return fail(key === "name" ? "El nombre del Canal necesita entre 1 y 60 caracteres." : "Revisa los ajustes del Canal.");
      }
      if (patch.groupId !== undefined && !hasGroup(state, space.id, patch.groupId)) return fail("El grupo ya no existe.");
      const known = new Set([...(space.presentation?.roles ?? []).map((role) => role.id), ...(channel.roleAccess ?? []).map((access) => access.roleId)]);
      if (patch.roleAccess?.some((access) => !known.has(access.roleId))) return fail("Uno de los roles ya no existe.");
      const closes = patch.access === "invite" && channel.access !== "invite";
      const next: SocialChannel = { ...channel, ...patch, ...(closes && { memberIds: [...new Set([...(channel.memberIds ?? []), state.ownerId])] }) };
      return ok({ ...state, channels: state.channels.map((item) => (item.id === channelId ? next : item)) });
    });
  },

  channel_archive: (state, { channelId, archived, at }) => archiveChannel(state, channelId, at, !archived),

  channel_arrange: (state, { spaceId, order }) =>
    inSpace(state, spaceId, "manage_channels", () => {
      const moves = new Map(order.map((move) => [move.channelId, move]));
      const own = state.channels.filter((item) => item.spaceId === spaceId && moves.has(item.id));
      if (
        own.length !== order.length ||
        order.some((move) => !hasGroup(state, spaceId, move.groupId) || !Number.isSafeInteger(move.position) || move.position < 0)
      )
        return fail("La lista de Canales ha cambiado. Vuelve a ordenarla.");
      return ok({
        ...state,
        channels: state.channels.map((item) => {
          const move = item.spaceId === spaceId ? moves.get(item.id) : undefined;
          return move ? { ...item, groupId: move.groupId, position: move.position } : item;
        }),
      });
    }),

  channel_group_save: (state, { group }) =>
    inSpace(state, group.spaceId, "manage_channels", () => {
      const groups = state.channelGroups ?? [];
      const current = groups.find((item) => item.id === group.id);
      if (!group.name.trim() || group.name.length > 40 || !Number.isSafeInteger(group.position) || group.position < 0)
        return fail("El nombre del grupo necesita entre 1 y 40 caracteres.");
      if (current && current.spaceId !== group.spaceId) return fail("Este grupo pertenece a otro Entorno.");
      if (!current && groups.filter((item) => item.spaceId === group.spaceId).length >= 30)
        return fail("Un Entorno admite hasta 30 grupos.");
      return ok({ ...state, channelGroups: current ? groups.map((item) => (item.id === group.id ? group : item)) : [...groups, group] });
    }),

  channel_group_remove(state, { groupId }) {
    const group = state.channelGroups?.find((item) => item.id === groupId);
    if (!group) return ok(state);
    return inSpace(state, group.spaceId, "manage_channels", () =>
      ok({
        ...state,
        channelGroups: state.channelGroups!.filter((item) => item.id !== groupId),
        channels: state.channels.map((item) => (item.groupId === groupId ? { ...item, groupId: null } : item)),
      }),
    );
  },

  role_save: (state, { spaceId, role }) =>
    inSpace(state, spaceId, "manage_roles", (space) => {
      const { icon, shape } = role;
      const roles = space.presentation?.roles ?? [];
      const before = roles.find((item) => item.id === role.id);
      const rank = memberRank(space, state.ownerId);
      if ((role.rank ?? 10) >= rank || (before && (before.rank ?? 10) >= rank)) return fail(outranked);
      if (!role.name.trim() || role.name.length > 40) return fail("El nombre del rol necesita entre 1 y 40 caracteres.");
      if (
        !Number.isSafeInteger(role.rank ?? 10) ||
        (role.rank ?? 10) < 0 ||
        !accents.includes(role.color) ||
        !hex(role.customColor) ||
        !hex(role.background) ||
        (icon !== undefined && !/^[a-z]{1,24}$/i.test(icon)) ||
        (shape !== undefined && !roleShapes.includes(shape))
      )
        return fail("Revisa el aspecto y la posición del rol.");
      const added = (role.permissions ?? []).filter((permission) => !before?.permissions?.includes(permission));
      if (role.publishGlobal && !before?.publishGlobal) added.push("publish_global");
      if (added.some((permission) => !rolePermissions.includes(permission) || !hasSpacePermission(state, space, permission)))
        return fail("Solo puedes conceder permisos que tú tienes.");
      if (!before && roles.length >= 50) return fail("Un Entorno admite hasta 50 roles.");
      const saved: SpaceRole = { ...role, memberIds: before?.memberIds ?? [] };
      return ok(withRoles(state, space, before ? roles.map((item) => (item.id === role.id ? saved : item)) : [...roles, saved]));
    }),

  role_remove: (state, { spaceId, roleId }) =>
    inSpace(state, spaceId, "manage_roles", (space) => {
      const roles = space.presentation?.roles ?? [];
      const role = roles.find((item) => item.id === roleId);
      if (!role) return ok(state);
      if ((role.rank ?? 10) >= memberRank(space, state.ownerId)) return fail(outranked);
      const next = withRoles(state, space, roles.filter((item) => item.id !== roleId));
      return ok({
        ...next,
        channels: next.channels.map((channel) => {
          if (channel.spaceId !== spaceId || !channel.roleAccess?.some((access) => access.roleId === roleId)) return channel;
          const rest = channel.roleAccess.filter((access) => access.roleId !== roleId);
          // An emptied list would open the Channel to everyone; the orphan entry keeps it for the team.
          return rest.length ? { ...channel, roleAccess: rest } : channel;
        }),
      });
    }),

  role_assign: (state, { spaceId, roleId, userId, on }) =>
    inSpace(state, spaceId, "manage_roles", (space) => {
      const rank = memberRank(space, state.ownerId);
      if (userId !== state.ownerId && memberRank(space, userId) >= rank)
        return fail("No puedes cambiar los roles de alguien de igual o mayor jerarquía.");
      if (roleId === "admin" || roleId === "moderator") {
        const level = staffLevels[roleId];
        if (userId === state.ownerId || level.rank >= rank) return fail(outranked);
        const without = (ids: string[] = []) => ids.filter((id) => id !== userId);
        // A person holds one level at a time.
        const staff = on ? { admins: without(space.admins), moderators: without(space.moderators) } : {};
        const members = [...without(space[level.list]), ...(on ? [userId] : [])];
        return ok({
          ...state,
          spaces: state.spaces.map((item) => (item.id === spaceId ? { ...item, ...staff, [level.list]: members } : item)),
        });
      }
      const roles = space.presentation?.roles ?? [];
      const role = roles.find((item) => item.id === roleId);
      if (!role) return fail("Este rol ya no existe.");
      if ((role.rank ?? 10) >= rank) return fail(outranked);
      const granted = [...(role.permissions ?? []), ...(role.publishGlobal ? ["publish_global" as const] : [])];
      if (on && granted.some((permission) => !hasSpacePermission(state, space, permission)))
        return fail("Este rol tiene permisos que tú no tienes.");
      const memberIds = role.memberIds.filter((id) => id !== userId);
      if (on) memberIds.push(userId);
      return ok(withRoles(state, space, roles.map((item) => (item.id === roleId ? { ...item, memberIds } : item))));
    }),

  member_moderate(state, { action }) {
    const result = moderateMember(state, action);
    if (!result.ok || (action.kind !== "ban" && action.kind !== "kick")) return result;
    const without = (ids: string[]) => ids.filter((id) => id !== action.targetId);
    return ok({
      ...result.value,
      spaces: result.value.spaces.map((space) =>
        space.id !== action.spaceId
          ? space
          : {
              ...space,
              admins: space.admins && without(space.admins),
              moderators: space.moderators && without(space.moderators),
              presentation: space.presentation && {
                ...space.presentation,
                roles: space.presentation.roles.map((role) => ({ ...role, memberIds: without(role.memberIds) })),
              },
            },
      ),
    });
  },

  member_restore: (state, { actionId, at }) => revokeModeration(state, actionId, at),

  member_report: reportMember,
  report_resolve: resolveReport,
};
