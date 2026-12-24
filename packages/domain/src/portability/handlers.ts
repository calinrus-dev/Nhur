import { err, ok, ValidationFailure } from "@nhur/core";
import type { FeatureHandlers } from "../social/features";
import { countMember, type SocialState } from "../social/model";
import { hasSpacePermission, membershipRestriction } from "../social/roles";
import type { PortabilityMutation } from "./types";

const fail = (message: string) => err(new ValidationFailure(message));
export const FORWARD_LIMIT = 200;

/** Where a Channel went, when this account may follow it. */
export const forwardOf = (state: SocialState, channelId: string) => state.channelForwards?.find((row) => row.channelId === channelId);

export const portabilityHandlers: FeatureHandlers<PortabilityMutation> = {
  channel_forward: (state, { forward }) => {
    const channel = state.channels.find((item) => item.id === forward.channelId);
    const from = state.spaces.find((item) => item.id === forward.spaceId), to = state.spaces.find((item) => item.id === forward.toSpaceId);
    if (!channel || !from || channel.spaceId !== from.id) return fail("Este Canal ya no existe.");
    if (!hasSpacePermission(state, from, "delete_channels")) return fail("No tienes permiso para mudar este Canal.");
    if (!to || to.id === from.id || !state.memberships.includes(to.id)) return fail("El Entorno al que se muda no está disponible.");
    if (forward.toChannelId && !state.channels.some((item) => item.id === forward.toChannelId && item.spaceId === to.id)) return fail("El Canal nuevo no está disponible.");
    if (
      forward.movedBy !== state.ownerId || !Number.isFinite(Date.parse(forward.movedAt)) || !forward.toName.trim() || forward.toName.length > 60 ||
      forward.invited.length > FORWARD_LIMIT || new Set(forward.invited).size !== forward.invited.length || forward.invited.includes(state.ownerId)
    )
      return fail("Revisa los datos de la mudanza.");
    return ok({ ...state, channelForwards: [...(state.channelForwards ?? []).filter((row) => row.channelId !== forward.channelId), forward] });
  },

  channel_follow: (state, { channelId }) => {
    const forward = forwardOf(state, channelId);
    if (!forward) return fail("Este Canal no se ha mudado.");
    const to = state.spaces.find((item) => item.id === forward.toSpaceId);
    const invited = forward.invited.includes(state.ownerId), member = state.memberships.includes(forward.toSpaceId);
    if (!invited && !member && to?.visibility !== "public") return fail("Pide una invitación para entrar en el Entorno nuevo.");
    if (membershipRestriction(state, forward.toSpaceId)?.kind === "ban") return fail("Tu acceso a ese Entorno está suspendido.");
    // A private Space is unknown here until the server sends it.
    if (!to) return ok(state);
    return ok({
      ...state,
      memberships: member ? state.memberships : [...state.memberships, to.id],
      spaces: member ? state.spaces : countMember(state.spaces, to.id, 1),
      channels: state.channels.map((item) =>
        invited && item.id === forward.toChannelId && item.access === "invite" && !item.memberIds?.includes(state.ownerId)
          ? { ...item, memberIds: [...(item.memberIds ?? []), state.ownerId] }
          : item),
    });
  },
};
