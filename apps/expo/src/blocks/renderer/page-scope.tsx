import { createContext, useContext, type PropsWithChildren } from "react";
import { View } from "react-native";
import { isEntryInk, pageScale, type PageStyle } from "@nhur/blocks";
import { ThemeProvider, useTheme, type GlowTheme } from "@/ui";
import { resolveGlowTheme } from "@nhur/ui";

const ScaleContext = createContext(1);
/** How much larger the text of this page is. */
export const usePageScale = () => useContext(ScaleContext);

/** The theme of the place with the paper, accent and letter of a page. The ink adapts to them. */
export function pageTheme(theme: GlowTheme, { paper, accent, font }: PageStyle): GlowTheme {
  if (!paper && !accent) return font ? { ...theme, font } : theme;
  const resolved = resolveGlowTheme(
    [{ canvas: paper ?? theme.canvas, accent: accent ?? theme.accent, ...(accent ? {} : { accentAlt: theme.accentAlt }), font: font ?? (theme.font === "base" ? undefined : theme.font), corners: theme.corners, glass: theme.glass, bubble: theme.bubble, bubbleFill: theme.bubbleFill }],
    { effects: theme.effects, reduceMotion: !theme.motion },
  );
  // Both already carry the effects of the person.
  return { ...resolved, glow: theme.glow, backdrop: theme.backdrop };
}
/** Everything inside takes the look of the page, both while writing and while reading. */
export function PageScope({ style, children }: PropsWithChildren<{ style: PageStyle }>) {
  const theme = useTheme();
  return (
    <ScaleContext.Provider value={pageScale(style.size)}>
      <ThemeProvider theme={pageTheme(theme, style)}>{children}</ThemeProvider>
    </ScaleContext.Provider>
  );
}
export const pageColumn = ({ width }: PageStyle) =>
  ({ width: "100%", maxWidth: width === "narrow" ? 560 : width === "full" ? 1080 : 760, alignSelf: "center" }) as const;

/** Background that any block can have. Text has its own, drawn with its letters. */
export function BlockSurface({ props, children }: PropsWithChildren<{ props: Record<string, unknown> }>) {
  const theme = useTheme();
  const paper = isEntryInk(props.backgroundColor) ? props.backgroundColor : undefined, border = isEntryInk(props.borderColor) ? props.borderColor : undefined;
  if (!paper && !border) return children;
  const inner = paper ? pageTheme(theme, { paper }) : theme;
  return (
    <ThemeProvider theme={inner}>
      <View style={{ padding: 14, borderRadius: theme.radius.lg, borderCurve: "continuous", backgroundColor: paper && inner.canvas, borderWidth: border ? 1.5 : 0, borderColor: border }}>{children}</View>
    </ThemeProvider>
  );
}
