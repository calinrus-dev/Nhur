import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { useRouter } from "expo-router";
import Animated, { FadeInRight, FadeOutLeft } from "react-native-reanimated";
import { visibleSpace } from "@nhur/domain";
import { withAlpha } from "@nhur/ui";
import { useSocialActions, useSocialSelector, useSocialStatus } from "@/features/social/social-context";
import { Avatar, Button, celebrate, Chip, Field, gradient, Icon, Notice, Picture, Press, Progress, routes, Screen, spaceCover, T, useTheme } from "@/ui";

const topics = ["Rol", "Anime", "Fantasía", "Arte", "Pixel art", "Escritura", "Videojuegos", "Música", "K-pop", "Terror", "Ciencia ficción", "Libros", "Cosplay", "Diseño", "Tecnología", "Cine y series"];
const steps = [
  { title: "¿Cómo te llamamos?", body: "Es el nombre de tu perfil. En cada Entorno podrás usar otro." },
  { title: "¿Qué te mueve?", body: "Elige lo que quieras. Nos sirve para enseñarte Entornos." },
  { title: "Elige dónde empezar", body: "Cada Entorno es una comunidad con sus Canales. Entra en los que te llamen; salir es igual de fácil." },
];
export function OnboardingScreen() {
  const [step, setStep] = useState(0), { ready } = useSocialStatus();
  return (
    <Screen title="Bienvenida" step={step} maxWidth={620} contentStyle={{ flexGrow: 1 }}>
      {ready && <Steps step={step} onStep={setStep} />}
    </Screen>
  );
}
function Steps({ step, onStep: setStep }: { step: number; onStep: (step: number) => void }) {
  const theme = useTheme(), router = useRouter(), { mutate } = useSocialActions();
  const profile = useSocialSelector((s) => s.profile);
  const spaces = useSocialSelector((s) => s.spaces.filter((space) => space.visibility === "public" && visibleSpace(s, space)));
  const memberships = useSocialSelector((s) => s.memberships);
  const [name, setName] = useState(profile.name);
  const [interests, setInterests] = useState(() => profile.interests.split(",").map((item) => item.trim()).filter((item) => topics.includes(item)));
  const [chosen, setChosen] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const toggle = (list: string[], item: string) => (list.includes(item) ? list.filter((value) => value !== item) : [...list, item]);
  async function finish() {
    setBusy(true);
    const saved = await mutate({ type: "profile", profile: { ...profile, name: name.trim(), interests: interests.join(", ").slice(0, 160) } });
    let failure = saved.ok ? "" : saved.error.message;
    for (const spaceId of saved.ok ? chosen : []) {
      const joined = await mutate({ type: "join", spaceId });
      if (!joined.ok) failure = joined.error.message;
    }
    setBusy(false);
    if (failure) return setError(failure);
    celebrate();
    router.replace(routes.spaces());
  }
  function next() {
    setError("");
    if (step === 0 && !name.trim()) return setError("Escribe un nombre para continuar.");
    if (step < 2) return setStep(step + 1);
    void finish();
  }
  return (
    <>
      <Progress ratio={(step + 1) / steps.length} label={`Paso ${step + 1} de ${steps.length}`} />
      <Animated.View key={step} entering={theme.motion ? FadeInRight.springify().damping(24).stiffness(220) : undefined} exiting={theme.motion ? FadeOutLeft.duration(120) : undefined} style={{ flex: 1, gap: 22, paddingTop: 18 }}>
        <View style={{ gap: 6 }}>
          <T variant="display">{steps[step].title}</T>
          <T tone="muted">{steps[step].body}</T>
        </View>
        {step === 0 && (
          <View style={{ alignItems: "center", gap: 24 }}>
            <Avatar name={name || "Nhur"} size={112} ring="glow" />
            <Field accessibilityLabel="Tu nombre" value={name} onChangeText={setName} maxLength={40} counter autoFocus returnKeyType="next" onSubmitEditing={next} style={{ alignSelf: "stretch" }} />
          </View>
        )}
        {step === 1 && (
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
            {topics.map((topic) => (
              <Chip key={topic} selected={interests.includes(topic)} onPress={() => setInterests((list) => toggle(list, topic))} style={{ height: 42, paddingHorizontal: 17 }}>{topic}</Chip>
            ))}
          </View>
        )}
        {step === 2 && (
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 12 }}>
            {spaces.map((space) => {
              const joined = memberships.includes(space.id), active = joined || chosen.includes(space.id);
              return (
                <Press
                  key={space.id}
                  label={`${space.name}. ${space.description}`}
                  selected={active}
                  disabled={joined}
                  haptic="select"
                  onPress={() => setChosen((list) => toggle(list, space.id))}
                  style={{ flexGrow: 1, flexBasis: "46%", height: 164, borderRadius: theme.radius.lg, overflow: "hidden", justifyContent: "flex-end", borderWidth: 2, borderColor: active ? theme.accent : "transparent" }}
                >
                  <Picture source={spaceCover(space)} style={StyleSheet.absoluteFill} />
                  <View style={[StyleSheet.absoluteFill, gradient(`linear-gradient(180deg, ${withAlpha("#000000", 0)} 20%, ${withAlpha("#000000", 0.82)} 100%)`)]} />
                  {active && (
                    <View style={{ position: "absolute", top: 10, right: 10, width: 28, height: 28, borderRadius: 14, alignItems: "center", justifyContent: "center", backgroundColor: theme.accent }}>
                      <Icon name="check" size={17} color={theme.onAccent} strokeWidth={3} />
                    </View>
                  )}
                  <View style={{ padding: 12, gap: 1 }}>
                    <T variant="subheading" color="#FFFFFF" numberOfLines={1}>{space.name}</T>
                    <T variant="caption" color="rgba(255, 255, 255, 0.78)" numberOfLines={2}>{space.description}</T>
                  </View>
                </Press>
              );
            })}
            {!spaces.length && <Notice>Todavía no hay Entornos públicos. Puedes crear el primero desde el botón +.</Notice>}
          </View>
        )}
        {!!error && <Notice tone="danger">{error}</Notice>}
      </Animated.View>
      <View style={{ flexDirection: "row", gap: 12, justifyContent: "space-between" }}>
        {step > 0 ? <Button variant="glass" size="lg" icon="back" disabled={busy} onPress={() => setStep(step - 1)}>Atrás</Button> : <View />}
        <Button size="lg" iconRight="forward" loading={busy} onPress={next}>{step === 2 ? "Entrar en Nhur" : "Seguir"}</Button>
      </View>
    </>
  );
}
