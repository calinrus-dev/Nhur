import { err, ok, ValidationFailure, type Failure, type Result } from "@nhur/core";
import type { ChannelPatch } from "../social/features";
import type { SocialChannel, SocialState } from "../social/model";
import { hasSpacePermission } from "../social/roles";
import { canCreateChannel } from "../social/space-creation";
import { spacePresentation } from "../spaces/home";
import { spaceLimits } from "../spaces/validation";
import { FORWARD_LIMIT } from "./handlers";
import { rehearse } from "./plan";
import type { TransferPlan, TransferStep } from "./types";

const no = (message: string) => err(new ValidationFailure(message));
export type ChannelMove =
  | { kind: "convert"; name: string; visibility: "public" | "private"; invite: boolean }
  | { kind: "copy" | "move"; toSpaceId: string; invite: boolean };

/** Spaces where this account could put a Channel. */
export const moveTargets = (state: SocialState, channel: SocialChannel) =>
  state.spaces.filter((space) => space.id !== channel.spaceId && canCreateChannel(state, space) &&
    state.channels.filter((item) => item.spaceId === space.id).length < 100);
/** Taking a Channel out of its Space needs both permissions there. Copying its look only needs the one to arrange Channels. */
export function moveRights(state: SocialState, channelId: string): { copy: boolean; move: boolean } {
  const channel = state.channels.find((item) => item.id === channelId), space = state.spaces.find((item) => item.id === channel?.spaceId);
  if (!channel || !space || !state.memberships.includes(space.id)) return { copy: false, move: false };
  const copy = hasSpacePermission(state, space, "manage_channels");
  return { copy, move: copy && !channel.archivedAt && hasSpacePermission(state, space, "delete_channels") };
}
/** Who takes part in a Channel: whoever has written there or was invited to it. */
export function channelPeople(state: SocialState, channel: SocialChannel): string[] {
  const people = new Set(channel.memberIds ?? []);
  for (const message of state.messages) if (message.channelId === channel.id && !message.deletedAt) people.add(message.authorId);
  people.delete(state.ownerId);
  return [...people].filter((id) => !state.blocked.includes(id)).slice(0, FORWARD_LIMIT);
}
/** Rules written as one text, one for each line. */
export function splitRules(text: string): string[] {
  const rules: string[] = [];
  let total = 0;
  for (const line of text.split("\n").map((item) => item.replace(/^\s*(?:[-*•]|\d+[.)])\s*/, "").trim().slice(0, spaceLimits.rule)).filter(Boolean)) {
    total += line.length + 1;
    if (rules.length >= spaceLimits.rules || total > spaceLimits.rulesTotal) break;
    rules.push(line);
  }
  return rules;
}

