import { useState, type ReactNode } from "react";
import { Linking, Platform, View } from "react-native";
import { useRouter } from "expo-router";
import { defaultPrivacy, ownDirectPolicy, ownPrivacy, privacyOptions, type DirectPolicy, type PrivacyPreferences } from "@nhur/domain";
import { useSession } from "@/auth/session-provider";
import { useSound, type SoundCue } from "@/components/sound-provider";
import { Outbox } from "@/features/activity/outbox";
import { usePushSwitch } from "@/features/activity/push";
import { canConfigureBots } from "@/features/bots/access";
import { AppMap } from "@/features/shell/app-map";
import { openStatus, presenceNames } from "@/features/shell/status-sheet";
import { DeleteAccount } from "@/features/social/delete-account";
import { useSocialActions, useSocialSelector, useSocialStatus } from "@/features/social/social-context";
import { changeDevicePrefs, useDevicePrefs } from "@/hooks/use-device-prefs";
import { useReducedMotion } from "@/hooks/use-reduced-motion";
import { Avatar, Button, Card, Chip, confirm, Empty, Notice, routes, Row, Segmented, Slider, Switch, T, toast } from "@/ui";
import { Density, Light } from "./look";

function usePrivacy() {
  const { update } = useSocialActions(), privacy = useSocialSelector(ownPrivacy);
  const change = (patch: Partial<PrivacyPreferences>) => void update((s) => ({ ...s, privacy: { ...(s.privacy ?? defaultPrivacy), ...patch } }));
  return { privacy, change };
}
function Choice<V extends string>({ title, detail, value, options, onChange }: { title: string; detail?: string; value: V; options: readonly (readonly [V, string])[]; onChange: (value: V) => void }) {
  return (
    <Card style={{ gap: 10 }}>
      <View style={{ gap: 2 }}>
        <T variant="subheading">{title}</T>
        {!!detail && <T variant="caption" tone="muted">{detail}</T>}
      </View>
      <View accessibilityRole="radiogroup" accessibilityLabel={title} style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        {options.map(([option, label]) => <Chip key={option} selected={value === option} onPress={() => onChange(option)}>{label}</Chip>)}
      </View>
    </Card>
  );
}
function Toggle({ title, subtitle, value, onChange }: { title: string; subtitle: string; value: boolean; onChange: (value: boolean) => void }): ReactNode {
  return <Row title={title} subtitle={subtitle} right={<Switch label={title} value={value} onChange={onChange} />} />;
}

export function Accessibility() {
  const reduced = useReducedMotion();
  const size = useDevicePrefs((prefs) => prefs.textSize), contrast = useDevicePrefs((prefs) => prefs.contrast);
  return (
    <>
      <Card>
        <T variant="subheading">Tamaño de letra</T>
        <Segmented label="Tamaño de letra" value={size} onChange={(textSize) => changeDevicePrefs(() => ({ textSize }))} options={[{ value: "normal", label: "Normal" }, { value: "large", label: "Grande" }, { value: "largest", label: "Muy grande" }]} />
        <T variant="callout" tone="muted">Así leerás los mensajes, las Entradas y el resto de la app.</T>
      </Card>
      <Card style={{ padding: 8 }}>
        <Toggle title="Contraste alto" subtitle="Texto y líneas más marcados, fondos lisos y sin cristal" value={contrast} onChange={(next) => changeDevicePrefs(() => ({ contrast: next }))} />
      </Card>
      <Light />
      <Density />
      <Card>
        <T variant="subheading">Lo que manda tu dispositivo</T>
        <T variant="callout" tone="muted">
          {reduced ? "Tienes activado reducir movimiento: Nhur ya no anima fondos ni luces." : "Si activas reducir movimiento en tu dispositivo, Nhur deja de animar fondos y luces."}
        </T>
        <T variant="callout" tone="muted">{Platform.OS === "web" ? "Además del tamaño que elijas aquí, cuenta el zoom de tu navegador." : "El tamaño que elijas aquí se suma al de tu dispositivo."}</T>
        {Platform.OS === "android" && <Button size="sm" variant="glass" icon="external" onPress={() => void Linking.sendIntent("android.settings.ACCESSIBILITY_SETTINGS").catch(() => toast.error("No se han podido abrir los ajustes del dispositivo."))}>Abrir accesibilidad de Android</Button>}
      </Card>
    </>
  );
}

