import { err, ok, ValidationFailure } from "@nhur/core";
import type { FeatureHandlers, IdentityMutation, MaskSection, SpaceProfile } from "../social/features";
import type { SocialState } from "../social/model";
import { membershipRestriction } from "../social/roles";
import { isPictureRef, isThemeSpec, type PictureRef } from "../social/theme-spec";
import { identityLimits as max } from "./limits";
import { cosmeticsError } from "./cosmetics";
import { isWebAddress, pinsError } from "./pins";
import { checkInReward, daysBetween, isDay } from "./streak";

export * from "./cosmetics";
export * from "./levels";
export * from "./limits";
export * from "./masks";
export * from "./member-view";
export * from "./pins";
export * from "./streak";
export * from "./viewer";

const fail = (message: string) => err(new ValidationFailure(message));
const fits = (value: string, limit: number) => value.length <= limit;
const filled = (value: string, limit: number) => !!value.trim() && value.length <= limit;
const picture = (value: PictureRef | null | undefined) => value == null || isPictureRef(value);

/** Why this account cannot act inside a Space, or null. */
function blockedInSpace(state: SocialState, spaceId: string) {
  if (!state.memberships.includes(spaceId)) return "Únete al Entorno primero.";
  return membershipRestriction(state, spaceId) ? "Tienes una restricción activa en este Entorno." : null;
}
function saveOwnProfile(state: SocialState, spaceId: string, joinedAt: string, change: (profile: SpaceProfile) => SpaceProfile): SocialState {
  const mine = (row: SpaceProfile) => row.userId === state.ownerId && row.spaceId === spaceId;
  const rows = state.spaceProfiles ?? [];
  const current = rows.find(mine) ?? {
    userId: state.ownerId, spaceId, name: "", avatar: null, cover: null, bio: "", titles: [],
    joinedAt, reputation: 0, streak: 0, lastCheckIn: null, pinnedEntryIds: [],
  };
  return { ...state, spaceProfiles: rows.some(mine) ? rows.map((row) => (mine(row) ? change(row) : row)) : [...rows, change(current)] };
}
function sectionError(section: MaskSection) {
  if (!section.id || !filled(section.title, max.sectionTitle)) return "Pon un título a cada sección (máximo 40 caracteres).";
  const valid =
    fits(section.text ?? "", max.sectionText) &&
    (section.fields?.length ?? 0) <= max.fields &&
    (section.fields ?? []).every((field) => filled(field.label, max.linkLabel) && fits(field.value, max.fieldValue)) &&
    (section.stats?.length ?? 0) <= max.stats &&
    (section.stats ?? []).every((stat) => filled(stat.label, max.linkLabel) && stat.max >= 1 && stat.max <= max.statMax && stat.value >= 0 && stat.value <= stat.max) &&
    (section.tags?.length ?? 0) <= max.tags &&
    (section.tags ?? []).every((tag) => filled(tag, max.tag)) &&
    (section.images?.length ?? 0) <= max.images &&
    (section.images ?? []).every(isPictureRef);
  return valid ? null : `Revisa la sección «${section.title}»: falta un nombre o algo es demasiado largo.`;
}

