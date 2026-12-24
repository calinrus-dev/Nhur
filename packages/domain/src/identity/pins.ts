import type { ProfileCard, ProfilePin } from "../social/features";
import type { SocialState } from "../social/model";
import { isPictureRef } from "../social/theme-spec";
import { identityLimits as max } from "./limits";

/** Decorated part of anyone's profile, as far as this device knows it. */
export const publicCard = (state: SocialState, userId: string): ProfileCard | undefined =>
  userId === state.ownerId
    ? state.profile.card
    : state.spaceProfiles?.find((row) => row.userId === userId && row.card)?.card;

/** Two pins with the same key are the same thing. */
export const pinKey = (pin: ProfilePin) =>
  pin.kind === "image" ? `image:${pin.picture}` : pin.kind === "quote" ? `quote:${pin.text}` : pin.kind === "link" ? `link:${pin.url}` : `${pin.kind}:${pin.id}`;

/** Everything a person keeps at the top. Profiles from before the mosaic only have highlighted Entries. */
export function profilePins(state: SocialState, userId: string): ProfilePin[] {
  const card = publicCard(state, userId);
  if (card?.pins) return card.pins;
  const local = (state.spaceProfiles ?? []).filter((row) => row.userId === userId).flatMap((row) => row.pinnedEntryIds);
  return [...new Set([...(card?.pinnedEntryIds ?? []), ...local])].slice(0, max.pins).map((id) => ({ kind: "entry", id }));
}
/** Space of a pin, null when it has none and undefined when what it points to is gone. */
export function pinSpace(state: SocialState, pin: ProfilePin): string | null | undefined {
  switch (pin.kind) {
    case "entry": return state.entries.find((entry) => entry.id === pin.id)?.spaceId;
    case "mask": return state.masks?.find((mask) => mask.id === pin.id)?.spaceId;
    case "wiki": return state.wikiPages?.find((page) => page.id === pin.id)?.spaceId;
    case "space": return state.spaces.find((space) => space.id === pin.id)?.id;
    default: return null;
  }
}
export function pinsError(pins: readonly ProfilePin[]) {
  if (pins.length > max.pins) return `Puedes fijar hasta ${max.pins} cosas.`;
  if (new Set(pins.map(pinKey)).size !== pins.length) return "Eso ya está fijado en tu perfil.";
  const valid = pins.every((pin) => {
    switch (pin.kind) {
      case "image": return isPictureRef(pin.picture) && (pin.caption ?? "").length <= max.pinCaption;
      case "quote": return !!pin.text.trim() && pin.text.length <= max.pinQuote && (pin.author ?? "").length <= max.linkLabel;
      case "link": return !!pin.label.trim() && pin.label.length <= max.linkLabel && isWebAddress(pin.url);
      default: return !!pin.id;
    }
  });
  return valid ? null : "Revisa lo que quieres fijar: falta algo o es demasiado largo.";
}
export const isWebAddress = (url: string) => url.length <= max.url && /^https?:\/\/\S+\.\S+$/i.test(url);
