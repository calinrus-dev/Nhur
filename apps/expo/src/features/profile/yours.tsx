import { useState } from "react";
import { View } from "react-native";
import type { Href } from "expo-router";
import { MyMeasures } from "@/features/governance";
import { StreakFlame } from "@/features/rewards/flame";
import { useVisits } from "@/features/rewards/use-visits";
import { EffectsControl } from "@/features/settings/effects";
import { openStatus } from "@/features/shell/status-sheet";
import { useSocialSelector } from "@/features/social/social-context";
import { useText } from "@/i18n";
import { Icon, Press, routes, Sheet, T, useTheme, type IconName } from "@/ui";

/** What is of this person and nobody else sees, next to the profile. */
export function Yours() {
  const theme = useTheme(), { nav: t, shell, settings } = useText(), { streak, done, visits } = useVisits();
  const status = useSocialSelector((s) => s.profile.card?.status), presence = useSocialSelector((s) => s.privacy?.status ?? "online");
  const [effects, setEffects] = useState(false);
  const tile = (icon: IconName, title: string, to: Href | (() => void), lead?: React.ReactNode) => (
    <Press key={title} label={title} {...(typeof to === "function" ? { onPress: to } : { href: to })} style={{ flexGrow: 1, flexBasis: 148, minHeight: 56, flexDirection: "row", alignItems: "center", gap: 11, paddingHorizontal: 13, paddingVertical: 9, borderRadius: theme.radius.md, borderCurve: "continuous", borderWidth: 1, borderColor: theme.line, backgroundColor: theme.surface }}>
      {lead ?? <Icon name={icon} size={20} color={theme.accentInk} />}
      <T variant="label" weight="semibold" style={{ flex: 1 }}>{title}</T>
    </Press>
  );
  return (
    <View style={{ gap: 10 }}>
      <Press label={`${t.status}: ${status ? `${status.emoji} ${status.text}` : shell.presence[presence]}`} pressScale={0.99} onPress={openStatus} style={{ flexDirection: "row", alignItems: "center", gap: 10, minHeight: 48, paddingHorizontal: 14, paddingVertical: 8, borderRadius: theme.radius.md, borderCurve: "continuous", backgroundColor: theme.surface, borderWidth: 1, borderColor: theme.line }}>
        <T variant="callout" style={{ flex: 1 }}>{status ? `${status.emoji} ${status.text}` : shell.status.placeholder}</T>
        <T variant="caption" tone="muted">{shell.presence[presence]}</T>
        <Icon name="edit" size={15} />
      </Press>
      <MyMeasures />
      <View accessibilityLabel={t.yours} style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        {tile("books", t.library, routes.library())}
        {tile("bookmark", t.saved, routes.saved())}
        {tile("mask", t.masks, routes.masks())}
        {visits.length > 0 && tile("flame", streak ? t.days(streak) : t.rewards, routes.rewards(), <StreakFlame days={streak} size={24} lit={done} />)}
        {tile("store", t.store, routes.store())}
        {tile("gem", t.glow, routes.glow())}
        {tile("sparkles", settings.effects.title, () => setEffects(true))}
        {tile("settings", settings.title, routes.settings())}
      </View>
      <Sheet open={effects} onClose={() => setEffects(false)} title={settings.effects.title} subtitle={settings.effects.line}><EffectsControl /></Sheet>
    </View>
  );
}
