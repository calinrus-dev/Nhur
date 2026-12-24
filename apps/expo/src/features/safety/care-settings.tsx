import { useState } from "react";
import { View } from "react-native";
import { useRouter } from "@/hooks/use-router";
import {
  reasonNames, sensitiveReasons, setSensitiveChoice,
  type AgeRecord, type SensitiveChoice, type SensitiveReason, type SocialState,
} from "@nhur/domain";
import { useSocialActions, useSocialSelector, useSocialStatus } from "@/features/social/social-context";
import { Button, Card, Chip, Icon, Notice, Row, Segmented, T, useTheme } from "@/ui";
import { openAge } from "./age-gate";
import { useAge } from "./use-age";

const choices = [{ value: "show", label: "Enseñar" }, { value: "cover", label: "Tapar" }, { value: "hide", label: "Ocultar" }] as const;
const reachText = { 0: "Ves lo que es para todos.", 16: "Ves lo que es para todos y lo +16.", 18: "Ves todo, también lo +18." };

function OwnAge() {
  const { ready, declared, band, reach, correcting } = useAge(), { demo } = useSocialStatus();
  if (!ready) return null;
  return (
    <Card>
      <View style={{ gap: 2 }}>
        <T variant="subheading">Tu edad</T>
        <T variant="callout" tone="muted">{declared ? `Tu fecha está guardada y solo la ves tú. ${reachText[reach]}` : "Todavía no nos has dicho tu fecha de nacimiento. Hasta entonces ves lo que es para todos."}</T>
      </View>
      {correcting && <Notice icon="clock">Has pedido corregir la fecha. Lo revisará una persona.</Notice>}
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        {!declared && <Button size="sm" onPress={() => openAge("declare")}>Decir mi fecha</Button>}
        {declared && !correcting && <Button size="sm" variant="glass" onPress={() => openAge("correct")}>Corregir la fecha</Button>}
        {demo && band === "adult" && reach < 18 && <Button size="sm" icon="shieldCheck" onPress={() => openAge("verify")}>Comprobar mi edad</Button>}
      </View>
      {!demo && band === "adult" && reach < 18 && <T variant="caption" tone="faint">Lo +18 sigue cerrado: todavía no tenemos una forma segura de comprobar la edad.</T>}
    </Card>
  );
}
const protections = [
  { icon: "chats", text: "Solo te escribe quien tú aceptas. Ninguna persona adulta que no conozcas puede abrirte un chat." },
  { icon: "eye", text: "Si estás en línea y lo que has leído lo ve quien sigues y te sigue. Puedes cerrarlo más en Privacidad." },
  { icon: "user", text: "Tu perfil y tu muro son para gente con la que compartes algo." },
  { icon: "coins", text: "Sin compras ni apoyos." },
  { icon: "bellOff", text: "Entre las 22 y las 8 no te llega ningún aviso con Nhur cerrado, y dentro no suenan." },
] as const;
function MinorCard() {
  const theme = useTheme(), { minor } = useAge();
  if (!minor) return null;
  return (
    <Card>
      <T variant="subheading">Lo que viene puesto por tu edad</T>
      {protections.map(({ icon, text }) => (
        <View key={icon} style={{ flexDirection: "row", gap: 11 }}>
          <Icon name={icon} size={18} color={theme.accentInk} />
          <T variant="callout" style={{ flex: 1 }}>{text}</T>
        </View>
      ))}
    </Card>
  );
}

function Sensitive() {
  const { update } = useSocialActions(), chosen = useSocialSelector((s) => s.sensitive);
  const [each, setEach] = useState(false);
  const of = (reason: SensitiveReason): SensitiveChoice => chosen?.[reason] ?? "cover";
  const same = sensitiveReasons.every((reason) => of(reason) === of(sensitiveReasons[0])) ? of(sensitiveReasons[0]) : null;
  const set = (reasons: readonly SensitiveReason[], choice: SensitiveChoice) =>
    void update((s) => reasons.reduce<SocialState>((state, reason) => setSensitiveChoice(state, reason, choice), s));
  return (
    <Card>
      <View style={{ gap: 2 }}>
        <T variant="subheading">Contenido con aviso</T>
        <T variant="callout" tone="muted">Tapado se abre con un toque. Oculto no aparece ni en Global ni al buscar.</T>
      </View>
      <View accessibilityRole="radiogroup" accessibilityLabel="Contenido con aviso" style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        {choices.map(({ value, label }) => <Chip key={value} selected={same === value} onPress={() => set(sensitiveReasons, value)}>{`${label} todo`}</Chip>)}
      </View>
      <Button size="sm" variant="ghost" icon={each ? "chevronUp" : "chevronDown"} onPress={() => setEach(!each)}>{each ? "Recoger" : "Elegir uno a uno"}</Button>
      {each && sensitiveReasons.map((reason) => (
        <View key={reason} style={{ gap: 6 }}>
          <T variant="label">{reasonNames[reason]}</T>
          <Segmented label={reasonNames[reason]} value={of(reason)} options={choices} onChange={(choice) => set([reason], choice)} />
        </View>
      ))}
    </Card>
  );
}

const yearsAgo = (years: number) => `${new Date().getUTCFullYear() - years}-01-01`;
const people: { label: string; age: () => AgeRecord }[] = [
  { label: "Sin fecha", age: () => ({ declaredAt: new Date().toISOString() }) },
  { label: "15 años", age: () => ({ birthDate: yearsAgo(15), declaredAt: new Date().toISOString() }) },
  { label: "17 años", age: () => ({ birthDate: yearsAgo(17), declaredAt: new Date().toISOString() }) },
  { label: "Adulto", age: () => ({ birthDate: yearsAgo(28), declaredAt: new Date().toISOString() }) },
];
/** The only way of seeing every case without another account. */
function TryAges() {
  const { demo } = useSocialStatus(), { update } = useSocialActions();
  if (!demo) return null;
  return (
    <Card>
      <View style={{ gap: 2 }}>
        <T variant="subheading">Probar otra edad</T>
        <T variant="callout" tone="muted">Solo en la demostración. Cambia lo que aparece en toda la app.</T>
      </View>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        {people.map(({ label, age }) => <Chip key={label} onPress={() => void update((s) => ({ ...s, age: age() }))}>{label}</Chip>)}
      </View>
    </Card>
  );
}
/** Section of Settings. */
export function CareSettings() {
  const router = useRouter();
  return (
    <>
      <OwnAge />
      <MinorCard />
      <Sensitive />
      <Card style={{ padding: 8 }}><Row icon="shieldCheck" title="Normas y cuidado" subtitle="Lo que no se permite y dónde pedir ayuda" onPress={() => router.push("/safety")} /></Card>
      <TryAges />
    </>
  );
}
