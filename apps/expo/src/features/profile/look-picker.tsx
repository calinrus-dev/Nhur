import { useState } from "react";
import { StyleSheet, View } from "react-native";
import type { Href } from "expo-router";
import { useRouter } from "@/hooks/use-router";
import { auras, avatarFrames, nameStyles, storeCatalog, type Cosmetics, type MemberView, type ThemeSpec } from "@nhur/domain";
import { globalThemeSpec } from "@nhur/ui";
import { useSocialSelector } from "@/features/social/social-context";
import { GradientField } from "@/features/spaces/gradient-field";
import { productName } from "@/features/store/catalog";
import { BubblePreview } from "@/features/store/pieces";
import { planInfo } from "@/features/store/plans";
import { useWardrobe, type LookPiece } from "@/features/store/wardrobe";
import { Button, Card, gradient, Icon, MemberName, Picture, Press, Segmented, Sheet, Slider, T, ThemeScope, toast, useTheme } from "@/ui";
import { useIdentity } from "./use-identity";
import { AuraLayer, auraLabels, DressedAvatar, frameLabels, nameLabels } from "./look";

type Kind = keyof Cosmetics;
const kinds = [
  { value: "name", label: "Nombre" },
  { value: "frame", label: "Marco" },
  { value: "aura", label: "Aura" },
  { value: "bubble", label: "Burbuja" },
] as const satisfies { value: Kind; label: string }[];
const withColor = [...kinds, { value: "color", label: "Color" }] as const;
const PREVIEW = 176;

interface Option { value: string | undefined; label: string }
const options: Record<Kind, Option[]> = {
  name: nameStyles.map((value) => ({ value, label: nameLabels[value] })),
  frame: avatarFrames.map((value) => ({ value, label: frameLabels[value] })),
  aura: auras.map((value) => ({ value, label: auraLabels[value] })),
  bubble: [
    { value: undefined, label: "La del chat" },
    ...storeCatalog.filter((item) => item.kind === "bubble").map((item) => ({ value: item.id, label: productName(item.id)! })),
  ],
};

/** Own card as others would see it with this look. */
function LivePreview({ member, look }: { member: MemberView; look: Cosmetics }) {
  const theme = useTheme();
  return (
    <Card padded={false} style={{ height: PREVIEW, justifyContent: "flex-end" }}>
      <Picture source={member.cover} style={StyleSheet.absoluteFill} />
      <View style={[StyleSheet.absoluteFill, gradient("linear-gradient(180deg, rgba(0, 0, 0, 0.15) 0%, rgba(0, 0, 0, 0.72) 100%)")]} />
      <AuraLayer aura={look.aura} height={PREVIEW} />
      <View style={{ flexDirection: "row", alignItems: "center", gap: 24, padding: 22 }}>
        <DressedAvatar member={member} frame={look.frame} size={78} halo />
        <View style={{ flex: 1, minWidth: 0, gap: 8 }}>
          <View style={{ alignSelf: "flex-start", maxWidth: "100%", paddingHorizontal: 10, paddingVertical: 3, borderRadius: theme.radius.sm, backgroundColor: theme.raised }}>
            <MemberName name={member.name} look={look.name} live variant="heading" weight="display" />
          </View>
          <BubblePreview skinId={look.bubble} mine={false}>¿Te gusta cómo queda?</BubblePreview>
        </View>
      </View>
    </Card>
  );
}

/**
 * Chooses name style, frame, aura and bubble over a live preview. What the account has is worn at once;
 * the rest can be tried on and says where it comes from. `onLeave` closes whatever holds it before going there.
 */
