import { canTrade } from "@nhur/domain";
import { useSocialSelector, useSocialStatus } from "@/features/social/social-context";
import { pageOnly } from "./block-kinds";
import type { BlockKind } from "./document";

/** LX only exists in the demonstration, and only between adults. `inner` is inside another block. */
export function useAllowedKinds(): (kind: BlockKind, inner?: boolean) => boolean {
  const { demo } = useSocialStatus(), trades = useSocialSelector(canTrade);
  return (kind, inner = false) => (inner && pageOnly.includes(kind) ? false : kind === "locked" || kind === "donation" ? demo && trades : true);
}
