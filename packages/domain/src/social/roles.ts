import {
  err,
  ok,
  ValidationFailure,
  type Result,
  type Failure,
} from "@nhur/core";
import type {
  ModerationAction,
  RolePermission,
  SocialEntry,
  SocialSpace,
  SocialState,
} from "./model";
export const rolePermissions: RolePermission[] = [
  "manage_space",
  "manage_roles",
  "manage_channels",
  "manage_invites",
  "delete_channels",
  "view_private_channels",
  "hide_entries",
  "delete_entries",
  "review_entries",
  "delete_messages",
  "ban_members",
  "kick_members",
  "mute_members",
  "hide_profiles",
  "publish_global",
];
const moderatorPermissions: RolePermission[] = [
  "view_private_channels",
  "hide_entries",
  "review_entries",
  "delete_messages",
  "mute_members",
  "hide_profiles",
  "publish_global",
];
export function memberRank(space: SocialSpace, userId: string) {
  if (space.ownerId === userId) return 1000;
  if (space.admins?.includes(userId)) return 900;
  return Math.max(
    space.moderators?.includes(userId) ? 500 : 0,
    ...(space.presentation?.roles
      .filter((r) => r.memberIds.includes(userId))
      .map((r) => Math.max(0, Math.min(899, r.rank ?? 10))) ?? [0]),
  );
}
export function hasSpacePermission(
  state: SocialState,
  space: SocialSpace,
  permission: RolePermission,
  userId = state.ownerId,
) {
  if (space.ownerId === userId || space.admins?.includes(userId)) return true;
  if (
    space.moderators?.includes(userId) &&
    moderatorPermissions.includes(permission)
  )
    return true;
  return !!space.presentation?.roles.some(
    (r) =>
      r.memberIds.includes(userId) &&
      (r.permissions?.includes(permission) ||
        (permission === "publish_global" && r.publishGlobal)),
  );
}
export function activeModeration(
  state: SocialState,
  spaceId: string,
  targetId: string,
  now = Date.now(),
) {
  return (state.moderationActions ?? []).filter(
    (a) =>
      a.spaceId === spaceId &&
      a.targetId === targetId &&
      !a.revokedAt &&
      a.kind !== "kick" &&
      (!a.expiresAt || Date.parse(a.expiresAt) > now),
  );
}
export function membershipRestriction(
  state: SocialState,
  spaceId: string,
  now = Date.now(),
) {
  return activeModeration(state, spaceId, state.ownerId, now).find(
    (a) => a.kind === "ban" || a.kind === "mute",
  );
}
export function moderateMember(
  state: SocialState,
  action: ModerationAction,
): Result<SocialState, Failure> {
  const space = state.spaces.find((s) => s.id === action.spaceId),
    permission = (
      {
        ban: "ban_members",
        kick: "kick_members",
        mute: "mute_members",
        hide_profile: "hide_profiles",
      } as const
    )[action.kind];
  if (
    !space ||
    action.actorId !== state.ownerId ||
    !hasSpacePermission(state, space, permission) ||
    memberRank(space, state.ownerId) <= memberRank(space, action.targetId)
  )
    return err(
      new ValidationFailure(
        "No puedes moderar a alguien de igual o mayor jerarquía.",
      ),
    );
  if (
    !action.reason.trim() ||
    action.reason.length > 500 ||
    (action.expiresAt &&
      (!Number.isFinite(Date.parse(action.expiresAt)) ||
        Date.parse(action.expiresAt) <= Date.parse(action.createdAt)))
  )
    return err(new ValidationFailure("Añade un motivo y una duración válida."));
  if (state.moderationActions?.some((a) => a.id === action.id))
    return ok(state);
  return ok({
    ...state,
    moderationActions: [...(state.moderationActions ?? []), action],
    memberships:
      action.targetId === state.ownerId && ["ban", "kick"].includes(action.kind)
        ? state.memberships.filter((id) => id !== space.id)
        : state.memberships,
  });
}
export function revokeModeration(
  state: SocialState,
  id: string,
  now: string,
): Result<SocialState, Failure> {
  const action = state.moderationActions?.find((a) => a.id === id),
    space = state.spaces.find((s) => s.id === action?.spaceId);
  if (
    !action ||
    !space ||
    !hasSpacePermission(
      state,
      space,
      (
        {
          ban: "ban_members",
          kick: "kick_members",
          mute: "mute_members",
          hide_profile: "hide_profiles",
        } as const
      )[action.kind],
    ) ||
    memberRank(space, state.ownerId) <= memberRank(space, action.targetId) ||
    // Nobody undoes what someone above them decided.
    (action.actorId !== state.ownerId && memberRank(space, state.ownerId) < memberRank(space, action.actorId))
  )
    return err(
      new ValidationFailure("No tienes permiso para retirar esta medida."),
    );
  return ok({
    ...state,
    moderationActions: state.moderationActions!.map((a) =>
      a.id === id ? { ...a, revokedAt: now } : a,
    ),
  });
}
export function saveSpaceConfiguration(
  state: SocialState,
  draft: SocialSpace,
): Result<SocialState, Failure> {
  const current = state.spaces.find((s) => s.id === draft.id);
  if (!current)
    return err(new ValidationFailure("El Entorno no está disponible."));
  const rolesChanged =
    JSON.stringify(current.presentation?.roles ?? []) !==
    JSON.stringify(draft.presentation?.roles ?? []);
  if (rolesChanged) {
    if (!hasSpacePermission(state, current, "manage_roles"))
      return err(
        new ValidationFailure(
          "Solo la administración con permiso puede crear o modificar roles.",
        ),
      );
    const rank = memberRank(current, state.ownerId);
    if (
      current.presentation?.roles.some(
        (role) =>
          (role.rank ?? 10) >= rank &&
          !draft.presentation?.roles.some((next) => next.id === role.id),
      )
    )
      return err(
        new ValidationFailure(
          "No puedes eliminar un rol de igual o mayor jerarquía.",
        ),
      );
    for (const role of draft.presentation?.roles ?? []) {
      const before = current.presentation?.roles.find((r) => r.id === role.id);
      if (
        ((role.rank ?? 10) >= rank || (before?.rank ?? 0) >= rank) &&
        JSON.stringify(role) !== JSON.stringify(before)
      )
        return err(
          new ValidationFailure(
            "Solo puedes modificar roles inferiores a tu jerarquía.",
          ),
        );
      if (
        role.permissions?.some(
          (p) =>
            !rolePermissions.includes(p) ||
            (!hasSpacePermission(state, current, p) &&
              !before?.permissions?.includes(p)),
        )
      )
        return err(new ValidationFailure("Permiso de rol no válido."));
    }
  }
  if (
    JSON.stringify(current.moderators ?? []) !==
      JSON.stringify(draft.moderators ?? []) &&
    (!hasSpacePermission(state, current, "manage_roles") ||
      memberRank(current, state.ownerId) <= 500)
  )
    return err(
      new ValidationFailure("No puedes asignar el rol de moderación."),
    );
  if (!hasSpacePermission(state, current, "manage_space")) {
    if (!rolesChanged)
      return err(
        new ValidationFailure(
          "No tienes permiso para cambiar la configuración general.",
        ),
      );
    const allowed = {
      ...current,
      presentation: {
        ...current.presentation!,
        roles: draft.presentation?.roles ?? current.presentation?.roles ?? [],
      },
    };
    return ok({
      ...state,
      spaces: state.spaces.map((s) => (s.id === draft.id ? allowed : s)),
    });
  }
  return ok({
    ...state,
    spaces: state.spaces.map((s) =>
      s.id === draft.id
        ? {
            ...draft,
            ownerId: current.ownerId,
            admins:
              current.ownerId === state.ownerId ? draft.admins : current.admins,
            moderators: hasSpacePermission(state, current, "manage_roles")
              ? draft.moderators
              : current.moderators,
          }
        : s,
    ),
  });
}
export function entryModerationActive(entry: SocialEntry, now = Date.now()) {
  return (
    entry.reviewStatus === "hidden" &&
    (!entry.moderation?.expiresAt ||
      Date.parse(entry.moderation.expiresAt) > now)
  );
}
export function moderateContent(
  state: SocialState,
  entryId: string,
  kind: "hide" | "delete" | "restore",
  reason: string,
  expiresAt: string | null,
  now: string,
): Result<SocialState, Failure> {
  const entry = state.entries.find((e) => e.id === entryId),
    space = state.spaces.find((s) => s.id === entry?.spaceId);
  if (
    !entry ||
    !space ||
    !hasSpacePermission(
      state,
      space,
      kind === "delete" ? "delete_entries" : "hide_entries",
    ) ||
    // Nobody decides about their own, not even to bring it back.
    entry.authorId === state.ownerId ||
    memberRank(space, state.ownerId) <= memberRank(space, entry.authorId)
  )
    return err(
      new ValidationFailure("No tienes permiso para moderar esta Entrada."),
    );
  if (kind !== "delete" && entry.moderation?.kind === "delete" && !hasSpacePermission(state, space, "delete_entries"))
    return err(new ValidationFailure("Esta Entrada la ha retirado la administración."));
  if (kind !== "restore" && !reason.trim())
    return err(new ValidationFailure("Añade un motivo para esta medida."));
  return ok({
    ...state,
    entries: state.entries.map((e) =>
      e.id === entryId
        ? {
            ...e,
            reviewStatus: kind === "restore" ? "published" : "hidden",
            moderation:
              kind === "restore"
                ? undefined
                : {
                    kind,
                    reason: reason.slice(0, 500),
                    actorId: state.ownerId,
                    expiresAt: kind === "delete" ? null : expiresAt,
                  },
          }
        : e,
    ),
  });
}
export function archiveChannel(
  state: SocialState,
  channelId: string,
  now: string,
  restore = false,
): Result<SocialState, Failure> {
  const channel = state.channels.find((c) => c.id === channelId),
    space = state.spaces.find((s) => s.id === channel?.spaceId);
  if (
    !channel ||
    !space ||
    !hasSpacePermission(state, space, "delete_channels")
  )
    return err(
      new ValidationFailure("No tienes permiso para retirar Canales."),
    );
  return ok({
    ...state,
    channels: state.channels.map((c) =>
      c.id === channelId ? { ...c, archivedAt: restore ? undefined : now } : c,
    ),
  });
}

export function moderateMessage(
  state: SocialState,
  id: string,
  reason: string,
  now: string,
): Result<SocialState, Failure> {
  const message = state.messages.find((m) => m.id === id),
    conversation = state.conversations?.find(
      (c) => c.id === message?.channelId,
    ),
    channel = state.channels.find(
      (c) => c.id === (conversation?.channelId ?? message?.channelId),
    ),
    space = state.spaces.find(
      (s) => s.id === (conversation?.spaceId ?? channel?.spaceId),
    );
  if (
    !message ||
    !space ||
    !hasSpacePermission(state, space, "delete_messages") ||
    memberRank(space, state.ownerId) <= memberRank(space, message.authorId)
  )
    return err(
      new ValidationFailure("No tienes permiso para retirar este mensaje."),
    );
  if (!reason.trim() || reason.length > 500)
    return err(
      new ValidationFailure("Añade un motivo de hasta 500 caracteres."),
    );
  return ok({
    ...state,
    messages: state.messages.map((m) =>
      m.id === id
        ? {
            ...m,
            body: "",
            deletedBody: m.deletedBody ?? m.body,
            deletedAt: now,
            deletedBy: state.ownerId,
            moderationReason: reason.trim(),
          }
        : m,
    ),
  });
}
