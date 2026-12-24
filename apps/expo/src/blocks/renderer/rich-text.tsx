import { Platform, Text, View, type TextStyle } from "react-native";
import {
  entryTextStyles,
  isEntryInk,
  isEntryTextStyle,
  textSegments,
  type TextMark,
} from "@nhur/blocks";
import { legible } from "@nhur/ui";
import { readingRatio, useFontFaces, useFonts, useTheme, type FontFaces, type GlowTheme } from "@/ui";
import { InlineText } from "./inline-text";
import { usePageScale } from "./page-scope";
import { refHref } from "./references";

/** Theme and faces of the place where the text is read. `ink` is for text that has no colour of its own. */
export interface TextLook { theme: GlowTheme; ink: string; fonts: FontFaces; /** Size chosen for the page. */ scale?: number }

export const monospace = Platform.select({ ios: "Menlo", default: "monospace" });
function fontStyle(font: unknown, bold: boolean, heading: boolean, fonts?: FontFaces): TextStyle {
  if (font === "serif" || font === "mono" || font === "system") {
    const family = {
      system: Platform.select({ web: "system-ui" }),
      serif: Platform.select({ ios: "Georgia", default: "serif" }),
      mono: Platform.select({ ios: "Menlo", default: "monospace" }),
    }[font];
    return { fontFamily: family, fontWeight: bold ? "700" : "400" };
  }
  if (font === undefined && fonts) {
    const family = heading ? fonts.display : bold ? fonts.semibold : fonts.regular;
    return family ? { fontFamily: family } : { fontWeight: bold ? "700" : "400" };
  }
  return { fontFamily: bold ? "Outfit_600SemiBold" : "Outfit_400Regular" };
}

export function richSurface(props: Record<string, unknown>) {
  const backgroundColor = isEntryInk(props.backgroundColor) ? props.backgroundColor : undefined;
  const borderColor = isEntryInk(props.borderColor) ? props.borderColor : undefined;
  return backgroundColor || borderColor ? {
    backgroundColor,
    borderColor,
    borderWidth: borderColor ? 1 : 0,
    borderRadius: 14,
    padding: 14,
  } : undefined;
}

/** The background of the text if it has one, or the page: a light paper needs dark letters. */
export const textInk = (theme: GlowTheme, ink: string, background: unknown) => legible(ink, [isEntryInk(background) ? background : theme.canvas], readingRatio(theme));
const isHeading = (props: Record<string, unknown>) => props.textStyle === "section" || props.textStyle === "subsection";

export function richStyle(props: Record<string, unknown>, look: TextLook): TextStyle {
  const preset = isEntryTextStyle(props.textStyle)
    ? entryTextStyles[props.textStyle]
    : entryTextStyles.paragraph;
  const size = Math.round(
    (typeof props.fontSize === "number"
      ? Math.max(12, Math.min(props.fontSize, 48))
      : preset.size) * (look.scale ?? 1),
  );
  const heading = isHeading(props);
  return {
    color: textInk(look.theme, isEntryInk(props.color) ? props.color : look.ink, props.backgroundColor),
    fontSize: size,
    lineHeight: Math.round(size * (heading ? 1.28 : size > 24 ? 1.4 : 1.6)),
    ...(heading ? { letterSpacing: -0.4 } : {}),
    ...fontStyle(props.font, Boolean(props.bold ?? preset.bold), heading, look.fonts),
    fontStyle: props.italic ? "italic" : "normal",
    textDecorationLine:
      props.underline && props.strike
        ? "underline line-through"
        : props.underline
          ? "underline"
          : props.strike
            ? "line-through"
            : "none",
    textAlign: ["left", "center", "right", "justify"].includes(
      String(props.align),
    )
      ? (props.align as TextStyle["textAlign"])
      : "left",
  };
}
/** Asks for the letter a text was written in, when it is one that has to be loaded. */
export const useWrittenFont = (font: unknown) => useFontFaces(font === "outfit" ? "outfit" : "base");
export function RichText({ props }: { props: Record<string, unknown> }) {
  useWrittenFont(props.font);
  const theme = useTheme(), fonts = useFonts(), scale = usePageScale();
  const content = String(props.content ?? ""),
    marks = Array.isArray(props.marks) ? (props.marks as TextMark[]) : [];
  const heading = isHeading(props)
    ? { accessibilityRole: "header" as const, "aria-level": props.textStyle === "section" ? 2 : 3 }
    : {};
  const surface = richSurface(props);
  const ink = props.textStyle === "caption" ? theme.inkMuted : theme.ink;
  const text = (
    <Text selectable style={richStyle(props, { theme, ink, fonts, scale })} {...heading}>
      {textSegments(content, marks).map((segment, i) => (
        <InlineText
          key={i}
          href={segment.ref ? refHref(segment.ref) : segment.link}
          color={isEntryInk(props.backgroundColor) ? textInk(theme, theme.accentInk, props.backgroundColor) : undefined}
          style={{
            ...(segment.color ? { color: textInk(theme, segment.color, props.backgroundColor) } : {}),
            ...(segment.bold ? fontStyle(props.font, true, isHeading(props), fonts) : {}),
            ...(segment.italic ? { fontStyle: "italic" } : {}),
            ...(segment.code ? { fontFamily: monospace, backgroundColor: theme.fill } : {}),
            ...(segment.underline || segment.strike
              ? {
                  textDecorationLine:
                    segment.underline && segment.strike
                      ? "underline line-through"
                      : segment.underline
                        ? "underline"
                        : "line-through",
                }
              : {}),
          }}
        >
          {segment.text}
        </InlineText>
      ))}
    </Text>
  );
  return surface ? <View style={surface}>{text}</View> : text;
}
