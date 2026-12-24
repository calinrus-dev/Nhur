import { createContext, useContext } from "react";
import { useViewportWidth } from "@/hooks/use-viewport-width";

/** Widths of the window where the navigation changes. Decided in docs/decisions/0005-adaptive-navigation.md. */
export const cuts = { medium: 600, expanded: 840, large: 1200 } as const;
export type Size = "compact" | keyof typeof cuts;
export function useSize(): Size {
  const width = useViewportWidth();
  return width >= cuts.large ? "large" : width >= cuts.expanded ? "expanded" : width >= cuts.medium ? "medium" : "compact";
}
export interface Pane {
  /** Of what is left for a screen, without the panels that are fixed beside it. */
  width: number;
  /** Room that the folded panels take from the ends of the top bar, for their buttons. */
  left: number;
  right: number;
}
export const PaneContext = createContext<Pane | null>(null);
export const usePane = (): Pane => {
  const width = useViewportWidth();
  return useContext(PaneContext) ?? { width, left: 0, right: 0 };
};
/** From this width a screen has room for two columns of its own. */
const WIDE = 760;
export const useWide = () => usePane().width >= WIDE;