const cues: [SoundCue, string][] = [["navigate", "Navegar"], ["send", "Enviar"], ["notification", "Aviso"], ["call", "Llamada"]];
export function Alerts() {
  const play = useSound(), { privacy, change } = usePrivacy(), banners = useDevicePrefs((prefs) => prefs.banners), push = usePushSwitch();
  return (
    <>
      {push && (
        <Card style={{ padding: 8 }}>
          <Toggle title="Avisos con Nhur cerrado" subtitle="Solo si alguien te habla a ti. Nada de novedades" value={push.on} onChange={(on) => void push.change(on)} />
          {push.denied && <Row icon="alert" title="Tu teléfono los tiene apagados" subtitle="Enciéndelos en sus ajustes" onPress={() => void Linking.openSettings()} />}
          <T variant="caption" tone="faint" style={{ paddingHorizontal: 12, paddingBottom: 6 }}>Para llegar a tu teléfono, el aviso pasa por Expo y por Google o Apple.</T>
        </Card>
      )}
      <Card style={{ padding: 8 }}>
        <Toggle title="Avisos flotantes" subtitle="Aparecen arriba mientras estás en otra pantalla" value={banners} onChange={(next) => changeDevicePrefs(() => ({ banners: next }))} />
      </Card>
      <Card>
        <View style={{ margin: -8 }}><Toggle title="Sonidos" subtitle="Tonos cortos al enviar, recibir y navegar" value={privacy.sounds} onChange={(sounds) => change({ sounds })} /></View>
        {privacy.sounds && (
          <>
            <Slider label="Volumen" value={privacy.soundVolume} step={0.05} onChange={(soundVolume) => change({ soundVolume })} format={(value) => `${Math.round(value * 100)} %`} />
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
              {cues.map(([cue, label]) => <Chip key={cue} icon="play" onPress={() => play(cue)}>{label}</Chip>)}
            </View>
          </>
        )}
      </Card>
      <Notice icon="bellOff">Para callar una sola conversación, silénciala desde Chats y tampoco avisará.</Notice>
    </>
  );
}

const named = <V extends string>(values: readonly V[], names: Record<V, string>) => values.map((value) => [value, names[value]] as const);
export function Privacy() {
  const { mutate } = useSocialActions(), { demo } = useSocialStatus(), { privacy, change } = usePrivacy();
  const policy = useSocialSelector(ownDirectPolicy), offered = useSocialSelector(privacyOptions);
  async function changePolicy(next: DirectPolicy) {
    const result = await mutate({ type: "direct_policy", policy: next });
    if (!result.ok) toast.error(result.error.message);
  }
  return (
    <>
      <Card style={{ padding: 8 }}><Row icon="circle" title="Tu estado" subtitle={presenceNames[privacy.status]} onPress={openStatus} /></Card>
      {demo ? (
        <Choice title="Quién puede escribirte" value={privacy.directMessages} onChange={(directMessages) => change({ directMessages })} options={named(offered.directMessages, { everyone: "Cualquiera", invite: "Con invitación", nobody: "Nadie" })} />
      ) : (
        <Choice title="Quién puede escribirte" value={policy} onChange={(next) => void changePolicy(next)} options={named(offered.directPolicy, { shared: "Gente de tus Entornos", existing: "Solo quien ya habla contigo", closed: "Nadie" })} />
      )}
      <Choice title="Quién ve si estás conectado" value={privacy.presence} onChange={(presence) => change({ presence })} options={named(offered.presence, { everyone: "Todos", mutual: "Gente que sigues y te sigue", private: "Solo en directos", nobody: "Nadie" })} />
      <Choice title="Confirmación de lectura" detail="Las que ya enviaste se quedan como están" value={privacy.receipts} onChange={(receipts) => change({ receipts })} options={named(offered.receipts, { all: "Siempre", mutual: "Gente que sigues y te sigue", private: "Solo en directos", none: "Nunca" })} />
      <Notice icon="mask">Una Máscara cambia cómo te ven en un Canal. Tus permisos y tus responsabilidades siguen siendo de tu cuenta.</Notice>
    </>
  );
}

