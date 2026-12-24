import { useState, type ComponentType } from "react";
import { View } from "react-native";
import { useLocalSearchParams, useRouter, type Href } from "expo-router";
import { foldText } from "@nhur/domain";
import { useMember, useOwnerId } from "@/data/social/selectors";
import { CareSettings } from "@/features/safety";
import { useSocialSelector } from "@/features/social/social-context";
import { Badge, Card, Empty, MemberAvatar, MemberName, Press, routes, Row, Screen, ScreenHeader, SearchField, T, useWide, type IconName } from "@/ui";
import { Look } from "./look";
import { Accessibility, Account, Alerts, Blocked, Help, Pending, Privacy } from "./sections";

interface Place { icon: IconName; title: string; detail: string; body: ComponentType; /** What it holds, as people would look for it. */ holds: string[] }
const places = {
  look: { icon: "palette", title: "Aspecto", detail: "Colores, nivel de luz y densidad", body: Look, holds: ["Tu color", "Código HEX", "Segundo color del degradado", "Nivel de luz", "Calma, Equilibrio e Inmersivo", "Densidad de Global", "Tema"] },
  accessibility: { icon: "eye", title: "Accesibilidad", detail: "Tamaño de letra, contraste y movimiento", body: Accessibility, holds: ["Reducir movimiento", "Tamaño de letra", "Contraste alto"] },
  alerts: { icon: "bell", title: "Avisos y sonido", detail: "Cuándo te avisa Nhur, y con qué sonido", body: Alerts, holds: ["Avisos flotantes", "Sonidos", "Volumen", "Notificaciones", "Silenciar"] },
  privacy: { icon: "lock", title: "Privacidad", detail: "Quién te escribe y qué ve de ti", body: Privacy, holds: ["Quién puede escribirte", "Mensajes directos", "Quién ve si estás conectado", "Tu estado", "Invisible", "Confirmación de lectura"] },
  care: { icon: "shieldCheck", title: "Cuidado y edad", detail: "Tu fecha, los avisos y dónde pedir ayuda", body: CareSettings, holds: ["Fecha de nacimiento", "Contenido sensible", "Tapar u ocultar", "Normas y cuidado", "Teléfonos de ayuda", "+16 y +18"] },
  blocked: { icon: "ban", title: "Personas bloqueadas", detail: "A quién no quieres ver", body: Blocked, holds: ["Desbloquear"] },
  pending: { icon: "upload", title: "Envíos pendientes", detail: "Lo que aún no ha salido de aquí", body: Pending, holds: ["Sincronización", "Reintentar envíos", "Sin conexión"] },
  account: { icon: "user", title: "Cuenta", detail: "Perfil, contraseña y sesión", body: Account, holds: ["Editar tu perfil", "Cambiar la contraseña", "Cerrar sesión", "Tus datos", "Exportar", "Guardar una copia", "Eliminar mi cuenta", "Bots", "Laboratorio visual"] },
  help: { icon: "question", title: "Ayuda", detail: "Cómo se mueve uno por Nhur", body: Help, holds: ["Global, Entornos y Chats", "Qué es un Canal", "Qué es una Máscara", "Qué significan el número y el punto", "Código abierto", "Licencias"] },
} satisfies Record<string, Place>;
type Key = keyof typeof places;
const keys = Object.keys(places) as Key[];
const isPlace = (value: string | undefined): value is Key => !!value && Object.hasOwn(places, value);
const hrefOf = (section: Key): Href => ({ pathname: "/settings", params: { section } });

export function SettingsScreen() {
  const params = useLocalSearchParams<{ section?: string }>(), wide = useWide(), router = useRouter();
  const section = isPlace(params.section) ? params.section : null;
  if (wide) {
    const shown = section ?? "look";
    return (
      <Screen title="Ajustes" maxWidth={1040} header={<ScreenHeader title="Ajustes" />}>
        <View style={{ flexDirection: "row", gap: 20 }}>
          <View style={{ width: 320, gap: 14 }}><Index active={shown} onOpen={(next) => router.setParams({ section: next })} /></View>
          <View style={{ flex: 1, minWidth: 0, gap: 14 }}><Body section={shown} /></View>
        </View>
      </Screen>
    );
  }
  return section ? (
    <Screen title={places[section].title} header={<ScreenHeader title={places[section].title} fallback={routes.settings()} />} contentStyle={{ gap: 14 }}>
      <Body section={section} />
    </Screen>
  ) : (
    <Screen title="Ajustes" header={<ScreenHeader title="Ajustes" />} contentStyle={{ gap: 14 }}>
      <Index active={null} onOpen={(next) => router.push(hrefOf(next))} />
    </Screen>
  );
}
function Body({ section }: { section: Key }) {
  const { title, detail, body: Content } = places[section], wide = useWide();
  return (
    <>
      {wide && (
        <View style={{ gap: 2 }}>
          <T variant="title">{title}</T>
          <T variant="callout" tone="muted">{detail}</T>
        </View>
      )}
      <Content />
    </>
  );
}

function Index({ active, onOpen }: { active: Key | null; onOpen: (section: Key) => void }) {
  const [query, setQuery] = useState("");
  const words = foldText(query.trim());
  return (
    <>
      <SearchField value={query} onChangeText={setQuery} placeholder="Buscar un ajuste" />
      {words ? <Found words={words} onOpen={onOpen} /> : <All active={active} onOpen={onOpen} />}
    </>
  );
}
function Found({ words, onOpen }: { words: string; onOpen: (section: Key) => void }) {
  const found = keys.flatMap((key) => {
    const { title, detail, holds } = places[key];
    const inside = holds.filter((item) => foldText(item).includes(words));
    return inside.length ? inside.map((item) => ({ key, item, where: title as string })) : foldText(`${title} ${detail}`).includes(words) ? [{ key, item: title as string, where: detail as string }] : [];
  });
  if (!found.length) return <Empty icon="search" title="No hay ningún ajuste así" body="Prueba con otra palabra: color, sonido, contraseña…" />;
  return (
    <Card style={{ padding: 8 }}>
      {found.map(({ key, item, where }) => <Row key={key + item} icon={places[key].icon} title={item} subtitle={where} onPress={() => onOpen(key)} />)}
    </Card>
  );
}
function All({ active, onOpen }: { active: Key | null; onOpen: (section: Key) => void }) {
  const ownerId = useOwnerId(), me = useMember(ownerId);
  const waiting = useSocialSelector((s) => s.outbox.length), blocked = useSocialSelector((s) => s.blocked.length);
  const badges: Partial<Record<Key, number>> = { pending: waiting, blocked };
  return (
    <>
      <Card style={{ padding: 10 }}>
        <Press label="Editar tu perfil" href={routes.editProfile()} pressScale={0.98} style={{ flexDirection: "row", alignItems: "center", gap: 14, padding: 4 }}>
          <MemberAvatar userId={ownerId} size={54} />
          <View style={{ flex: 1, minWidth: 0, gap: 1 }}>
            <MemberName name={me.name} look={me.cosmetics?.name} variant="heading" />
            <T variant="caption" tone="muted">Editar tu perfil</T>
          </View>
        </Press>
      </Card>
      <Card style={{ padding: 8, gap: 2 }}>
        {keys.map((key) => (
          <Row key={key} icon={places[key].icon} title={places[key].title} subtitle={places[key].detail} selected={active === key} right={badges[key] ? <Badge>{badges[key]}</Badge> : undefined} onPress={() => onOpen(key)} />
        ))}
      </Card>
    </>
  );
}
