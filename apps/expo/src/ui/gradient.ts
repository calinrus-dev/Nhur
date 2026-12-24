import { Platform, type ViewStyle } from "react-native";
import type { GlowTheme } from "@nhur/ui";

const web = Platform.OS === "web";
/** CSS gradient string as a view background on every platform. */
export const gradient = (value: string): ViewStyle =>
  web ? ({ backgroundImage: value } as ViewStyle) : { experimental_backgroundImage: value };

/** Signature gradient of the current theme. Flat in Calma, and in browsers it flows between both ends in Inmersivo. */
export const accentGradient = (theme: GlowTheme, angle = 135): ViewStyle => {
  if (theme.light === "reduced") return { backgroundColor: theme.accent };
  // Always across, because only then the end of a turn meets its start.
  // `global.css` animates whatever carries this mark. A named animation here would reach Reanimated, which only takes its own.
  if (web && theme.light === "immersive" && theme.motion)
    return { ...gradient(`linear-gradient(90deg, ${theme.accent}, ${theme.accentAlt} 50%, ${theme.accent})`), "--nhur-flow": "on" } as ViewStyle;
  return gradient(`linear-gradient(${angle}deg, ${theme.accent}, ${theme.accentAlt})`);
};

/** Name for `global.css` to find a view. Nothing on phones. */
export const mark = (name: string, value = "on"): object => (web ? { dataSet: { [name]: value } } : {});