/** Operations that move a Channel. Pure: `newId` and `now` come from outside. */
export function planChannelMove(state: SocialState, channelId: string, move: ChannelMove, newId: () => string, now: string): Result<TransferPlan, Failure> {
  const channel = state.channels.find((item) => item.id === channelId), from = state.spaces.find((item) => item.id === channel?.spaceId);
  const rights = moveRights(state, channelId);
  if (!channel || !from || !(move.kind === "copy" ? rights.copy : rights.move)) return no("No tienes permiso para mudar este Canal.");
  const people = move.invite ? channelPeople(state, channel) : [];
  const steps: TransferStep[] = [], travels = ["El nombre y la descripción"], stays: string[] = [];
  const pictures = !!channel.cover || !!channel.theme?.backdropImage;
  if (channel.theme || pictures) travels.push(pictures ? "La imagen y el aspecto" : "El aspecto");
  if (channel.rules?.trim()) travels.push("Las normas");

  let goTo: TransferPlan["goTo"], forward: { toSpaceId: string; toChannelId: string | null; toName: string };
  if (move.kind === "convert") {
    const spaceId = newId(), generalId = newId(), name = move.name.trim();
    const look = spacePresentation(from);
    steps.push(
      {
        label: `Crear el Entorno «${name}»`,
        mutation: {
          type: "create_space",
          generalChannelId: generalId,
          space: {
            id: spaceId, name, description: channel.description.trim() || channel.topic?.trim() || `Viene del Canal ${channel.name}, en ${from.name}.`.slice(0, spaceLimits.description),
            category: from.category, art: from.art, rules: splitRules(channel.rules ?? ""), visibility: move.visibility,
          },
        },
      },
      {
        label: "Aspecto e imagen",
        mutation: {
          type: "space_update", spaceId,
          patch: {
            ...(channel.accent ? { accent: channel.accent } : {}),
            presentation: {
              theme: channel.theme ?? look.theme, cover: channel.cover ?? null, language: look.language, tagline: channel.topic?.slice(0, spaceLimits.tagline),
              ...(channel.customColor ? { customColor: channel.customColor } : {}), ...(channel.rating ? { rating: channel.rating } : {}),
            },
          },
        },
      },
      { label: "Primer Canal", mutation: { type: "channel_update", channelId: generalId, patch: settingsOf(channel, false) } },
    );
    goTo = { kind: "space", id: spaceId };
    forward = { toSpaceId: spaceId, toChannelId: null, toName: name };
  } else {
    const to = moveTargets(state, channel).find((space) => space.id === move.toSpaceId);
    if (!to) return no("No puedes crear Canales en ese Entorno.");
    const id = newId();
    const taken = state.channels.some((item) => item.spaceId === to.id && !item.archivedAt && item.name.toLocaleLowerCase("es") === channel.name.toLocaleLowerCase("es"));
    const name = taken ? `${channel.name.slice(0, 55)} (2)` : channel.name;
    const position = Math.max(-1, ...state.channels.filter((item) => item.spaceId === to.id).map((item) => item.position ?? 0)) + 1;
    steps.push(
      { label: `Crear «${name}» en ${to.name}`, mutation: { type: "create_channel", channel: { id, spaceId: to.id, name, description: channel.description.slice(0, 240) } } },
      { label: "Ajustes del Canal", mutation: { type: "channel_update", channelId: id, patch: { ...settingsOf(channel, true), groupId: null, position } } },
    );
    travels.push("Los ajustes: tipo, Máscaras, dados, archivos y modo lento");
    goTo = { kind: "channel", id };
    forward = { toSpaceId: to.id, toChannelId: id, toName: name };
  }

  if (move.kind !== "copy") {
    steps.push(
      { label: people.length ? `Invitar a ${people.length === 1 ? "una persona" : `${people.length} personas`}` : "Dejar el enlace", mutation: { type: "channel_forward", forward: { ...forward, channelId, spaceId: from.id, invited: people, movedBy: state.ownerId, movedAt: now } } },
      { label: "Archivar el Canal de antes", mutation: { type: "channel_archive", channelId, archived: true, at: now } },
    );
    if (people.length) travels.push(people.length === 1 ? "Una invitación para la otra persona que participa" : `Una invitación para las ${people.length} personas que participan`);
    stays.push("El Canal de antes queda archivado, con el enlace al sitio nuevo.");
  }
  stays.unshift("Los mensajes: son de quien los escribió y no se vuelven a publicar.");
  if (state.entries.some((entry) => entry.channelId === channelId)) stays.push("Las Entradas publicadas en el Canal.");
  if (channel.roleAccess?.length || channel.access === "invite")
    stays.push(move.kind === "convert" ? "Los permisos por rol." : "Los permisos por rol. El Canal nuevo empieza con candado.");

  const rehearsed = rehearse(state, steps);
  if (!rehearsed.ok) return rehearsed;
  if (rehearsed.value.failed.length) return no(rehearsed.value.failed[0].reason);
  return ok({
    id: newId(), kind: move.kind, createdAt: now, steps, travels, stays, goTo,
    title: move.kind === "convert" ? `«${channel.name}» pasa a ser un Entorno` : move.kind === "move" ? `Mudar «${channel.name}»` : `Copiar «${channel.name}»`,
  });
}

/** With `whole` it keeps its own look and rules. As the first Channel of a new Space, they already belong to the Space. */
function settingsOf(channel: SocialChannel, whole: boolean): ChannelPatch {
  const { kind, icon, topic, slowMode, features, rating, cover, rules, theme, accent, customColor } = channel;
  const closed = whole && (channel.access === "invite" || !!channel.roleAccess?.length);
  const patch: ChannelPatch = {
    kind, icon, topic, slowMode, features, rating,
    ...(whole ? { cover, rules, theme, accent, customColor, ...(closed ? { access: "invite" as const } : {}) } : {}),
  };
  return Object.fromEntries(Object.entries(patch).filter(([, value]) => value !== undefined));
}
