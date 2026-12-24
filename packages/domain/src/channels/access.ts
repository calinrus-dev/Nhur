import { err, ok, ValidationFailure, type Failure, type Result } from "@nhur/core";
import { canOpenChannel, NOT_FOR_YOU } from "../safety/access";
import type { ChannelFeatures, ChannelGroup, ChannelKind } from "../social/features";
import type { SocialChannel, SocialSpace, SocialState } from "../social/model";
import { canAccessChannel } from "../social/publishing";
import { activeModeration, hasSpacePermission, memberRank, membershipRestriction } from "../social/roles";

export const channelKinds: readonly ChannelKind[] = ["text", "roleplay", "announcements", "gallery", "voice", "stage"];
export const slowModeSteps: readonly number[] = [0, 5, 15, 30, 60, 300, 900];
export const defaultChannelFeatures: ChannelFeatures = {
  masks: "optional",
  dice: true,
  media: true,
  links: true,
  reactions: true,
};

export type CompleteChannel = SocialChannel &
  Required<Pick<SocialChannel, "kind" | "groupId" | "position" | "topic" | "rules" | "slowMode" | "roleAccess" | "features" | "access">>;

/** Channels created before kinds, groups and features existed read as open text Channels. */
export const normalizeChannel = (channel: SocialChannel): CompleteChannel => ({
  ...channel,
  kind: channel.kind ?? "text",
  groupId: channel.groupId ?? null,
  position: channel.position ?? 0,
  topic: channel.topic ?? "",
  rules: channel.rules ?? "",
  slowMode: channel.slowMode ?? 0,
  roleAccess: channel.roleAccess ?? [],
  features: { ...defaultChannelFeatures, ...channel.features },
  access: channel.access ?? "open",
});

export const compareChannels = (a: SocialChannel, b: SocialChannel) =>
  (a.position ?? 0) - (b.position ?? 0) || a.name.localeCompare(b.name, "es");

export const spaceChannelGroups = (state: SocialState, spaceId: string): ChannelGroup[] =>
  (state.channelGroups ?? [])
    .filter((group) => group.spaceId === spaceId)
    .sort((a, b) => a.position - b.position || a.name.localeCompare(b.name, "es"));

/** Owner, administration, moderation or anyone trusted with the Channels. */
export const isChannelStaff = (state: SocialState, space: SocialSpace, userId = state.ownerId) =>
  memberRank(space, userId) >= 500 || hasSpacePermission(state, space, "manage_channels", userId);

const grants = (space: SocialSpace, channel: SocialChannel, userId: string, right: "read" | "write") =>
  !!channel.roleAccess?.some(
    (access) => access[right] && space.presentation?.roles.some((role) => role.id === access.roleId && role.memberIds.includes(userId)),
  );

/** Invitation, staff permission or a role with reading rights. */
export function canReadChannel(state: SocialState, channel: SocialChannel) {
  if (canAccessChannel(state, channel)) return true;
  const space = state.spaces.find((item) => item.id === channel.spaceId);
  return (
    !!space &&
    !channel.archivedAt &&
    canOpenChannel(state, channel) &&
    !activeModeration(state, space.id, state.ownerId).some((action) => action.kind === "ban") &&
    grants(space, channel, state.ownerId, "read")
  );
}

/** Whether this account can write now. The failure message explains why not. */
export function canWriteChannel(state: SocialState, channel: SocialChannel): Result<true, Failure> {
  const no = (reason: string) => err(new ValidationFailure(reason));
  const space = state.spaces.find((item) => item.id === channel.spaceId);
  if (!space) return no("El Entorno no está disponible.");
  if (!canOpenChannel(state, channel)) return no(NOT_FOR_YOU);
  if (channel.archivedAt) return no("Este Canal está archivado.");
  const restriction = membershipRestriction(state, space.id);
  if (restriction?.kind === "ban") return no("Tu acceso a este Entorno está suspendido.");
  if (!state.memberships.includes(space.id)) return no("Únete al Entorno para escribir aquí.");
  if (restriction) {
    const until = restriction.expiresAt
      ? ` hasta el ${new Date(restriction.expiresAt).toLocaleString("es-ES", { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" })}`
      : "";
    return no(`Tienes el silencio activado${until}. Motivo: ${restriction.reason}`);
  }
  if (!canReadChannel(state, channel)) return no("No tienes acceso a este Canal.");
  if (isChannelStaff(state, space) || grants(space, channel, state.ownerId, "write")) return ok(true);
  const writers = (space.presentation?.roles ?? [])
    .filter((role) => channel.roleAccess?.some((access) => access.write && access.roleId === role.id))
    .map((role) => role.name);
  if (channel.kind === "announcements")
    return no(writers.length ? `En los anuncios solo escriben el equipo y: ${writers.join(", ")}.` : "Solo el equipo publica en los anuncios.");
  if (channel.roleAccess?.length)
    return no(writers.length ? `Aquí solo escriben: ${writers.join(", ")}.` : "Aquí solo escribe el equipo.");
  return ok(true);
}
