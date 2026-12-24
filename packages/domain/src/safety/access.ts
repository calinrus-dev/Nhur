import type { SocialMask, WikiPage } from "../social/features";
import type { SocialChannel, SocialEntry, SocialMessage, SocialSpace, SocialState } from "../social/model";
import { reachesAge, reachesSpace } from "./age";
import { isPlainRating, strictestRating } from "./rating";
import type { ContentRating, SensitiveChoice, SensitiveReason } from "./types";

/** Same words everywhere, so nobody learns from them what is behind. */
export const NOT_FOR_YOU = "No está disponible para tu cuenta.";

const spaceOf = (state: SocialState, id: string | null) => (id ? state.spaces.find((space) => space.id === id) : undefined);
const channelOf = (state: SocialState, id: string | null) => (id ? state.channels.find((channel) => channel.id === id) : undefined);

// What each thing asks for, counting where it is.
export const spaceRating = (state: SocialState, spaceId: string | null) => strictestRating(spaceOf(state, spaceId)?.presentation?.rating);
export const channelRating = (state: SocialState, channel: SocialChannel) =>
  strictestRating(spaceOf(state, channel.spaceId)?.presentation?.rating, channel.rating);
export const entryRating = (state: SocialState, entry: SocialEntry) =>
  strictestRating(spaceOf(state, entry.spaceId)?.presentation?.rating, channelOf(state, entry.channelId)?.rating, entry.rating);
export const placedRating = (state: SocialState, item: Pick<WikiPage | SocialMask, "spaceId" | "rating">) =>
  strictestRating(spaceOf(state, item.spaceId)?.presentation?.rating, item.rating);

export const canOpenSpace = (state: SocialState, space: SocialSpace) => reachesSpace(state, space, space.presentation?.rating);
export const canOpenChannel = (state: SocialState, channel: SocialChannel) =>
  reachesSpace(state, spaceOf(state, channel.spaceId), channelRating(state, channel));

type Viewer = Pick<SocialState, "age" | "sensitive">;
const choiceOf = (state: Viewer, reason: SensitiveReason): SensitiveChoice => state.sensitive?.[reason] ?? "cover";
export const setSensitiveChoice = (state: SocialState, reason: SensitiveReason, choice: SensitiveChoice): SocialState =>
  ({ ...state, sensitive: { ...state.sensitive, [reason]: choice } });

/** `closed` is about the age and nobody can lift it; `hide`, a choice of the person; `cover` waits for a touch. */
export type VeilState = "none" | "cover" | "hide" | "closed";
export function veilOf(state: Viewer, rating: ContentRating | null | undefined, own = false): VeilState {
  if (own || !rating || isPlainRating(rating)) return "none";
  if (!reachesAge(state, rating.age)) return "closed";
  const choices = rating.reasons.map((reason) => choiceOf(state, reason));
  return choices.includes("hide") ? "hide" : !choices.length || choices.includes("cover") ? "cover" : "none";
}
/** Not one's own, and either not for this age or hidden in Settings. The team of a place always sees what is in it. */
const shut = (state: SocialState, authorId: string, space: SocialSpace | undefined, rating: ContentRating | undefined, team: boolean) => {
  if (authorId === state.ownerId) return false;
  const veil = veilOf(state, rating);
  return (veil === "closed" && !reachesSpace(state, space, rating)) || (veil === "hide" && !team);
};
const staffOf = (state: SocialState, space: SocialSpace | undefined) =>
  !!space && (space.ownerId === state.ownerId || !!space.admins?.includes(state.ownerId) || !!space.moderators?.includes(state.ownerId));
export const entryIsShut = (state: SocialState, entry: SocialEntry) => {
  const space = spaceOf(state, entry.spaceId);
  return shut(state, entry.authorId, space, entryRating(state, entry), staffOf(state, space));
};
export const wikiPageIsShut = (state: SocialState, page: WikiPage) => {
  const space = spaceOf(state, page.spaceId);
  return shut(state, page.authorId, space, placedRating(state, page), staffOf(state, space));
};
/** Whether the age of this account, and what it hides in Settings, let it open a wiki or one of its pages. */
export const opensWiki = (state: SocialState, spaceId: string, page?: WikiPage) => {
  const space = spaceOf(state, spaceId);
  return !!space && canOpenSpace(state, space) && !(page && wikiPageIsShut(state, page));
};
export const maskIsShut = (state: SocialState, mask: SocialMask) => {
  const space = spaceOf(state, mask.spaceId);
  return shut(state, mask.ownerId, space, placedRating(state, mask), staffOf(state, space));
};

/** Whether a Space can be shown at all: in the directory, in a search or as a card. */
export const visibleSpace = (state: SocialState, space: SocialSpace) => {
  const member = state.memberships.includes(space.id);
  return (member || space.visibility === "public") && canOpenSpace(state, space) &&
    (member || veilOf(state, space.presentation?.rating) !== "hide");
};

/** Name of each reason, as it is read after «Tapado por». */
export const reasonNames: Record<SensitiveReason, string> = {
  violence: "Violencia", gore: "Sangre o heridas", horror: "Terror", distress: "Temas duros", substances: "Alcohol y drogas",
  language: "Lenguaje fuerte", suggestive: "Insinuaciones", flashing: "Luces que parpadean", spoiler: "Destripe",
};
export const ratingText = (rating: ContentRating) =>
  [...(rating.age ? [`+${rating.age}`] : []), ...rating.reasons.map((reason) => reasonNames[reason] ?? "Contenido sensible")].join(" · ");
/**
 * What is said of a message in one line, without opening it: in the inbox, a notice, a quote or a search. Undefined when it
 * can be told. Its own author does not need the warning, but a quote is read by everyone: pass `quoted`.
 */
export function coveredLine(state: SocialState, message: Pick<SocialMessage, "authorId" | "rating">, quoted = false): string | undefined {
  if (!message.rating || isPlainRating(message.rating)) return undefined;
  const veil = quoted ? "cover" : veilOf(state, message.rating, message.authorId === state.ownerId);
  return veil === "none" ? undefined : veil === "closed" ? "Mensaje no disponible para tu cuenta" : `Mensaje tapado · ${ratingText(message.rating)}`;
}