export function LookPicker({ initial = "name", colors = false, onLeave }: { initial?: Kind; /** Also the colours and the halo of the profile, for screens that do not edit them elsewhere. */ colors?: boolean; onLeave?: () => void }) {
  const theme = useTheme(), router = useRouter();
  const { member, worn, access, wear } = useWardrobe();
  const [tab, setTab] = useState<Kind | "color">(initial), [tint, setTint] = useState<ThemeSpec>({});
  const base = useSocialSelector((s) => s.profile.card?.theme);
  const kind = tab === "color" ? null : tab;
  const [trial, setTrial] = useState<Cosmetics>({});
  const look = { ...worn, ...trial };
  /** Where a look comes from when the account cannot wear it, or null. */
  const needs = (of: Kind, value: string | undefined) => {
    if (value === undefined) return null;
    const entry = access({ kind: of, id: value } as LookPiece);
    return entry.state === "plan" ? planInfo[entry.plan].name : entry.state === "price" ? `${entry.price} LX` : null;
  };
  const locked = kinds.map((item) => item.value).filter((of) => of in trial);
  const missing = kind && locked.includes(kind) ? kind : locked[0];

  const choose = async (kind: Kind, value: string | undefined) => {
    const { [kind]: _before, ...rest } = trial;
    if (needs(kind, value)) return setTrial({ ...trial, [kind]: value });
    setTrial(rest);
    await wear(kind, value);
  };
  const visit = (href: Href) => {
    onLeave?.();
    router.push(href);
  };
  const what = missing && options[missing].find((option) => option.value === trial[missing]);
  const source = missing && needs(missing, trial[missing]);

  return (
    <View style={{ gap: 14 }}>
      <ThemeScope override={{ ...base, ...tint }}><LivePreview member={member} look={look} /></ThemeScope>
      {missing && what && source && (
        <View style={{ gap: 10, padding: 13, borderRadius: theme.radius.md, borderCurve: "continuous", backgroundColor: theme.wash }}>
          <T variant="callout">{missing === "bubble" ? `Pruébala lo que quieras. ${what.label} está en la Tienda por ${source}.` : `Te queda bien. ${what.label} viene con ${source}.`}</T>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
            <Button size="sm" icon={missing === "bubble" ? "store" : "sparkles"} onPress={() => visit(missing === "bubble" ? "/store" : "/glow")}>{missing === "bubble" ? "Ir a la Tienda" : `Ver ${source}`}</Button>
            <Button size="sm" variant="ghost" onPress={() => setTrial({})}>Volver al mío</Button>
          </View>
        </View>
      )}
      <Segmented label="Qué cambiar" options={colors ? withColor : kinds} value={tab} onChange={setTab} />
      {!kind && <Tint base={base} draft={tint} onChange={setTint} />}
      {kind && <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
        {options[kind].map((option) => {
          const from = needs(kind, option.value);
          const on = (look[kind] ?? (kind === "bubble" ? undefined : options[kind][0].value)) === option.value;
          return (
            <Press
              key={option.label}
              role="radio"
              selected={on}
              label={from ? `${option.label}. Se puede probar; viene con ${from}` : option.label}
              onPress={() => void choose(kind, option.value)}
              style={{ flexGrow: 1, flexBasis: "29%", minWidth: 92, maxWidth: 190, minHeight: 116, alignItems: "center", justifyContent: "space-between", gap: 8, padding: 10, borderRadius: theme.radius.md, borderCurve: "continuous", borderWidth: 1.5, borderColor: on ? theme.accent : theme.line, backgroundColor: on ? theme.wash : theme.raised, overflow: "hidden" }}
            >
              <Swatch kind={kind} value={option.value} member={member} />
              <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
                {on && !from && <Icon name="check" size={12} color={theme.accentInk} strokeWidth={2.6} />}
                {!!from && <Icon name="lock" size={11} color={theme.inkMuted} />}
                <T variant="caption" weight="medium" numberOfLines={1} style={{ flexShrink: 1 }}>{option.label}</T>
              </View>
              {!!from && <T variant="micro" tone="muted" style={{ marginTop: -6 }}>{from}</T>}
            </Press>
          );
        })}
      </View>}
    </View>
  );
}
/** Two colours and the strength of the halo. They are saved on request, because everyone sees them. */
function Tint({ base, draft, onChange }: { base: ThemeSpec | undefined; draft: ThemeSpec; onChange: (draft: ThemeSpec) => void }) {
  const { saveCard } = useIdentity(), [busy, setBusy] = useState(false);
  const { accent, accentAlt, glow } = { ...globalThemeSpec, ...base, ...draft };
  const changed = Object.keys(draft).length > 0;
  async function save(theme: ThemeSpec) {
    setBusy(true);
    const saved = await saveCard({ theme });
    setBusy(false);
    if (!saved) return;
    onChange({});
    toast.success("Tu perfil ya tiene su color.");
  }
  return (
    <>
      <GradientField names={["Color", "Segundo"]} value={{ from: accent, to: accentAlt }} onChange={({ from, to }) => onChange({ ...draft, accent: from, accentAlt: to })} />
      <Slider label="Halo" value={glow} step={0.05} format={(value) => (value ? `${Math.round(value * 100)} %` : "Apagado")} onChange={(value) => onChange({ ...draft, glow: value })} />
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        <Button icon="check" loading={busy} disabled={!changed} onPress={() => void save({ ...base, ...draft })}>Usar en mi perfil</Button>
        {changed && <Button variant="ghost" disabled={busy} onPress={() => onChange({})}>Descartar</Button>}
      </View>
    </>
  );
}
function Swatch({ kind, value, member }: { kind: Kind; value: string | undefined; member: MemberView }) {
  if (kind === "name") return <View style={{ flex: 1, justifyContent: "center" }}><MemberName name={member.name} look={value as Cosmetics["name"]} variant="subheading" weight="display" /></View>;
  if (kind === "frame") return <View style={{ flex: 1, justifyContent: "center", paddingVertical: 9 }}><DressedAvatar member={member} frame={value as Cosmetics["frame"]} size={52} /></View>;
  if (kind === "aura") return <View style={{ flex: 1, minHeight: 66, alignSelf: "stretch", margin: -10, marginBottom: 0 }}><AuraLayer aura={value as Cosmetics["aura"]} height={76} /></View>;
  return <View style={{ flex: 1, justifyContent: "center" }}><BubblePreview skinId={value} mine={false}>Hola</BubblePreview></View>;
}

export function LookSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <Sheet open={open} onClose={onClose} title="Tu aspecto" subtitle="Así te ve todo el mundo." size="tall">
      <LookPicker colors onLeave={onClose} />
    </Sheet>
  );
}