export const identityHandlers: FeatureHandlers<IdentityMutation> = {
  profile_card: (state, { card }) => {
    if (!picture(card.photo) || !picture(card.cover)) return fail("La imagen no es válida.");
    if (card.theme && !isThemeSpec(card.theme)) return fail("El aspecto elegido no es válido.");
    if (!fits(card.pronouns ?? "", max.pronouns)) return fail("Los pronombres admiten 40 caracteres.");
    if (card.status && (!fits(card.status.emoji, max.statusEmoji) || !fits(card.status.text, max.status)))
      return fail("El estado admite un emoji y 80 caracteres.");
    const links = card.links ?? [];
    if (links.length > max.links || !links.every((link) => filled(link.label, max.linkLabel) && isWebAddress(link.url)))
      return fail("Cada enlace necesita un nombre y una dirección que empiece por https://.");
    if ((card.pinnedEntryIds?.length ?? 0) > max.pinned) return fail("Puedes fijar hasta seis Entradas.");
    const problem = pinsError(card.pins ?? []) ?? cosmeticsError(state, card.cosmetics);
    if (problem) return fail(problem);
    return ok({ ...state, profile: { ...state.profile, card } });
  },

  space_profile_save: (state, { spaceId, patch }) => {
    const blocked = blockedInSpace(state, spaceId);
    if (blocked) return fail(blocked);
    if (!fits(patch.name ?? "", max.name)) return fail("El nombre admite 40 caracteres.");
    if (!fits(patch.bio ?? "", max.bio)) return fail("La biografía admite 500 caracteres.");
    if (!picture(patch.avatar) || !picture(patch.cover)) return fail("La imagen no es válida.");
    if (patch.theme && !isThemeSpec(patch.theme)) return fail("El aspecto elegido no es válido.");
    if ((patch.pinnedEntryIds?.length ?? 0) > max.pinned) return fail("Puedes fijar hasta seis Entradas.");
    return ok(saveOwnProfile(state, spaceId, new Date().toISOString(), (profile) => ({ ...profile, ...patch })));
  },

  mask_save: (state, { mask }) => {
    const blocked = blockedInSpace(state, mask.spaceId);
    if (blocked) return fail(blocked);
    const masks = state.masks ?? [];
    const current = masks.find((item) => item.id === mask.id);
    if (mask.ownerId !== state.ownerId || (current && (current.ownerId !== state.ownerId || current.spaceId !== mask.spaceId)))
      return fail("Solo puedes cambiar tus propias Máscaras.");
    if (!mask.id || !filled(mask.name, max.name)) return fail("Tu Máscara necesita un nombre de hasta 40 caracteres.");
    if (!fits(mask.tagline, max.tagline)) return fail("El lema admite 120 caracteres.");
    if (!/^#[0-9a-f]{6}$/i.test(mask.color) || !picture(mask.avatar) || !picture(mask.cover))
      return fail("Revisa el color y las imágenes.");
    if (mask.sections.length > max.sections) return fail("Una ficha admite hasta 12 secciones.");
    const problem = mask.sections.map(sectionError).find(Boolean);
    if (problem) return fail(problem);
    if (!current && masks.filter((item) => item.ownerId === state.ownerId && item.spaceId === mask.spaceId && !item.archived).length >= max.masksPerSpace)
      return fail("Puedes tener hasta 20 Máscaras en cada Entorno.");
    return ok({ ...state, masks: current ? masks.map((item) => (item === current ? mask : item)) : [...masks, mask] });
  },

  mask_remove: (state, { maskId }) => {
    const mask = state.masks?.find((item) => item.id === maskId);
    if (mask?.ownerId !== state.ownerId) return fail("Solo puedes eliminar tus propias Máscaras.");
    return ok({ ...state, masks: state.masks!.filter((item) => item !== mask) });
  },

  follow: (state, { userId, on }) => {
    if (!userId || userId === state.ownerId) return fail("No puedes seguir esa cuenta.");
    if (on && state.blocked.includes(userId)) return fail("Desbloquea esta cuenta para seguirla.");
    const current = state.follows ?? [];
    if (current.includes(userId) === on) return ok(state);
    return ok({
      ...state,
      follows: on ? [...current, userId] : current.filter((id) => id !== userId),
      spaceProfiles: state.spaceProfiles?.map((row) =>
        row.userId === userId && row.followerCount !== undefined ? { ...row, followerCount: Math.max(0, row.followerCount + (on ? 1 : -1)) } : row),
    });
  },

  check_in: (state, { spaceId, day }) => {
    const blocked = blockedInSpace(state, spaceId);
    if (blocked) return fail(blocked);
    if (!isDay(day)) return fail("La fecha no es válida.");
    const last = state.spaceProfiles?.find((row) => row.userId === state.ownerId && row.spaceId === spaceId)?.lastCheckIn;
    const gap = last ? daysBetween(last, day) : null;
    if (gap !== null && gap <= 0) return fail("Ya has pasado hoy. Vuelve mañana para seguir la racha.");
    return ok(saveOwnProfile(state, spaceId, `${day}T12:00:00.000Z`, (profile) => {
      const streak = gap === 1 ? profile.streak + 1 : 1;
      return { ...profile, streak, lastCheckIn: day, reputation: profile.reputation + checkInReward(streak) };
    }));
  },
};
