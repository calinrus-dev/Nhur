import type { DirectPolicy, PrivacyPreferences, SocialState } from "../social/model";
import { isMinor } from "./age";

/** The option that protects is the one that comes set. */
export const defaultPrivacy: PrivacyPreferences = {
  status: "online",
  presence: "private",
  receipts: "private",
  directMessages: "invite",
  sounds: false,
  soundVolume: 0.5,
};
// Kept apart so each reading gives the same lists: a selector that finds new ones every time never settles.
const forMinors = {
  presence: ["mutual", "private", "nobody"], receipts: ["mutual", "private", "none"],
  directMessages: ["invite", "nobody"], directPolicy: ["existing", "closed"],
} as const;
const forAdults = {
  presence: ["everyone", "private", "nobody"], receipts: ["all", "private", "none"],
  directMessages: ["everyone", "invite", "nobody"], directPolicy: ["shared", "existing", "closed"],
} as const;
/** Options from more open to more closed. A minor cannot choose the ones that open to strangers. */
export const privacyOptions = (state: Pick<SocialState, "age">) => (isMinor(state) ? forMinors : forAdults);
/** What really applies to this account: its choice, or the closest one that its age allows. */
export function ownPrivacy(state: Pick<SocialState, "age" | "privacy">): PrivacyPreferences {
  const chosen = state.privacy ?? defaultPrivacy;
  if (!isMinor(state)) return chosen;
  return {
    ...chosen,
    presence: chosen.presence === "everyone" || !state.privacy ? "mutual" : chosen.presence,
    receipts: chosen.receipts === "all" || !state.privacy ? "mutual" : chosen.receipts,
    directMessages: chosen.directMessages === "everyone" ? "invite" : chosen.directMessages,
  };
}
export const ownDirectPolicy = (state: Pick<SocialState, "age" | "directPolicy">): DirectPolicy => {
  const chosen = state.directPolicy ?? "existing";
  return chosen === "shared" && isMinor(state) ? "existing" : chosen;
};
/** Whether to tell the other side that a message was read. */
export function sendsReceipt(state: SocialState, conversationId: string, isPrivate: boolean) {
  const { receipts } = ownPrivacy(state);
  if (receipts === "all") return true;
  return isPrivate && (receipts === "private" || (receipts === "mutual" && !!state.follows?.includes(conversationId.slice("dm:".length))));
}
/** From 22 to 8 a minor's notices arrive without sound or banner. `hour` is the local one. */
export const quietHour = (state: Pick<SocialState, "age">, hour: number) => isMinor(state) && (hour >= 22 || hour < 8);
