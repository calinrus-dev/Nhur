import { createContext, useContext, type PropsWithChildren } from "react";
import { useWindowDimensions } from "react-native";
import type { SocialChannel, SocialSpace, SocialState, ThemeSpec } from "@nhur/domain";
import { accentPalette, globalThemeSpec, resolveGlowTheme, type GlowTheme } from "@nhur/ui";
import { useSocialSelector } from "@/features/social/social-context";
import { useEffects } from "@/hooks/use-effects";
import { useReading } from "@/hooks/use-reading";
import { useReducedMotion } from "@/hooks/use-reduced-motion";
import { strongTheme } from "./contrast";
import { useFontFaces, type FontFaces } from "./fonts";

const ThemeContext = createContext<GlowTheme>(resolveGlowTheme([], { effects: { glass: true, glow: true, motion: false }, reduceMotion: true }));
const FontContext = createContext<FontFaces>({});
const TextScaleContext = createContext(1);

/** Resolved look of the place this component is in. */
export const useTheme = () => useContext(ThemeContext);
export const useFonts = () => useContext(FontContext);
/** How much larger this person wants the text. `T` already applies it; text fields have to do it themselves. */
export const useTextScale = () => useContext(TextScaleContext);
/** The same with the size of the phone on top: how much room the letters really take. For bars and cells of a fixed size. */
export const useLetterScale = () => useContext(TextScaleContext) * useWindowDimensions().fontScale;

const named = (accent: keyof typeof accentPalette, custom?: string): ThemeSpec => ({
  accent: custom ?? accentPalette[accent].border,
  accentAlt: accentPalette[accent].ink,
});
/** A Space without a designed theme still colours its rooms with its accent. */
const spaceTheme = (space?: SocialSpace) =>
  space && (space.presentation?.theme ?? named(space.accent, space.presentation?.customColor));
const channelTheme = (channel?: SocialChannel) =>
  channel && (channel.theme ?? (channel.accent || channel.customColor ? named(channel.accent ?? "violet", channel.customColor) : undefined));

export const personalTheme = (state: SocialState): ThemeSpec | undefined =>
  state.profile.card?.theme ?? (state.appearance?.customColor ? { accent: state.appearance.customColor } : undefined);

/** Global → Space → Channel → `override`. Nest it wherever the context changes. */
export function ThemeScope({
  spaceId,
  channelId,
  override,
  children,
}: PropsWithChildren<{ spaceId?: string | null; channelId?: string | null; override?: ThemeSpec }>) {
  const reduceMotion = useReducedMotion();
  const { effects } = useEffects();
  const personal = useSocialSelector((s) => (spaceId ? undefined : personalTheme(s)));
  const space = useSocialSelector((s) => (spaceId ? s.spaces.find((item) => item.id === spaceId) : undefined));
  const channel = useSocialSelector((s) => (channelId ? s.channels.find((item) => item.id === channelId) : undefined));
  const theme = resolveGlowTheme([personal, spaceTheme(space), channelTheme(channel), override], { effects, reduceMotion });
  return <ThemeProvider theme={theme}>{children}</ThemeProvider>;
}
/**
 * Provides an already resolved theme, for previews and content rendered through a portal.
 * How the person wants to read is applied here, so no theme of a place or of a page can skip it.
 */
export function ThemeProvider({ theme, children }: PropsWithChildren<{ theme: GlowTheme }>) {
  const fonts = useFontFaces(theme.font), { textScale, contrast } = useReading();
  return (
    <ThemeContext.Provider value={contrast ? strongTheme(theme) : theme}>
      <FontContext.Provider value={fonts}>
        <TextScaleContext.Provider value={textScale}>{children}</TextScaleContext.Provider>
      </FontContext.Provider>
    </ThemeContext.Provider>
  );
}
export { globalThemeSpec, resolveGlowTheme, type GlowTheme };
