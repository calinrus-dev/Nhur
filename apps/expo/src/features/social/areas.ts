import { useSocialSelector } from "./social-context";

/** Areas whose operations wait for the server. The demo has them all, because it lives on this device. */
export type Area = "age" | "governance" | "groups" | "packs" | "portability" | "push" | "roleLook";
/** Add an area here once its migration is live. Until then an account does not see controls that would fail. */
const onServer = new Set<Area>(["age", "governance", "groups", "packs", "portability", "push", "roleLook"]);
export const useAreaReady = (area: Area) => useSocialSelector((s) => s.ownerId === "demo-v1") || onServer.has(area);
