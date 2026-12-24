import { StyleSheet, View } from "react-native";
import Svg, { Path } from "react-native-svg";
import { isEntryInk } from "@nhur/blocks";
import { legible, withAlpha } from "@nhur/ui";
import { gradient, Icon, T, useTheme, type GlowTheme, type IconName } from "@/ui";
import { icons } from "@/ui/icons";

/** Icons to choose in notices and folders. Any other name of the set also works. */
export const markIcons: IconName[] = [
  "sparkles", "info", "circleCheck", "alert", "flame", "help", "star", "heart", "bookmark", "pin", "bolt", "gift", "megaphone", "calendar", "clock", "key", "lock", "eye",
  "sword", "shield", "castle", "crown", "scroll", "map", "potion", "wandMagic", "dice", "mask", "ghost", "gem", "moon", "sun", "snow", "leaf", "paw", "rocket",
  "book", "feather", "palette", "music", "camera", "gamepad", "trophy", "party",
];
export const isIcon = (name: unknown): name is IconName => typeof name === "string" && Object.hasOwn(icons, name);

export const noticeTones: { value: string | undefined; label: string; icon: IconName }[] = [
  { value: undefined, label: "Destacado", icon: "sparkles" },
  { value: "success", label: "Consejo", icon: "circleCheck" },
  { value: "warning", label: "Atención", icon: "alert" },
  { value: "danger", label: "Peligro", icon: "flame" },
];
/** Colour and icon of a notice: its own, or the ones of its tone. */
export function noticeLook(theme: GlowTheme, props: Record<string, unknown>): { icon: IconName; color: string; ink: string; label: string } {
  const tone = noticeTones.find((item) => item.value === props.tone) ?? noticeTones[0];
  const color = isEntryInk(props.tint) ? props.tint : tone.value ? theme[tone.value as "success" | "warning" | "danger"] : theme.accent;
  return { icon: isIcon(props.icon) ? props.icon : tone.icon, color, ink: legible(color, [theme.canvas, theme.raised], 4.5), label: tone.label };
}
export const noticeBox = (theme: GlowTheme, color: string) =>
  ({ borderRadius: theme.radius.lg, borderCurve: "continuous", borderWidth: 1, borderColor: withAlpha(color, 0.3), backgroundColor: withAlpha(color, 0.12) }) as const;

export const separatorLooks = [
  { value: "gem", label: "Joya" }, { value: "line", label: "Línea" }, { value: "dots", label: "Puntos" }, { value: "stars", label: "Estrellas" },
  { value: "wave", label: "Onda" }, { value: "sword", label: "Espadas" }, { value: "leaf", label: "Hojas" }, { value: "space", label: "Aire" },
] as const;
const glyphs: Record<string, IconName[]> = { stars: ["star", "sparkles", "star"], sword: ["swords"], leaf: ["leaf"] };
export function SeparatorMark({ look }: { look: unknown }) {
  const theme = useTheme();
  if (look === "space") return <View style={{ height: 44 }} />;
  if (look === "line") return <View style={{ height: 30, justifyContent: "center" }}><View style={{ height: 1, backgroundColor: theme.lineStrong }} /></View>;
  if (look === "dots")
    return (
      <View style={s.row}>{[0, 1, 2].map((dot) => <View key={dot} style={{ width: 5, height: 5, borderRadius: 3, backgroundColor: theme.accentInk }} />)}</View>
    );
  if (look === "wave")
    return (
      <View style={{ height: 30, alignItems: "center", justifyContent: "center" }}>
        <Svg width={132} height={12} viewBox="0 0 132 12">
          <Path d="M2 6 q8 -8 16 0 t16 0 t16 0 t16 0 t16 0 t16 0 t16 0 t16 0" stroke={theme.accentInk} strokeWidth={1.8} fill="none" strokeLinecap="round" />
        </Svg>
      </View>
    );
  const drawn = typeof look === "string" && Object.hasOwn(glyphs, look) ? glyphs[look] : null;
  return (
    <View style={s.row}>
      <View style={[s.rule, gradient(`linear-gradient(90deg, ${withAlpha(theme.accent, 0)}, ${theme.lineStrong})`)]} />
      {drawn ? drawn.map((icon, index) => <Icon key={index} name={icon} size={drawn.length > 1 && index !== 1 ? 11 : 16} color={theme.accentInk} />)
        : <View style={{ width: 7, height: 7, transform: [{ rotate: "45deg" }], backgroundColor: theme.accent }} />}
      <View style={[s.rule, gradient(`linear-gradient(90deg, ${theme.lineStrong}, ${withAlpha(theme.accent, 0)})`)]} />
    </View>
  );
}
export function ListMark({ index }: { index: number | null }) {
  const theme = useTheme();
  return index === null ? (
    <View style={{ width: 24, height: 25, alignItems: "center", justifyContent: "center" }}><View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: theme.accentInk }} /></View>
  ) : (
    <View style={{ minWidth: 24, height: 25, alignItems: "flex-end", justifyContent: "center" }}><T variant="label" weight="semibold" tone="accent">{index + 1}.</T></View>
  );
}
export function Tick({ on }: { on: boolean }) {
  const theme = useTheme();
  return (
    <View style={{ width: 22, height: 22, borderRadius: theme.radius.xs, borderWidth: 1.5, alignItems: "center", justifyContent: "center", borderColor: on ? theme.accent : theme.lineStrong, backgroundColor: on ? theme.accent : "transparent" }}>
      {on && <Icon name="check" size={14} color={theme.onAccent} strokeWidth={3} />}
    </View>
  );
}
const s = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 9, height: 30 },
  rule: { height: 1, width: "30%", maxWidth: 160 },
});
