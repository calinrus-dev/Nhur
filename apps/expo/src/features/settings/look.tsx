import { useState } from "react";
import { View } from "react-native";
import { useRouter } from "expo-router";
import type { Appearance, ThemeSpec } from "@nhur/domain";
import { globalThemeSpec, mixHex } from "@nhur/ui";
import { useMember, useOwnerId } from "@/data/social/selectors";
import { useSocialActions, useSocialSelector, useSocialStore } from "@/features/social/social-context";
import { Avatar, Backdrop, BackdropPlayback, Button, Card, ColorPicker, Counter, Icon, MemberName, Press, Progress, routes, Row, Segmented, Switch, T, ThemeScope, toast, useTheme } from "@/ui";

const lights = {
  reduced: "Sin transparencias ni movimiento de fondo. La que menos batería gasta.",
  balanced: "Cristal, luz suave y fondos que respiran.",
  immersive: "Partículas, bordes que fluyen y todo el color de cada Entorno.",
};
const plainAppearance: Appearance = { frame: "none", bubble: "soft", style: "editorial", density: "comfortable", cover: "world" };
const secondOf = (accent: string) => mixHex(accent, "#FFFFFF", 0.35);

export function Light() {
  const { update } = useSocialActions(), mode = useSocialSelector((s) => s.mode);
  return (
    <Card>
      <T variant="subheading">Nivel de luz</T>
      <Segmented
        label="Nivel de luz"
        value={mode}
        onChange={(next) => void update((s) => ({ ...s, mode: next }))}
        options={[
          { value: "reduced", label: "Calma", icon: "moon" },
          { value: "balanced", label: "Equilibrio", icon: "sparkles" },
          { value: "immersive", label: "Inmersivo", icon: "wand" },
        ]}
      />
      <T variant="caption" tone="muted">{lights[mode]}</T>
    </Card>
  );
}
export function Density() {
  const { update } = useSocialActions(), density = useSocialSelector((s) => s.appearance?.density ?? "comfortable");
  return (
    <Card>
      <T variant="subheading">Entradas en Global</T>
      <Segmented
        label="Densidad de Global"
        value={density}
        onChange={(next) => void update((s) => ({ ...s, appearance: { ...plainAppearance, ...s.appearance, density: next } }))}
        options={[{ value: "comfortable", label: "Cómodas", icon: "layout" }, { value: "compact", label: "Compactas", icon: "list" }]}
      />
      <T variant="caption" tone="muted">{density === "compact" ? "Caben más en la pantalla, con la imagen pequeña." : "Imagen grande y texto con aire."}</T>
    </Card>
  );
}

export function Look() {
  const router = useRouter();
  return (
    <>
      <Colors />
      <Light />
      <Density />
      <Card style={{ padding: 8 }}>
        <Row icon="palette" title="Decorar tu perfil" subtitle="Foto, portada, nombre y marco" onPress={() => router.push(routes.editProfile())} />
        <Row icon="gem" title="Glow y Glow Up" subtitle="Estilos para tu nombre y tu perfil" onPress={() => router.push("/glow")} />
      </Card>
    </>
  );
}

/** Two colours of the account. They are tried in the preview and only saved on request, because everyone sees them. */
function Colors() {
  const store = useSocialStore(), { mutate, update } = useSocialActions();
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
    toast.success("Tus colores ya están puestos");
  }
  const original = { accent: globalThemeSpec.accent, accentAlt: globalThemeSpec.accentAlt };
  return (
    <Card style={{ gap: 16 }}>
      <Preview colors={colors} />
      <View style={{ gap: 4 }}>
        <T variant="subheading">Tus colores</T>
        <T variant="caption" tone="muted">Visten Global y tu perfil. Cada Entorno conserva los suyos.</T>
      </View>
      <View style={{ flexDirection: "row", gap: 10 }}>
        <End label="Color" hex={colors.accent} selected={end === "accent"} onPress={() => setEnd("accent")} />
        {!follows && <End label="Segundo color" hex={colors.accentAlt} selected={end === "accentAlt"} onPress={() => setEnd("accentAlt")} />}
      </View>
      <Row
        title="Elegir el segundo color"
        subtitle={follows ? "Ahora sale del primero" : "El final del degradado"}
        right={
          <Switch
            label="Elegir el segundo color"
            value={!follows}
            onChange={(own) => {
              setFollows(!own);
              setEnd(own ? "accentAlt" : "accent");
              if (!own) setDraft({ accent: colors.accent, accentAlt: secondOf(colors.accent).toUpperCase() });
            }}
          />
        }
      />
      <ColorPicker key={end} label={end === "accent" ? "Tu color" : "Tu segundo color"} value={colors[end]} onChange={pick} />
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
        <Button icon="check" loading={busy} disabled={!changed} onPress={() => void save(colors)}>Usar estos colores</Button>
        {changed ? (
          <Button variant="ghost" onPress={() => { setDraft(null); setFollows(saved.accentAlt === secondOf(saved.accent).toUpperCase()); setEnd("accent"); }}>Descartar</Button>
        ) : saved.accent !== original.accent.toUpperCase() && (
          <Button variant="ghost" disabled={busy} onPress={() => { setFollows(false); void save(original); }}>Volver a los de Nhur</Button>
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
  const theme = useTheme(), me = useMember(useOwnerId());
  return (
    <View accessible accessibilityLabel="Vista previa de tus colores" pointerEvents="none" style={{ borderRadius: theme.radius.lg, overflow: "hidden", borderWidth: 1, borderColor: theme.line }}>
      <BackdropPlayback playing><Backdrop /></BackdropPlayback>
      <View style={{ gap: 12, padding: 14 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
          <Avatar name={me.name} picture={me.avatar} size={46} ring="glow" />
          <View style={{ flex: 1, minWidth: 0 }}>
            <MemberName name={me.name} look={me.cosmetics?.name} />
            <T variant="caption" tone="muted">Así te ven y así lees</T>
          </View>
          <Icon name="bell" color={theme.accentInk} />
          <Counter value={3} />
        </View>
        <Progress ratio={0.62} label="Ejemplo de progreso" />
        <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
          <Button size="sm" icon="feather">Publicar</Button>
          <T variant="label" tone="accent">#TuEtiqueta</T>
          <T variant="caption" tone="accentAlt">Un enlace</T>
        </View>
      </View>
    </View>
  );
}
