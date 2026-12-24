import type { PropsWithChildren } from "react";
import { StyleSheet, View } from "react-native";
import type { PictureRef, ThemePreset, ThemeSpec } from "@nhur/domain";
import { resolveGlowTheme, withAlpha } from "@nhur/ui";
import { Bubble, bubbleLook } from "@/features/chat/bubble";
import { useSocialSelector } from "@/features/social/social-context";
import { useReducedMotion } from "@/hooks/use-reduced-motion";
import { Avatar, Backdrop, Button, Counter, Glass, GlowEdge, glowShadow, gradient, Icon, Picture, Press, T, ThemeProvider, useTheme, type IconName } from "@/ui";

/** Shows its content with a look that has not been saved. `still` stops ambient motion where many are shown at once. */
export function ThemeStage({ theme, still = false, children }: PropsWithChildren<{ theme: ThemeSpec; still?: boolean }>) {
  const light = useSocialSelector((s) => s.mode), reduceMotion = useReducedMotion();
  return <ThemeProvider theme={resolveGlowTheme([theme], { light, reduceMotion: reduceMotion || still })}>{children}</ThemeProvider>;
}

/** The bubble of the chat with the shape and the fill of this theme. */
export function SampleBubble({ own = false, children }: { own?: boolean; children: string }) {
  const theme = useTheme();
  return (
    <View style={{ alignSelf: own ? "flex-end" : "flex-start", maxWidth: "84%" }}>
      <Bubble mine={own} first last><T variant="caption" color={bubbleLook(theme, own).ink}>{children}</T></Bubble>
    </View>
  );
}
/** Without words, for miniatures. */
const TinyBubble = ({ own = false, width }: { own?: boolean; width: number }) => (
  <View style={{ alignSelf: own ? "flex-end" : "flex-start" }}><Bubble mine={own} first last style={{ width, height: 19, paddingTop: 0, paddingBottom: 0 }} /></View>
);

export interface PreviewContent { name: string; tagline: string; cover: PictureRef | null; avatar: PictureRef | null; theme: ThemeSpec }
/** Live sample of a Space: cover, Channels, conversation and a button over the accent. */
export function SpacePreview({ name, tagline, cover, avatar, theme, compact = false }: PreviewContent & { compact?: boolean }) {
  return (
    <ThemeStage theme={theme}>
      <PreviewBody name={name} tagline={tagline} cover={cover} avatar={avatar} compact={compact} />
    </ThemeStage>
  );
}
function PreviewBody({ name, tagline, cover, avatar, compact }: Omit<PreviewContent, "theme"> & { compact: boolean }) {
  const theme = useTheme();
  const title = name.trim() || "Tu Entorno";
  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={`Vista previa de ${title}`}
      style={{ borderRadius: 26, borderCurve: "continuous", overflow: "hidden", borderWidth: 1, borderColor: theme.lineStrong }}
    >
      <Backdrop />
      <View style={{ height: compact ? 76 : 112, justifyContent: "flex-end" }}>
        <Picture source={cover} style={StyleSheet.absoluteFill} />
        <View style={[StyleSheet.absoluteFill, gradient(`linear-gradient(180deg, ${withAlpha(theme.canvas, 0.08)} 0%, ${withAlpha(theme.canvas, 0.94)} 100%)`)]} />
        <View style={{ flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 14, paddingBottom: 8 }}>
          <Avatar name={title} picture={avatar ?? cover} size={42} ring="glow" />
          <View style={{ flex: 1, minWidth: 0 }}>
            <T variant="heading" weight="display" numberOfLines={1}>{title}</T>
            {!!tagline && <T variant="caption" tone="muted" numberOfLines={1}>{tagline}</T>}
          </View>
        </View>
      </View>
      <View style={{ padding: 10, gap: 10 }}>
        <View style={{ flexDirection: "row", alignItems: "stretch", gap: 10 }}>
          <View style={{ flex: 1, minWidth: 0, justifyContent: "center", padding: 4, borderRadius: theme.radius.md, borderCurve: "continuous", backgroundColor: theme.surface, borderWidth: 1, borderColor: theme.line }}>
            <SampleChannel icon="hash" name="La plaza" unread={3} />
            <SampleChannel icon="megaphone" name="Novedades" color={theme.warning} />
            {!compact && <SampleChannel icon="drama" name="Escenas" color={theme.accentAltInk} />}
            <SampleChannel icon="headphones" name="Hablando" live />
          </View>
          <View style={{ flex: 1, minWidth: 0, justifyContent: "space-between", gap: 7 }}>
            <SampleBubble>¿Entramos ya?</SampleBubble>
            <SampleBubble own>Te esperaba</SampleBubble>
            <View pointerEvents="none"><Button size="sm" full icon="plus">Unirme</Button></View>
          </View>
        </View>
        {!compact && (
          <Glass glow={0.3} style={{ flexDirection: "row", alignItems: "center", gap: 11, padding: 11 }}>
            <Picture source={cover} style={{ width: 46, height: 46, borderRadius: theme.radius.sm }} />
            <View style={{ flex: 1, minWidth: 0 }}>
              <T variant="label" weight="semibold" numberOfLines={1}>Una Entrada de ejemplo</T>
              <T variant="caption" tone="muted" numberOfLines={1}>Así se leerá lo que publiquéis</T>
            </View>
            <Icon name="heart" size={17} color={theme.accentInk} filled />
          </Glass>
        )}
      </View>
    </View>
  );
}
function SampleChannel({ icon, name, unread = 0, live = false, color }: { icon: IconName; name: string; unread?: number; live?: boolean; color?: string }) {
  const theme = useTheme();
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 7, height: 30, paddingHorizontal: 7 }}>
      <Icon name={icon} size={14} color={live ? theme.success : (color ?? theme.inkMuted)} />
      <T variant="caption" weight={unread || live ? "semibold" : "medium"} numberOfLines={1} style={{ flex: 1 }}>{name}</T>
      {unread > 0 && <Counter value={unread} />}
      {live && <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: theme.success }} />}
    </View>
  );
}

/** Miniature of a preset, drawn with its own background, type and shapes. */
export function PresetCard({ preset, selected, onPress }: { preset: ThemePreset; selected: boolean; onPress: () => void }) {
  return (
    <ThemeStage theme={preset.theme} still={!selected}>
      <PresetBody preset={preset} selected={selected} onPress={onPress} />
    </ThemeStage>
  );
}
function PresetBody({ preset, selected, onPress }: { preset: ThemePreset; selected: boolean; onPress: () => void }) {
  const theme = useTheme();
  return (
    <View style={{ borderRadius: theme.radius.lg, boxShadow: (selected && glowShadow(theme, 0.7)) || undefined }}>
      <Press label={`Tema ${preset.name}. ${preset.mood}`} selected={selected} haptic="select" onPress={onPress} style={{ height: 156, padding: 12, justifyContent: "space-between", borderRadius: theme.radius.lg, borderCurve: "continuous", overflow: "hidden", borderWidth: 1, borderColor: theme.lineStrong }}>
        <Backdrop />
        <View style={{ gap: 5 }}>
          <TinyBubble width={54} />
          <TinyBubble own width={70} />
        </View>
        <View>
          <T variant="subheading" weight="display" numberOfLines={2}>{preset.name}</T>
          <T variant="micro" tone="muted" numberOfLines={1}>{preset.mood}</T>
        </View>
        {selected && <GlowEdge radius={theme.radius.lg} width={2.5} />}
      </Press>
    </View>
  );
}
