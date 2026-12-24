import { useState } from "react";
import { View } from "react-native";
import { useRouter } from "expo-router";
import type { Appearance, ThemeSpec } from "@nhur/domain";
import { globalThemeSpec, mixHex } from "@nhur/ui";
import { useMember, useOwnerId } from "@/data/social/selectors";
import { useSocialActions, useSocialSelector, useSocialStore } from "@/features/social/social-context";
import { useText } from "@/i18n";
import { Avatar, Backdrop, BackdropPlayback, Button, Card, ColorPicker, Counter, Icon, MemberName, Press, Progress, routes, Row, Segmented, Switch, T, ThemeScope, toast, useTheme } from "@/ui";

const plainAppearance: Appearance = { frame: "none", bubble: "soft", style: "editorial", density: "comfortable", cover: "world" };
const secondOf = (accent: string) => mixHex(accent, "#FFFFFF", 0.35);

export function Light() {
  const { update } = useSocialActions(), mode = useSocialSelector((s) => s.mode), { look: t } = useText().settings;
  return (
    <Card>
      <T variant="subheading">{t.light}</T>
      <Segmented
        label={t.light}
        value={mode}
        onChange={(next) => void update((s) => ({ ...s, mode: next }))}
        options={[
          { value: "reduced", label: t.lights.reduced, icon: "moon" },
          { value: "balanced", label: t.lights.balanced, icon: "sparkles" },
          { value: "immersive", label: t.lights.immersive, icon: "wand" },
        ]}
      />
      <T variant="caption" tone="muted">{t.lightLines[mode]}</T>
    </Card>
  );
}
export function Density() {
  const { update } = useSocialActions(), density = useSocialSelector((s) => s.appearance?.density ?? "comfortable"), { look: t } = useText().settings;
  return (
    <Card>
      <T variant="subheading">{t.feed}</T>
      <Segmented
        label={t.density}
        value={density}
        onChange={(next) => void update((s) => ({ ...s, appearance: { ...plainAppearance, ...s.appearance, density: next } }))}
        options={[{ value: "comfortable", label: t.comfortable, icon: "layout" }, { value: "compact", label: t.compact, icon: "list" }]}
      />
      <T variant="caption" tone="muted">{density === "compact" ? t.compactLine : t.comfortableLine}</T>
    </Card>
  );
}

export function Look() {
  const router = useRouter(), { look: t } = useText().settings;
  return (
    <>
      <Colors />
      <Light />
      <Density />
      <Card style={{ padding: 8 }}>
        <Row icon="palette" title={t.decorate} subtitle={t.decorateLine} onPress={() => router.push(routes.editProfile())} />
        <Row icon="gem" title={t.glow} subtitle={t.glowLine} onPress={() => router.push("/glow")} />
      </Card>
    </>
  );
}

