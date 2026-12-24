import { canOpenSpace, NOT_FOR_YOU } from "../safety/access";
import type { SocialEntry, SocialState } from "../social/model";
import { canReadEntry } from "../social/publishing";
import { membershipRestriction } from "../social/roles";

/** Why this account cannot take part in a place, or null when it can. */
export function participationError(state: SocialState, spaceId: string | null, action: string): string | null {
  if (!spaceId) return null;
  const space = state.spaces.find((item) => item.id === spaceId);
  if (space && !canOpenSpace(state, space)) return NOT_FOR_YOU;
  if (!state.memberships.includes(spaceId)) return `Únete al Entorno para ${action}.`;
  if (membershipRestriction(state, spaceId)) return "Tienes una restricción activa en este Entorno. Consulta su motivo en tu perfil.";
  return null;
}
export const readableEntry = (state: SocialState, entryId: string): SocialEntry | undefined =>
  state.entries.find((entry) => entry.id === entryId && canReadEntry(state, entry));
export const validDate = (value: string) => value.length <= 80 && Number.isFinite(Date.parse(value));
