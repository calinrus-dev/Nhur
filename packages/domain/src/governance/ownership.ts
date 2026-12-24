import { ok, type Failure, type Result } from "@nhur/core";
import type { SocialSpace, SocialState } from "../social/model";
import { activeModeration, memberRank } from "../social/roles";
import { DAY, later, no, put, spaceOf, type Op } from "./shared";
import type { OwnershipOffer } from "./types";

export const OFFER_DAYS = 14;
export const CLOSURE_DAYS = 30;
export const HEIRS = 5;
const owned = (state: SocialState, spaceId: string) => {
  const space = spaceOf(state, spaceId);
  return space?.ownerId === state.ownerId ? space : undefined;
};
/** Whether someone can receive a Space. That they are still a member is only known by the server. */
const canReceive = (state: SocialState, space: SocialSpace, userId: string) => !!userId && userId !== space.ownerId && !activeModeration(state, space.id, userId).length;

/** Offer that waits for an answer. */
export const openOffer = (state: SocialState, spaceId: string, now: number): OwnershipOffer | undefined =>
  state.ownershipOffers?.find((offer) => offer.spaceId === spaceId && Date.parse(offer.expiresAt) > now);
export function offerOwnership(state: SocialState, { id, spaceId, userId, at }: Op<"ownership_offer">): Result<SocialState, Failure> {
  const space = owned(state, spaceId);
  if (!space) return no("Solo la propiedad puede traspasar el Entorno.");
  if (!canReceive(state, space, userId)) return no("Esta persona no puede recibir el Entorno ahora.");
  if (openOffer(state, spaceId, Date.parse(at))) return no("Ya hay un traspaso pendiente. Cancélalo antes.");
  const offers = state.ownershipOffers?.filter((offer) => offer.spaceId !== spaceId);
  return ok({ ...state, ownershipOffers: put(offers, { id, spaceId, fromId: state.ownerId, toId: userId, at, expiresAt: later(at, OFFER_DAYS * DAY) }) });
}
/** Changes the owner. The previous one stays in administration, unless the account is going away. */
export function handOver(space: SocialSpace, userId: string, stays = true): SocialSpace {
  const previous = space.ownerId, others = (ids: string[] | undefined) => (ids ?? []).filter((id) => id !== userId && id !== previous);
  return { ...space, ownerId: userId, admins: [...others(space.admins), ...(stays && previous ? [previous] : [])], moderators: others(space.moderators) };
}
export function answerOwnership(state: SocialState, { offerId, accept, at }: Op<"ownership_answer">): Result<SocialState, Failure> {
  const offer = state.ownershipOffers?.find((item) => item.id === offerId), space = spaceOf(state, offer?.spaceId ?? "");
  if (!offer || !space || offer.toId !== state.ownerId || space.ownerId !== offer.fromId || Date.parse(offer.expiresAt) <= Date.parse(at)) return no("Este traspaso ya no está disponible.");
  const rest = { ...state, ownershipOffers: state.ownershipOffers!.filter((item) => item.id !== offerId) };
  if (!accept) return ok(rest);
  if (!state.memberships.includes(space.id) || !canReceive(state, space, state.ownerId)) return no("Ahora mismo no puedes recibir este Entorno.");
  return ok({
    ...rest,
    spaces: rest.spaces.map((item) => (item.id === space.id ? handOver(item, state.ownerId) : item)),
    // They were the wishes of the previous owner.
    successions: rest.successions?.filter((item) => item.spaceId !== space.id),
    closures: rest.closures?.filter((item) => item.spaceId !== space.id),
  });
}
export function cancelOwnership(state: SocialState, { offerId }: Op<"ownership_cancel">): Result<SocialState, Failure> {
  const offer = state.ownershipOffers?.find((item) => item.id === offerId);
  if (!offer) return ok(state);
  return offer.fromId === state.ownerId ? ok({ ...state, ownershipOffers: state.ownershipOffers!.filter((item) => item.id !== offerId) }) : no("Solo puede cancelarlo quien lo envió.");
}

export function saveSuccession(state: SocialState, { spaceId, heirIds, at }: Op<"succession_save">): Result<SocialState, Failure> {
  const space = owned(state, spaceId);
  if (!space) return no("Solo la propiedad puede nombrar a quien hereda el Entorno.");
  if (heirIds.length > HEIRS || new Set(heirIds).size !== heirIds.length || heirIds.some((id) => !canReceive(state, space, id))) return no("Elige hasta cinco personas distintas y sin medidas activas.");
  const others = state.successions?.filter((item) => item.spaceId !== spaceId);
  return ok({ ...state, successions: heirIds.length ? put(others, { id: spaceId, spaceId, heirIds, at }) : others });
}
export function declineSuccession(state: SocialState, { spaceId }: Op<"succession_decline">): Result<SocialState, Failure> {
  const plan = state.successions?.find((item) => item.spaceId === spaceId);
  if (!plan?.heirIds.includes(state.ownerId)) return ok(state);
  const heirIds = plan.heirIds.filter((id) => id !== state.ownerId), others = state.successions!.filter((item) => item.spaceId !== spaceId);
  return ok({ ...state, successions: heirIds.length ? put(others, { ...plan, heirIds }) : others });
}
export function closeSpace(state: SocialState, { spaceId, on, at }: Op<"space_close">): Result<SocialState, Failure> {
  if (!owned(state, spaceId)) return no("Solo la propiedad puede cerrar el Entorno.");
  if (!on) return ok({ ...state, closures: state.closures?.filter((item) => item.spaceId !== spaceId) });
  if (state.closures?.some((item) => item.spaceId === spaceId)) return ok(state);
  return ok({ ...state, closures: put(state.closures, { id: spaceId, spaceId, at, erasesAt: later(at, CLOSURE_DAYS * DAY) }) });
}

/** Who would inherit a Space now, or undefined when nobody would. */
export const heirOf = (state: SocialState, space: SocialSpace) => state.successions?.find((item) => item.spaceId === space.id)?.heirIds.find((id) => canReceive(state, space, id));
/** Own Spaces that would be left without anyone if the account went away. While there is one, the account cannot be deleted. */
export const homelessSpaces = (state: SocialState): SocialSpace[] =>
  state.spaces.filter((space) => space.ownerId === state.ownerId && !heirOf(state, space) && !state.closures?.some((item) => item.spaceId === space.id));
/** The team first, by rank: whoever already looks after it is the best guess. */
export const heirCandidates = (state: SocialState, space: SocialSpace, userIds: readonly string[]) =>
  userIds.filter((id) => canReceive(state, space, id)).sort((a, b) => memberRank(space, b) - memberRank(space, a));
