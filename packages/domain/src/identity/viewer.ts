import type { SocialState } from "../social/model";

/** Who looks at a profile when its owner checks how others see it. */
export type ProfileViewer = { kind: "anyone" } | { kind: "follower" } | { kind: "member"; spaceId: string };

/** The same data as another account would have it, so every reading rule answers for that person. */
export function viewerState(state: SocialState, viewer: ProfileViewer | null | undefined): SocialState {
  if (!viewer) return state;
  return {
    ...state,
    ownerId: "profile-viewer",
    memberships: viewer.kind === "member" ? [viewer.spaceId] : [],
    blocked: [],
    moderationActions: [],
    economy: undefined,
    // Their age is not known, so they see what anyone would.
    age: undefined,
  };
}
/** Whether that person could start a direct conversation. Accounts have a server rule; the demonstration, its own preference. */
export function viewerCanWrite(state: SocialState, viewer: ProfileViewer) {
  if (state.directPolicy) return state.directPolicy === "shared" && viewer.kind === "member";
  const open = state.privacy?.directMessages ?? "invite";
  return open === "everyone" || (open === "invite" && viewer.kind === "member");
}