export function Blocked() {
  const { mutate } = useSocialActions();
  const blocked = useSocialSelector((s) => s.blocked), accounts = useSocialSelector((s) => s.blockedAccounts);
  if (!blocked.length) return <Empty icon="userCheck" title="Nadie bloqueado" body="Si bloqueas a alguien, dejas de ver lo que publica y no puede escribirte." />;
  async function unblock(userId: string, name: string) {
    const result = await mutate({ type: "unblock", userId });
    if (result.ok) toast.success(`Has desbloqueado a ${name}`);
    else toast.error(result.error.message);
  }
  return (
    <Card style={{ padding: 8 }}>
      {blocked.map((userId) => {
        const name = accounts?.find((account) => account.userId === userId)?.name ?? `Cuenta ${userId.slice(-6)}`;
        return <Row key={userId} left={<Avatar name={name} size={38} />} title={name} right={<Button size="sm" variant="glass" onPress={() => void unblock(userId, name)}>Desbloquear</Button>} />;
      })}
    </Card>
  );
}

const answers = [
  ["¿Canal o chat?", "Si lo lee quien entra en el Entorno, es un Canal. Si solo lo lee quien tú invitas, es un chat."],
  ["¿Mensaje, Entrada o wiki?", "Lo que pasa es un mensaje. Lo que publicas es una Entrada. Lo que se consulta es una página de wiki."],
  ["¿Qué es una Máscara?", "Un personaje de un Entorno. Se elige al ir a hablar, tocando tu cara junto al texto. Tu perfil sigues siendo tú."],
  ["¿Qué dicen el número y el punto?", "El número es para ti: alguien te ha hablado, mencionado o respondido. El punto solo dice que hay algo nuevo."],
  ["¿Qué crea el +?", "Crea donde estás. Dentro de un Entorno, algo de ese Entorno; fuera, algo tuyo."],
] as const;
export function Help() {
  const router = useRouter();
  return (
    <>
      <Card><AppMap /></Card>
      <Card style={{ gap: 16 }}>
        {answers.map(([question, answer]) => (
          <View key={question} style={{ gap: 3 }}>
            <T variant="subheading">{question}</T>
            <T variant="callout" tone="muted">{answer}</T>
          </View>
        ))}
      </Card>
      <Card style={{ padding: 8 }}><Row icon="code" title="Código y licencias" subtitle="Nhur es código abierto" onPress={() => router.push(routes.licenses())} /></Card>
    </>
  );
}

export function Pending() {
  return <Card><Outbox /></Card>;
}

export function Account() {
  const session = useSession(), router = useRouter(), { demo } = useSocialStatus();
  const ownerId = useSocialSelector((s) => s.ownerId), waiting = useSocialSelector((s) => s.outbox.length);
  const [busy, setBusy] = useState(false);
  async function leave() {
    const accepted = demo || (await confirm({
      title: "¿Cerrar la sesión?",
      body: waiting ? `Tienes ${waiting} ${waiting === 1 ? "cambio" : "cambios"} sin enviar. Se guardan aquí y saldrán cuando vuelvas a entrar.` : "Podrás volver a entrar cuando quieras.",
      action: "Cerrar sesión",
    }));
    if (!accepted) return;
    setBusy(true);
    const result = await session.logOut();
    setBusy(false);
    if (result.ok) router.replace("/");
    else toast.error(result.error.message);
  }
  return (
    <>
      {demo && <Notice>Estás en la demostración. Todo se guarda en este dispositivo.</Notice>}
      <Card style={{ padding: 8 }}>
        <Row icon="edit" title="Editar tu perfil" subtitle="Nombre, foto, portada y biografía" onPress={() => router.push(routes.editProfile())} />
        {!demo && <Row icon="key" title="Cambiar la contraseña" subtitle="Te enviamos un enlace al correo" onPress={() => router.push("/forgot-password")} />}
        {canConfigureBots(ownerId, demo) && <Row icon="bot" title="Bots" subtitle="Ayudantes para tus Entornos" onPress={() => router.push("/bots")} />}
        <Row icon="archive" title="Tus datos" subtitle="Guarda una copia de lo tuyo o trae una" onPress={() => router.push(routes.export())} />
        <Row icon="wand" title="Laboratorio visual" subtitle="Galería de temas, letras y luces" onPress={() => router.push(routes.lab())} />
      </Card>
      <Button full variant="glass" icon="logout" loading={busy} onPress={() => void leave()}>{demo ? "Salir de la demostración" : "Cerrar sesión"}</Button>
      {!demo && <DeleteAccount key={ownerId} />}
      <T variant="caption" tone="faint" align="center">Nhur · versión en desarrollo</T>
    </>
  );
}
