import {
  activeModeration,
  entryModerationActive,
  hasSpacePermission,
} from "./roles";
import {
  err,
  ok,
  ValidationFailure,
  type Failure,
  type Result,
} from "@nhur/core";
import type {
  SocialState,
  SocialSpace,
  SocialEntry,
  SocialChannel,
  SpaceInvite,
} from "./model";
import { canOpenChannel, canOpenSpace, entryIsShut, NOT_FOR_YOU } from "../safety/access";
export function managesSpace(state: SocialState, space: SocialSpace) {
  return (
    space.ownerId === state.ownerId ||
    !!space.admins?.includes(state.ownerId) ||
    !!space.moderators?.includes(state.ownerId)
  );
}
export function canPromoteEntry(state: SocialState, space: SocialSpace) {
  return (
    space.visibility === "public" &&
    hasSpacePermission(state, space, "publish_global")
  );
}
export function canAccessChannel(state: SocialState, channel: SocialChannel) {
  const space = state.spaces.find((s) => s.id === channel.spaceId);
  return (
    !!space &&
    !channel.archivedAt &&
    canOpenChannel(state, channel) &&
    !activeModeration(state, space.id, state.ownerId).some(
      (a) => a.kind === "ban",
    ) &&
    (channel.access !== "invite" ||
      hasSpacePermission(state, space, "view_private_channels") ||
      !!channel.memberIds?.includes(state.ownerId) ||
      !!channel.roleAccess?.some(
        (access) =>
          access.read &&
          space.presentation?.roles.some(
            (role) => role.id === access.roleId && role.memberIds.includes(state.ownerId),
          ),
      ))
  );
}
export function canReadEntry(state: SocialState, entry: SocialEntry) {
  if (state.blocked.includes(entry.authorId) || entryIsShut(state, entry)) return false;
  const space = state.spaces.find((s) => s.id === entry.spaceId);
  if (
    (entry.reviewStatus === "pending" || entryModerationActive(entry)) &&
    entry.authorId !== state.ownerId &&
    (!space ||
      (!hasSpacePermission(state, space, "hide_entries") &&
        !hasSpacePermission(state, space, "review_entries")))
  )
    return false;
  if (
    space &&
    activeModeration(state, space.id, state.ownerId).some(
      (a) => a.kind === "ban",
    )
  )
    return false;
  const context = state.channels.find(
    (c) => c.id === entry.channelId && c.spaceId === entry.spaceId,
  );
  if (
    context?.access === "invite" &&
    (!state.memberships.includes(context.spaceId) ||
      !canAccessChannel(state, context))
  )
    return false;
  if (entry.audience === "channel") {
    const channel = state.channels.find(
      (c) => c.id === entry.channelId && c.spaceId === entry.spaceId,
    );
    return (
      !!channel &&
      state.memberships.includes(channel.spaceId) &&
      canAccessChannel(state, channel)
    );
  }
  if (entry.audience === "space")
    return !!space && state.memberships.includes(space.id);
  return (
    !entry.spaceId ||
    (!!space &&
      (space.visibility === "public" || state.memberships.includes(space.id)))
  );
}
export function publicationError(
  state: SocialState,
  entry: SocialEntry,
): string | null {
  const space = state.spaces.find((s) => s.id === entry.spaceId);
  if (!entry.spaceId && entry.audience && entry.audience !== "global")
    return "Selecciona un Entorno para esta visibilidad.";
  if (
    entry.audience === "global" &&
    entry.spaceId &&
    (!space || !canPromoteEntry(state, space))
  )
    return "Necesitas permiso para destacar una Entrada del Entorno en Global.";
  if (entry.audience === "channel" && !entry.channelId)
    return "Selecciona un Canal para limitar la visibilidad.";
  if (entry.channelId) {
    const channel = state.channels.find((c) => c.id === entry.channelId);
    if (channel && !canAccessChannel(state, channel))
      return "Este Canal requiere invitación.";
    if (channel?.access === "invite" && entry.audience !== "channel")
      return "Las Entradas de un Canal con invitación permanecen dentro del Canal.";
  }
  return null;
}
export function redeemInvite(
  state: SocialState,
  code: string,
  now: string,
): Result<SocialState, Failure> {
  const invite = state.invites?.find(
    (i) => i.code === code.trim().toUpperCase(),
  );
  const fail = (message: string) => err(new ValidationFailure(message));
  if (!invite || invite.revoked)
    return fail("La invitación no está disponible.");
  if (
    !Number.isFinite(Date.parse(now)) ||
    !Number.isFinite(Date.parse(invite.expiresAt)) ||
    Date.parse(invite.expiresAt) <= Date.parse(now)
  )
    return fail("La invitación ha caducado.");
  if (invite.joins.some((j) => j.userId === state.ownerId)) return ok(state);
  const destination = state.channels.find((c) => c.id === invite.channelId);
  if (
    state.memberships.includes(invite.spaceId) &&
    (!invite.channelId || (destination && canAccessChannel(state, destination)))
  )
    return fail("Ya tienes acceso a este destino.");
  if (
    activeModeration(state, invite.spaceId, state.ownerId).some(
      (a) => a.kind === "ban",
    )
  )
    return fail("Tu acceso a este Entorno está suspendido.");
  if (invite.maxUses !== null && invite.joins.length >= invite.maxUses)
    return fail("La invitación ha alcanzado su límite de usos.");
  const place = state.spaces.find((s) => s.id === invite.spaceId);
  if (!place) return fail("El Entorno no está disponible.");
  if (!canOpenSpace(state, place) || (destination && !canOpenChannel(state, destination))) return fail(NOT_FOR_YOU);
  if (
    invite.channelId &&
    !state.channels.some(
      (c) => c.id === invite.channelId && c.spaceId === invite.spaceId,
    )
  )
    return fail("El Canal no está disponible.");
  return ok({
    ...state,
    memberships: [...new Set([...state.memberships, invite.spaceId])],
    channels: state.channels.map((c) =>
      c.id === invite.channelId
        ? {
            ...c,
            memberIds: [...new Set([...(c.memberIds ?? []), state.ownerId])],
          }
        : c,
    ),
    invites: state.invites!.map((i) =>
      i.id === invite.id
        ? {
            ...i,
            joins: [
              ...i.joins,
              {
                userId: state.ownerId,
                name: state.profile.name,
                joinedAt: now,
              },
            ],
          }
        : i,
    ),
  });
}
export function validInviteCreator(state: SocialState, invite: SpaceInvite) {
  const space = state.spaces.find((s) => s.id === invite.spaceId);
  return (
    !!space &&
    hasSpacePermission(state, space, "manage_invites") &&
    invite.createdBy === state.ownerId &&
    (!invite.channelId ||
      state.channels.some(
        (c) => c.id === invite.channelId && c.spaceId === space.id,
      ))
  );
}
export function relativeTime(iso: string, now = Date.now()): string {
  const elapsed = Math.max(0, now - Date.parse(iso));
  if (!Number.isFinite(elapsed)) return "Sin fecha";
  const minutes = Math.floor(elapsed / 60000);
  if (minutes < 1) return "Ahora";
  if (minutes < 60) return "Hace " + minutes + " min";
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return "Hace " + hours + " h";
  const days = Math.floor(hours / 24);
  return days < 30
    ? "Hace " + days + " d"
    : new Date(iso).toLocaleDateString("es-ES");
}

export function moderateEntry(
  state: SocialState,
  entryId: string,
  status: "published" | "hidden",
): Result<SocialState, Failure> {
  const entry = state.entries.find((e) => e.id === entryId),
    space = state.spaces.find((s) => s.id === entry?.spaceId);
  if (
    !entry ||
    !space ||
    !hasSpacePermission(
      state,
      space,
      status === "published" ? "review_entries" : "hide_entries",
    )
  )
    return err(
      new ValidationFailure("No tienes permisos para moderar esta Entrada."),
    );
  return ok({
    ...state,
    entries: state.entries.map((e) =>
      e.id === entryId ? { ...e, reviewStatus: status } : e,
    ),
  });
}
