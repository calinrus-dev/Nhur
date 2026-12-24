import { Platform, StyleSheet, Text, type TextProps, type TextStyle } from "react-native";
import { mixHex, withAlpha, type GlowTheme } from "@nhur/ui";
import { gradient, mark } from "./gradient";
import { useFonts, useTextScale, useTheme } from "./theme";

const web = Platform.OS === "web";
/** Reading sizes have open lines and no tightening. Only large titles are drawn in. */
const scale = {
  display: [34, 40, -0.9, "display"],
  title: [26, 32, -0.5, "display"],
  heading: [20, 26, -0.25, "semibold"],
  subheading: [17, 23, -0.1, "semibold"],
  body: [16, 25, 0, "regular"],
  callout: [15, 22, 0, "regular"],
  label: [14.5, 20, 0, "medium"],
  caption: [13, 18, 0.05, "regular"],
  micro: [11, 15, 0.2, "medium"],
} as const;
export type TextVariant = keyof typeof scale;
export type TextTone = "ink" | "muted" | "faint" | "accent" | "accentAlt" | "onAccent" | "success" | "warning" | "danger";
export const toneColor = (theme: GlowTheme, tone: TextTone) =>
  ({
    ink: theme.ink,
    muted: theme.inkMuted,
    faint: theme.inkFaint,
    accent: theme.accentInk,
    accentAlt: theme.accentAltInk,
    onAccent: theme.onAccent,
    success: theme.success,
    warning: theme.warning,
    danger: theme.danger,
  })[tone];
const systemWeight = { regular: "400", medium: "500", semibold: "600", display: "700" } as const;

export interface TProps extends TextProps {
  variant?: TextVariant;
  tone?: TextTone;
  /** Overrides the weight of the variant. */
  weight?: "regular" | "medium" | "semibold" | "display";
  align?: TextStyle["textAlign"];
  color?: string;
  /** Colours that run along the text. Only plain text can take them. */
  stops?: readonly string[];
  /** The colours move, in browsers. */
  live?: boolean;
  /** Colour of a halo around text painted with `stops`. */
  glow?: string;
}

/** Text without other elements inside, or null. */
const plainText = (children: TProps["children"]) => {
  const pieces = Array.isArray(children) ? children : [children];
  return pieces.every((piece) => typeof piece === "string" || typeof piece === "number") ? pieces.join("") : null;
};
/** An emoji would lose its own colours, or vanish. */
const emoji = /\p{Extended_Pictographic}/u;
function colorAt(stops: readonly string[], ratio: number) {
  const at = ratio * (stops.length - 1), from = Math.min(Math.floor(at), stops.length - 2);
  return mixHex(stops[from], stops[from + 1], at - from);
}
/** Phones cannot clip a gradient to the letters, so each letter takes its colour. Long text changes by words. */
function Letters({ text, stops }: { text: string; stops: readonly string[] }) {
  const pieces = text.length <= 32 ? [...text] : text.split(/(?<=\s)/);
  return pieces.map((piece, index) => <Text key={index} style={{ color: colorAt(stops, index / Math.max(1, pieces.length - 1)) }}>{piece}</Text>);
}
/** All text of the app. Follows the font and colours of the current theme. */
export function T({ variant = "body", tone = "ink", weight, align, color, stops: given, live, glow, style, children, ...props }: TProps) {
  const theme = useTheme(), fonts = useFonts(), chosen = useTextScale();
  const [fontSize, lineHeight, letterSpacing, base] = scale[variant];
  const face = weight ?? base;
  const family = fonts[face];
  // In immersive mode the largest titles carry the colours of the place, unless someone chose another for them.
  const own = StyleSheet.flatten(style);
  // Text that fits a drawing, such as the initials of a picture, keeps its size.
  const textScale = props.allowFontScaling === false ? 1 : chosen;
  const titled = variant === "display" && theme.light === "immersive" && tone === "ink" && !color && !own?.color && !own?.textShadowColor;
  const wanted = given ?? (titled ? [theme.ink, theme.accentInk, theme.accentAltInk, theme.ink] : null);
  const written = wanted && plainText(children);
  const painted = written && !emoji.test(written) ? wanted : null;
  const ink = painted && web ? "transparent" : color ?? wanted?.[0] ?? toneColor(theme, tone);
  const moving = (given ? live : titled) && theme.motion && theme.light !== "reduced";
  return (
    <Text
      accessibilityRole={variant === "display" || variant === "title" || variant === "heading" ? "header" : undefined}
      {...props}
      {...(painted ? mark("nhurInk", moving ? "flow" : "still") : null)}
      style={[
        {
          fontSize: fontSize * textScale,
          lineHeight: lineHeight * textScale,
          letterSpacing,
          color: ink,
          textAlign: align,
          ...(web && (variant === "display" || variant === "title") ? ({ textWrap: "balance" } as object) : {}),
          ...(family ? { fontFamily: family } : { fontWeight: systemWeight[face] }),
        },
        painted && web && [!align && { width: "fit-content" as "auto", maxWidth: "100%" as const }, gradient(`linear-gradient(90deg, ${painted.join(", ")})`), !!glow && theme.glow > 0 && ({ filter: `drop-shadow(0 0 7px ${withAlpha(glow, 0.55)})` } as object)],
        painted && !web && !!glow && theme.glow > 0 && { textShadowColor: withAlpha(glow, 0.7), textShadowRadius: 9, textShadowOffset: { width: 0, height: 0 } },
        style,
        textScale !== 1 && { ...(own?.fontSize && { fontSize: own.fontSize * textScale }), ...(own?.lineHeight && { lineHeight: own.lineHeight * textScale }) },
      ]}
    >
      {painted && !web ? <Letters text={written!} stops={painted} /> : children}
    </Text>
  );
}
