import { err, ok, ValidationFailure } from "@nhur/core";
import type { FeatureHandlers, SpaceMutation } from "../social/features";
import type { SocialState } from "../social/model";
import { hasSpacePermission } from "../social/roles";
import { spacePresentation } from "./home";
import { spacePatchError } from "./validation";

export * from "./home";
export * from "./presets";
export * from "./templates";
export * from "./theme-code";
export * from "./validation";

const fail = (message: string) => err(new ValidationFailure(message));
const without = (ids: string[] | undefined, id: string) => ids?.filter((item) => item !== id);

export const canManageSpace = (state: SocialState, spaceId: string) => {
  const space = state.spaces.find((item) => item.id === spaceId);
  return !!space && state.memberships.includes(spaceId) && hasSpacePermission(state, space, "manage_space");
};
export const spaceHandlers: FeatureHandlers<SpaceMutation> = {
  space_update: (state, { spaceId, patch }) => {
    if (!canManageSpace(state, spaceId)) return fail("Necesitas permiso para cambiar este Entorno.");
    const problem = spacePatchError(patch);
    if (problem) return fail(problem);
    const { presentation, ...details } = patch;
    return ok({
      ...state,
      spaces: state.spaces.map((space) =>
        space.id === spaceId
          ? { ...space, ...details, ...(presentation ? { presentation: { ...spacePresentation(space), ...presentation } } : {}) }
          : space,
      ),
    });
  },
  space_leave: (state, { spaceId }) => {
    const space = state.spaces.find((item) => item.id === spaceId);
    if (!space || !state.memberships.includes(spaceId)) return fail("Ya no formas parte de este Entorno.");
    if (space.ownerId === state.ownerId) return fail("Este Entorno es tuyo, así que no puedes salir de él.");
    const me = state.ownerId;
    return ok({
      ...state,
      memberships: state.memberships.filter((id) => id !== spaceId),
      // Staff, roles and private Channels leave with the membership.
      spaces: state.spaces.map((item) =>
        item.id === spaceId
          ? {
              ...item,
              ...(item.memberCount === undefined ? {} : { memberCount: Math.max(0, item.memberCount - 1) }),
              admins: without(item.admins, me),
              moderators: without(item.moderators, me),
              presentation: item.presentation && {
                ...item.presentation,
                roles: item.presentation.roles.map((role) => ({ ...role, memberIds: role.memberIds.filter((id) => id !== me) })),
              },
            }
          : item,
      ),
      channels: state.channels.map((channel) =>
        channel.spaceId === spaceId && channel.memberIds?.includes(me)
          ? { ...channel, memberIds: without(channel.memberIds, me) }
          : channel,
      ),
    });
  },
};
