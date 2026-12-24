import { useState } from "react";
import { Linking, Text, View, type TextStyle } from "react-native";
import { useRouter } from "expo-router";
import { parseRichText, type SocialMessage } from "@nhur/domain";
import { withAlpha } from "@nhur/ui";
import { useMemberNames } from "./people";
import { openMemberSheet } from "@/features/profile/member-sheet";
import { haptics, Icon, Press, T, useFonts, useTheme, type TextVariant } from "@/ui";
import { useChat } from "./chat-context";
import { ownAddress } from "./link-card";

export interface RichTextProps {
  message: SocialMessage;
  ink: string;
  linkInk: string;
  variant?: TextVariant;
  style?: TextStyle;
  /** Name in front of an action. */
  prefix?: { text: string; color: string };
  lines?: number;
  /** Text that will be drawn over the end of the last line. It leaves the exact room for it. */
  reserve?: string;
}
/** Text of a message with its marks, links, mentions and hidden fragments. */
export function RichText({ message, ink, linkInk, variant = "body", style, prefix, lines, reserve }: RichTextProps) {
  const theme = useTheme(), fonts = useFonts(), { spaceId, ui } = useChat(), router = useRouter();
  const [opened, setOpened] = useState<number[]>([]);
  const people = useMemberNames(message.mentions, spaceId);
  const strong: TextStyle = fonts.semibold ? { fontFamily: fonts.semibold } : { fontWeight: "700" };
  const spans = parseRichText(message.body, people.map((person) => person.name));
  return (
    <T variant={variant} color={ink} numberOfLines={lines} style={style}>
      {prefix && <Text style={[strong, { color: prefix.color }]}>{prefix.text} </Text>}
      {spans.map((span, index) => {
        const hidden = span.spoiler !== undefined && !opened.includes(span.spoiler);
        const look: TextStyle[] = [];
        if (span.bold) look.push(strong);
        if (span.italic) look.push({ fontStyle: "italic" });
        if (hidden)
          return (
            <Text
              key={index}
              accessibilityRole="button"
              accessibilityLabel="Texto oculto. Tócalo para leerlo"
              suppressHighlighting
              onPress={() => {
                haptics.select();
                setOpened([...opened, span.spoiler!]);
              }}
              style={[look, { color: "transparent", backgroundColor: withAlpha(ink, 0.42) }]}
            >
              {span.text}
            </Text>
          );
        if (span.spoiler !== undefined) look.push({ backgroundColor: withAlpha(ink, 0.12) });
        const person = span.mention && people.find((item) => item.name.toLocaleLowerCase("es") === span.text.slice(1).toLocaleLowerCase("es"));
        const inside = span.link ? ownAddress(span.link) : null;
        const press = span.link
          ? () => {
              if (inside) router.push(inside);
              else void Linking.openURL(span.link!).catch(() => {});
            }
          : person
            ? () => openMemberSheet(person.userId, spaceId)
            : span.tag
              ? () => ui.setState({ search: span.text })
              : undefined;
        if (person) look.push({ color: linkInk, backgroundColor: withAlpha(theme.accent, 0.22) }, strong);
        else if (span.link) look.push({ color: linkInk, textDecorationLine: "underline" });
        else if (span.tag) look.push({ color: linkInk }, strong);
        return (
          <Text key={index} accessibilityRole={span.link ? "link" : press ? "button" : undefined} onPress={press} style={look}>
            {inside ? "Ver en Nhur" : span.text}
          </Text>
        );
      })}
      {/* "transparent" is zero, and Android reads that as no colour of its own: it would paint the text with the one around it. */}
      {!!reserve && <Text aria-hidden style={{ fontSize: 11, letterSpacing: 0.2, color: "#FFFFFF00", userSelect: "none" }}>{`  ${reserve.replace(/ /g, "\u00A0")}`}</Text>}
    </T>
  );
}

const foldedLines = 13;
/** Long enough to push the rest of the conversation off the screen. */
export const isLong = ({ body }: SocialMessage) => body.length > 760 || body.split("\n").length > 16;
/** A long turn starts folded and opens in its place. */
export function LongText({ style, ...text }: RichTextProps) {
  const { unfolded } = useChat(), { message, linkInk } = text;
  const long = isLong(message);
  const [open, setOpen] = useState(() => unfolded.has(message.id));
  if (!long) return <RichText {...text} style={style} />;
  return (
    <View style={{ gap: 6 }}>
      <RichText {...text} style={{ fontSize: 16.5, lineHeight: 28, ...style }} lines={open ? undefined : foldedLines} />
      <Press
        label={open ? "Leer menos" : "Leer más"}
        expanded={open}
        haptic="select"
        hitSlop={{ top: 6, bottom: 6 }}
        onPress={() => {
          if (open) unfolded.delete(message.id);
          else unfolded.add(message.id);
          setOpen(!open);
        }}
        style={{ alignSelf: "flex-start", flexDirection: "row", alignItems: "center", gap: 4, minHeight: 32 }}
      >
        <T variant="label" weight="semibold" color={linkInk}>{open ? "Leer menos" : "Leer más"}</T>
        <Icon name={open ? "chevronUp" : "chevronDown"} size={16} color={linkInk} strokeWidth={2.3} />
      </Press>
    </View>
  );
}
