/** Seconds that each fictional person talks in a demonstration room. */
const TURN = 4;

export const demoSpeakerAt = (userIds: string[], seconds: number): string | undefined =>
  userIds.length ? userIds[Math.floor(seconds / TURN) % userIds.length] : undefined;
