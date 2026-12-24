import { useEffect, useState } from "react";
import { View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import Animated, { FadeIn } from "react-native-reanimated";
import type { MemberView } from "@nhur/domain";
import { useMember, useOwnerId } from "@/data/social/selectors";
import { LookSheet } from "@/features/profile/look-picker";
import { useSocialActions, useSocialSelector, useSocialStatus } from "@/features/social/social-context";
import { Button, celebrate, FooterBar, Glass, Icon, Screen, ScreenHeader, Section, Segmented, Sheet, T, toast, useTheme, useWide } from "@/ui";
import { dressed, ListPreview, MessagePreview, ProfilePreview, type Model } from "./pieces";
import { planAllows, planInfo, planLook, planOrder, useActivatePlan, type Plan } from "./plans";

const planOptions = planOrder.map((value) => ({ value, label: planInfo[value].name }));
/** Never named after a plan: this one is a preference of the device, and free. */
const lightOptions = [
  { value: "reduced", label: "Calma" },
  { value: "balanced", label: "Equilibrio" },
  { value: "immersive", label: "Inmersivo" },
] as const;

/** The plain one does not count as a style. */
const styles = (kind: "name" | "frame" | "aura") => (plan: Plan) => String(planAllows(plan)[kind].length - 1);
/** One row per real difference. `true` and `false` become a mark. */
const comparison: { feature: string; value: (plan: Plan) => string | boolean }[] = [
  { feature: "Estilos de nombre", value: styles("name") },
  { feature: "Marcos", value: styles("frame") },
  { feature: "Auras", value: styles("aura") },
  { feature: "Luz en tus burbujas", value: (plan) => (plan === "free" ? false : plan === "glow" ? "Borde" : "Viva") },
  { feature: "Luz en tus Entradas", value: (plan) => (plan === "free" ? false : plan === "glow" ? "Borde" : "Viva") },
  { feature: "Destello al entrar en un Canal de voz", value: (plan) => plan !== "free" },
];
const spoken = (value: string | boolean) => (value === true ? "incluido" : value === false ? "no incluido" : value);

/** The own look with a plan: the current one as it is, any other with what it would put on. */
const wearing = (member: MemberView, plan: Plan): Model =>
  dressed(member, plan, plan === member.plan ? member.cosmetics : { ...member.cosmetics, ...planLook[plan] });

export function GlowScreen() {
  const { plan: asked } = useLocalSearchParams<{ plan?: string }>();
  const { demo } = useSocialStatus();
  const member = useMember(useOwnerId()), activatePlan = useActivatePlan();
  const [plan, setPlan] = useState<Plan>(planOrder.find((item) => item === asked) ?? (member.plan === "free" ? "glow_up" : member.plan));
  const [busy, setBusy] = useState(false);
  const [change, setChange] = useState<{ before: Model; after: Model } | null>(null), [open, setOpen] = useState(false), [styling, setStyling] = useState(false);
  const active = plan === member.plan;

  async function activate() {
    const before = wearing(member, member.plan), after = wearing(member, plan);
    setBusy(true);
    const done = await activatePlan(plan);
    setBusy(false);
    if (!done) return;
    if (plan === "free") return toast.success("Vuelves al plan gratis.");
    setChange({ before, after });
    setOpen(true);
  }
  return (
    <Screen
      title="Glow y Glow Up"
      maxWidth={1040}
      header={<ScreenHeader title="Glow y Glow Up" fallback="/profile" />}
      footer={
        <FooterBar>
          <View style={{ gap: 6 }}>
            <Button full size="lg" loading={busy} disabled={!demo || active} icon={active ? "check" : "sparkles"} onPress={() => void activate()}>
              {active ? `${planInfo[plan].name} es tu plan` : plan === "free" ? "Volver a Gratis" : `Probar ${planInfo[plan].name}`}
            </Button>
            <T variant="caption" tone="muted" align="center">{demo ? "Demostración: no se cobra nada." : "Las suscripciones todavía no están activadas."}</T>
          </View>
        </FooterBar>
      }
    >
      <Plans member={member} plan={plan} onPlan={setPlan} onStyle={() => setStyling(true)} />
      <Unveil change={change} open={open} onClose={() => setOpen(false)} onStyle={() => { setOpen(false); setStyling(true); }} />
      <LookSheet open={styling} onClose={() => setStyling(false)} />
    </Screen>
  );
}

function Plans({ member, plan, onPlan, onStyle }: { member: MemberView; plan: Plan; onPlan: (plan: Plan) => void; onStyle: () => void }) {
  const wide = useWide();
  const column = wide ? ({ flex: 1, minWidth: 0, gap: 22 } as const) : ({ gap: 22 } as const);
  return (
    <>
      <View style={{ gap: 4 }}>
        <T variant="title">Así te ven los demás</T>
        <T variant="callout" tone="muted">Toca un plan y mírate con él puesto.</T>
      </View>
      <View style={{ flexDirection: wide ? "row" : "column", alignItems: wide ? "flex-start" : "stretch", gap: 22 }}>
        <View style={[column, { gap: 12 }]}>
          <Segmented label="Plan" options={planOptions} value={plan} onChange={onPlan} />
          <T variant="subheading" align="center">{planInfo[plan].tagline}</T>
          <Looks model={wearing(member, plan)} />
        </View>
        <View style={column}>
          <Button full variant="glass" icon="wand" onPress={onStyle}>Elegir nombre, marco y aura</Button>
          <Section title="Qué cambia">
            <Comparison highlight={plan} />
            <T variant="caption" tone="muted">Solo cambia cómo te ven. Entornos, chats, Entradas, Máscaras, privacidad y lo que ganas en LX son iguales en todos los planes.</T>
          </Section>
          <AppLight />
        </View>
      </View>
    </>
  );
}

/** The three places where a look is noticed most. */
function Looks({ model }: { model: Model }) {
  const theme = useTheme();
  return (
    <Animated.View key={model.plan} entering={theme.motion ? FadeIn.duration(260) : undefined} style={{ gap: 12 }}>
      <ProfilePreview model={model} />
      <MessagePreview model={model} />
      <ListPreview model={model} />
    </Animated.View>
  );
}

function AppLight() {
  const { update } = useSocialActions();
  const light = useSocialSelector((s) => s.mode);
  return (
    <Section title="La luz de la app es otra cosa" subtitle="Cambia lo que ves tú, no cómo te ven. Es gratis con cualquier plan.">
      <Segmented
        label="Luz de la app"
        options={lightOptions}
        value={light}
        onChange={(mode) => void update((s) => ({ ...s, mode })).then((result) => !result.ok && toast.error(result.error.message))}
      />
    </Section>
  );
}

/** Before and after, the moment a plan starts. It opens on the old look and lights up by itself. */
function Unveil({ change, open, onClose, onStyle }: { change: { before: Model; after: Model } | null; open: boolean; onClose: () => void; onStyle: () => void }) {
  const router = useRouter();
  if (!change) return null;
  const name = planInfo[change.after.plan].name;
  return (
    <Sheet open={open} onClose={onClose} size="tall" title={`Ya tienes ${name}`} subtitle="Así te ve todo el mundo desde ahora.">
      {open && <Transformation before={change.before} after={change.after} />}
      <Button full icon="user" onPress={() => { onClose(); router.push("/profile"); }}>Ver mi perfil</Button>
      <Button full variant="glass" icon="wand" onPress={onStyle}>Cambiar mi estilo</Button>
    </Sheet>
  );
}
function Transformation({ before, after }: { before: Model; after: Model }) {
  const [side, setSide] = useState<"before" | "after">("before");
  useEffect(() => {
    const timer = setTimeout(() => {
      setSide("after");
      celebrate();
    }, 1100);
    return () => clearTimeout(timer);
  }, []);
  return (
    <>
      <Segmented label="Comparar" options={[{ value: "before", label: "Antes" }, { value: "after", label: "Ahora" }]} value={side} onChange={setSide} />
      <Looks model={side === "before" ? before : after} />
    </>
  );
}

function Comparison({ highlight }: { highlight: Plan }) {
  const theme = useTheme();
  const cell = (plan: Plan) => ({ width: 62, alignItems: "center", justifyContent: "center", alignSelf: "stretch", paddingVertical: 10, backgroundColor: plan === highlight ? theme.wash : "transparent" }) as const;
  return (
    <Glass solid style={{ paddingHorizontal: 12, paddingVertical: 4, overflow: "hidden" }}>
      <View aria-hidden style={{ flexDirection: "row", alignItems: "center" }}>
        <View style={{ flex: 1 }} />
        {planOrder.map((plan) => (
          <View key={plan} style={cell(plan)}>
            <T variant="caption" weight="semibold" tone={plan === highlight ? "ink" : "muted"} numberOfLines={1}>{planInfo[plan].name}</T>
          </View>
        ))}
      </View>
      {comparison.map(({ feature, value: read }) => (
        <View
          key={feature}
          accessible
          aria-label={`${feature}. ${planOrder.map((plan) => `${planInfo[plan].name}: ${spoken(read(plan))}`).join(", ")}`}
          style={{ flexDirection: "row", alignItems: "center", borderTopWidth: 1, borderTopColor: theme.line, minHeight: 46 }}
        >
          <T variant="callout" style={{ flex: 1, paddingVertical: 8, paddingRight: 6 }}>{feature}</T>
          {planOrder.map((plan) => {
            const value = read(plan);
            return (
              <View key={plan} style={cell(plan)}>
                {typeof value === "string" ? (
                  <T variant="callout" weight="semibold" align="center" numberOfLines={1}>{value}</T>
                ) : (
                  <Icon name={value ? "check" : "minus"} size={18} color={value ? theme.success : theme.inkFaint} />
                )}
              </View>
            );
          })}
        </View>
      ))}
    </Glass>
  );
}
