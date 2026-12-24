import { hasSpacePermission } from "./roles";
import type { SocialChannel, SocialSpace, SocialState } from "./model";

export type NewSpace = Pick<SocialSpace,
  "id" | "name" | "description" | "category" | "art" | "rules" | "visibility"
>;
export type NewChannel = Pick<SocialChannel, "id" | "spaceId" | "name" | "description">;

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

export const isNewEntityId = (value: unknown): value is string =>
  typeof value === "string" &&
  /^[\da-f]{8}-[\da-f]{4}-4[\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/.test(value);

const textFits = (value: unknown, minimum: number, maximum: number): value is string =>
  typeof value === "string" && value.trim().length >= minimum && value.length <= maximum;

export function isNewSpace(value: unknown): value is NewSpace {
  return isObject(value) && isNewEntityId(value.id) &&
    textFits(value.name, 1, 60) && textFits(value.description, 1, 500) &&
    textFits(value.category, 1, 40) && (value.visibility === "public" || value.visibility === "private") &&
    (value.art === "pixel" || value.art === "world" || value.art === "role") &&
    Array.isArray(value.rules) && value.rules.length <= 20 &&
    value.rules.every((rule) => textFits(rule, 1, 500)) &&
    value.rules.join("\n").length <= 2000 &&
    Object.keys(value).every((key) =>
      ["id", "name", "description", "category", "art", "rules", "visibility"].includes(key));
}

export function isNewChannel(value: unknown): value is NewChannel {
  return isObject(value) && isNewEntityId(value.id) && value.id !== value.spaceId &&
    textFits(value.spaceId, 1, 128) && textFits(value.name, 1, 60) &&
    textFits(value.description, 0, 240) &&
    Object.keys(value).every((key) => ["id", "spaceId", "name", "description"].includes(key));
}

export function canCreateChannel(state: SocialState, space: SocialSpace) {
  return state.memberships.includes(space.id) && hasSpacePermission(state, space, "manage_channels");
}