/** Two colours of the account. They are tried in the preview and only saved on request, because everyone sees them. */
function Colors() {
  const store = useSocialStore(), { mutate, update } = useSocialActions(), { look: t } = useText().settings;
  const theme = useSocialSelector((s) => s.profile.card?.theme), custom = useSocialSelector((s) => s.appearance?.customColor);
  const saved = { accent: (theme?.accent ?? custom ?? globalThemeSpec.accent).toUpperCase(), accentAlt: (theme?.accentAlt ?? (theme?.accent || custom ? secondOf(theme?.accent ?? custom!) : globalThemeSpec.accentAlt)).toUpperCase() };
  const [draft, setDraft] = useState<{ accent: string; accentAlt: string } | null>(null);
  const [end, setEnd] = useState<"accent" | "accentAlt">("accent"), [busy, setBusy] = useState(false);
  // Whether the second colour follows the first one.
  const [follows, setFollows] = useState(() => saved.accentAlt === secondOf(saved.accent).toUpperCase());
  const colors = draft ?? saved, changed = !!draft && (draft.accent !== saved.accent || draft.accentAlt !== saved.accentAlt);
  const pick = (hex: string) => setDraft(end === "accent" ? { accent: hex, accentAlt: follows ? secondOf(hex).toUpperCase() : colors.accentAlt } : { ...colors, accentAlt: hex });
  async function save(next: { accent: string; accentAlt: string }) {
    setBusy(true);
    const { card } = store.getState().profile;
    const result = await mutate({ type: "profile_card", card: { ...card, theme: { ...card?.theme, ...next } } });
    if (result.ok) await update((s) => ({ ...s, appearance: { ...plainAppearance, ...s.appearance, customColor: next.accent } }));
    setBusy(false);
    if (!result.ok) return toast.error(result.error.message);
    setDraft(null);
    toast.success(t.colorsSaved);
  }
  const original = { accent: globalThemeSpec.accent, accentAlt: globalThemeSpec.accentAlt };
  return (
    <Card style={{ gap: 16 }}>
      <Preview colors={colors} />
      <View style={{ gap: 4 }}>
        <T variant="subheading">{t.colors}</T>
        <T variant="caption" tone="muted">{t.colorsLine}</T>
      </View>
      <View style={{ flexDirection: "row", gap: 10 }}>
        <End label={t.color} hex={colors.accent} selected={end === "accent"} onPress={() => setEnd("accent")} />
        {!follows && <End label={t.secondColor} hex={colors.accentAlt} selected={end === "accentAlt"} onPress={() => setEnd("accentAlt")} />}
      </View>
      <Row
        title={t.chooseSecond}
        subtitle={follows ? t.secondFollows : t.secondOwn}
        right={
          <Switch
            label={t.chooseSecond}
            value={!follows}
            onChange={(own) => {
              setFollows(!own);
              setEnd(own ? "accentAlt" : "accent");
              if (!own) setDraft({ accent: colors.accent, accentAlt: secondOf(colors.accent).toUpperCase() });
            }}
          />
        }
      />
      <ColorPicker key={end} label={end === "accent" ? t.yourColor : t.yourSecondColor} value={colors[end]} onChange={pick} />
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
        <Button icon="check" loading={busy} disabled={!changed} onPress={() => void save(colors)}>{t.use}</Button>
        {changed ? (
          <Button variant="ghost" onPress={() => { setDraft(null); setFollows(saved.accentAlt === secondOf(saved.accent).toUpperCase()); setEnd("accent"); }}>{t.discard}</Button>
        ) : saved.accent !== original.accent.toUpperCase() && (
          <Button variant="ghost" disabled={busy} onPress={() => { setFollows(false); void save(original); }}>{t.original}</Button>
        )}
      </View>
    </Card>
  );
}
function End({ label, hex, selected, onPress }: { label: string; hex: string; selected: boolean; onPress: () => void }) {
  const theme = useTheme();
  return (
    <Press label={`${label}, ${hex}`} selected={selected} haptic="select" onPress={onPress} style={{ flex: 1, flexDirection: "row", alignItems: "center", gap: 10, minHeight: 54, padding: 9, borderRadius: theme.radius.md, borderWidth: 1.5, borderColor: selected ? theme.accentInk : theme.line }}>
      <View style={{ width: 32, height: 32, borderRadius: 16, backgroundColor: hex, borderWidth: 1, borderColor: theme.lineStrong }} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <T variant="caption" tone="muted" numberOfLines={1}>{label}</T>
        <T variant="label" weight="semibold" numberOfLines={1}>{hex}</T>
      </View>
    </Press>
  );
}

/** Real pieces of the app with the colours and light being chosen. */
function Preview({ colors }: { colors: ThemeSpec }) {
  const base = useSocialSelector((s) => s.profile.card?.theme);
  return <ThemeScope override={{ ...base, ...colors }}><Sample /></ThemeScope>;
}
function Sample() {
  const theme = useTheme(), me = useMember(useOwnerId()), { preview, sample } = useText().settings.look;
  return (
    <View accessible accessibilityLabel={preview} pointerEvents="none" style={{ borderRadius: theme.radius.lg, overflow: "hidden", borderWidth: 1, borderColor: theme.line }}>
      <BackdropPlayback playing><Backdrop /></BackdropPlayback>
      <View style={{ gap: 12, padding: 14 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
          <Avatar name={me.name} picture={me.avatar} size={46} ring="glow" />
          <View style={{ flex: 1, minWidth: 0 }}>
            <MemberName name={me.name} look={me.cosmetics?.name} />
            <T variant="caption" tone="muted">{sample.line}</T>
          </View>
          <Icon name="bell" color={theme.accentInk} />
          <Counter value={3} />
        </View>
        <Progress ratio={0.62} label={sample.progress} />
        <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
          <Button size="sm" icon="feather">{sample.publish}</Button>
          <T variant="label" tone="accent">{sample.tag}</T>
          <T variant="caption" tone="accentAlt">{sample.link}</T>
        </View>
      </View>
    </View>
  );
}
