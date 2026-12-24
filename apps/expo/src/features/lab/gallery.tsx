import { useState, type ReactNode } from "react";
import { View } from "react-native";
import { auras, avatarFrames, glassLevels, nameStyles, type Cosmetics } from "@nhur/domain";
import { contrastRatio, resolveGlowTheme } from "@nhur/ui";
import { Bubble } from "@/features/chat/bubble";
import { useSocialSelector } from "@/features/social/social-context";
import {
  ActionSheet, AnimatedNumber, Aura, Avatar, AvatarStack, Badge, Button, Card, Carousel, celebrate, Chip, confirm, Divider, Empty, Field, Glass, GlowEdge, Halo, Icon, IconButton,
  LevelBadge, MemberName, Notice, PageTabs, Picture, Progress, readingRatio, Row, SearchField, Section, Segmented, Sheet, Skeleton, Slider, Switch, T, ThemeProvider, toast, useTheme,
} from "@/ui";

const Line = ({ children }: { children: ReactNode }) => <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 10 }}>{children}</View>;

function Letters() {
  return (
    <Section title="Letra y jerarquía">
      <Card>
        <T variant="display">Donde empieza tu mundo</T>
        <T variant="title">Crónicas del faro</T>
        <T variant="heading">Una noche en el puerto</T>
        <T variant="subheading">Capítulo tercero, la niebla</T>
        <T>El mar golpeaba las rocas y nadie quiso decir en voz alta lo que todos habían visto.</T>
        <T variant="callout" tone="muted">Publicado por Aria en Relatos cortos</T>
        <Line>
          <T variant="caption" tone="faint">hace 4 min</T>
          <T variant="caption" tone="accent">Seguir leyendo</T>
          <T variant="caption" tone="accentAlt">#misterio</T>
          <T variant="micro" tone="muted">ÑANDÚ · ÁÉÍÓÚ · ¿¡</T>
        </Line>
      </Card>
    </Section>
  );
}

/** What the theme promises, measured on the colours really in use. */
function Contrast() {
  const theme = useTheme();
  const pairs = [
    ["Texto", theme.ink, theme.canvas], ["Secundario", theme.inkMuted, theme.raised], ["Tenue", theme.inkFaint, theme.raised], ["Enlace", theme.accentInk, theme.raised],
    ["Botón, inicio", theme.onAccent, theme.accent], ["Botón, final", theme.onAccent, theme.accentAlt], ["Correcto", theme.success, theme.raised], ["Error", theme.danger, theme.raised],
  ] as const;
  return (
    <Section title="Contraste" subtitle={`Mínimo garantizado: ${readingRatio(theme).toLocaleString("es-ES")} a 1`}>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        {pairs.map(([name, ink, background]) => (
          <View key={name} style={{ flexGrow: 1, flexBasis: "22%", minWidth: 78, padding: 10, borderRadius: theme.radius.sm, borderWidth: 1, borderColor: theme.line, backgroundColor: background }}>
            <T variant="subheading" color={ink}>{contrastRatio(ink, background).toLocaleString("es-ES", { maximumFractionDigits: 1 })}</T>
            <T variant="micro" color={ink}>{name}</T>
          </View>
        ))}
      </View>
    </Section>
  );
}

function Actions() {
  const [loading, setLoading] = useState(false), [liked, setLiked] = useState(false), [tags, setTags] = useState(["Fantasía", "Rol", "Ilustración"]), [chosen, setChosen] = useState("Todo");
  const save = () => {
    setLoading(true);
    setTimeout(() => {
      setLoading(false);
      toast.success("Cambios guardados");
    }, 1400);
  };
  return (
    <Section title="Acciones">
      <Card>
        <Button full size="lg" icon="sparkles" onPress={celebrate}>Celebrar</Button>
        <Line>
          <Button loading={loading} onPress={save}>Guardar</Button>
          <Button variant="glass" icon="share" onPress={() => toast.info("Enlace listo para compartir")}>Compartir</Button>
          <Button variant="ghost" onPress={() => toast.info("Omitido", { label: "Deshacer", run: () => toast.success("Recuperado") })}>Omitir</Button>
          <Button variant="danger" size="sm" icon="trash" onPress={() => void confirm({ title: "¿Borrar el borrador?", body: "No se puede recuperar después.", action: "Borrar", danger: true }).then((yes) => yes && toast.error("Borrador eliminado"))}>Borrar</Button>
          <Button size="sm" disabled>No disponible</Button>
        </Line>
        <Divider />
        <Line>
          <IconButton icon="heart" label={liked ? "Quitar me gusta" : "Me gusta"} selected={liked} filled={liked} onPress={() => setLiked(!liked)} />
          <IconButton icon="bell" label="Avisos" badge={7} onPress={() => toast.info("7 avisos sin leer")} />
          <IconButton icon="camera" label="Cámara" variant="glass" onPress={() => toast.info("Cámara")} />
          <IconButton icon="plus" label="Crear" variant="primary" size="lg" onPress={celebrate} />
        </Line>
        <Line>
          {["Todo", "Arte", "Historias"].map((name) => <Chip key={name} selected={chosen === name} onPress={() => setChosen(name)}>{name}</Chip>)}
          {tags.map((tag) => <Chip key={tag} icon="hash" onRemove={() => setTags(tags.filter((item) => item !== tag))}>{tag}</Chip>)}
        </Line>
      </Card>
    </Section>
  );
}

const views = [{ value: "cards", label: "Tarjetas", icon: "grid" }, { value: "list", label: "Lista", icon: "list" }, { value: "map", label: "Mapa", icon: "map" }] as const;
const days = ["Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado", "Domingo"].map((label) => ({ value: label, label }));
function Controls() {
  const [name, setName] = useState("Aria del Faro"), [story, setStory] = useState(""), [query, setQuery] = useState(""), [code, setCode] = useState("faro 7");
  const [view, setView] = useState<(typeof views)[number]["value"]>("cards"), [day, setDay] = useState("Lunes");
  const [quiet, setQuiet] = useState(true), [open, setOpen] = useState(false), [volume, setVolume] = useState(0.6), [age, setAge] = useState(16);
  return (
    <Section title="Controles">
      <Card>
        <SearchField value={query} onChangeText={setQuery} placeholder="Buscar en el laboratorio" />
        <Field label="Nombre" icon="user" value={name} onChangeText={setName} maxLength={24} counter hint="Así te verán en este Entorno" />
        <Field label="Código" icon="key" value={code} onChangeText={setCode} error={/\s/.test(code) ? "El código no puede llevar espacios" : undefined} />
        <Field label="Historia" multiline value={story} onChangeText={setStory} placeholder="Érase una vez…" maxLength={280} counter />
      </Card>
      <Card>
        <Segmented label="Vista" options={views} value={view} onChange={setView} />
        <Segmented label="Día" options={days} value={day} onChange={setDay} />
        <Slider label="Volumen" value={volume} onChange={setVolume} format={(value) => `${Math.round(value * 100)} %`} />
        <Slider label="Edad del personaje" value={age} min={1} max={120} step={1} onChange={setAge} format={(value) => `${value} años`} />
        <Row title="Silenciar por la noche" subtitle="De 23:00 a 8:00" icon="moon" right={<Switch label="Silenciar por la noche" value={quiet} onChange={setQuiet} />} />
        <Row title="Puertas abiertas" subtitle="Cualquiera puede entrar" icon="unlock" right={<Switch label="Puertas abiertas" value={open} onChange={setOpen} />} />
      </Card>
    </Section>
  );
}

const glassNames = { none: "Sólido", subtle: "Sutil", medium: "Medio", heavy: "Denso" } as const;
function Materials({ cover, spec }: { cover: string; spec: Parameters<typeof resolveGlowTheme>[0][number] }) {
  const theme = useTheme(), light = useSocialSelector((s) => s.mode);
  return (
    <Section title="Cristal y luz" subtitle="Los cuatro niveles sobre la misma imagen">
      <View style={{ borderRadius: theme.radius.lg, borderCurve: "continuous", overflow: "hidden", padding: 14, gap: 10 }}>
        <Picture source={cover} style={{ position: "absolute", inset: 0 }} />
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
          {glassLevels.map((glass) => (
            <View key={glass} style={{ flexGrow: 1, flexBasis: "44%" }}>
              <ThemeProvider theme={resolveGlowTheme([spec, { glass }], { light, reduceMotion: !theme.motion })}>
                <Glass overlay style={{ padding: 14, minHeight: 92, justifyContent: "flex-end" }}>
                  <T variant="subheading">{glassNames[glass]}</T>
                  <T variant="caption" tone="muted">Se lee encima de todo</T>
                </Glass>
              </ThemeProvider>
            </View>
          ))}
        </View>
      </View>
      <View style={{ flexDirection: "row", gap: 12 }}>
        <Glass glow={1} style={{ flex: 1, height: 112, alignItems: "center", justifyContent: "center" }}>
          <GlowEdge radius={theme.radius.lg} width={2} />
          <T variant="caption" align="center">Borde que fluye</T>
        </Glass>
        <Glass style={{ flex: 1, height: 112, alignItems: "center", justifyContent: "center" }}>
          <Halo size={190} />
          <Icon name="gem" size={30} color={theme.accentInk} />
          <T variant="caption">Halo que respira</T>
        </Glass>
      </View>
    </Section>
  );
}

const people = ["Aria", "Bruno", "Celia", "Dante", "Elia", "Fermín", "Gala"].map((name) => ({ id: name, name }));
function Identity({ cover }: { cover: string }) {
  const theme = useTheme();
  const [members, setMembers] = useState(1284), [experience, setExperience] = useState(0.62);
  return (
    <Section title="Identidad y progreso">
      <Card>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 18, padding: 4 }}>
          <Avatar name="Aria del Faro" picture={cover} size={84} ring="prism" presence="online" />
          <Avatar name="Bruno" size={56} ring="glow" presence="away" />
          <Avatar name="Celia" size={42} />
          <Avatar name="Dante" size={32} shape="circle" />
        </View>
        <Line>
          <LevelBadge reputation={2400} name="Farera" />
          <Badge icon="crown" color={theme.warning}>Fundadora</Badge>
          <Badge icon="shield">Guardia</Badge>
          <AvatarStack people={people} total={members} />
        </Line>
        <Divider label="Números que ruedan" />
        <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
          <View style={{ flex: 1 }}>
            <AnimatedNumber variant="display" value={members} />
            <T variant="caption" tone="muted">personas en el Entorno</T>
          </View>
          <IconButton icon="minus" label="Quitar 9" variant="glass" onPress={() => setMembers(Math.max(0, members - 9))} />
          <IconButton icon="plus" label="Sumar 37" variant="glass" onPress={() => { setMembers(members + 37); setExperience(experience >= 1 ? 0.1 : Math.min(1, experience + 0.13)); }} />
        </View>
        <Progress label="Experiencia" ratio={experience} height={9} />
      </Card>
    </Section>
  );
}

const nameNames = { plain: "Normal", gradient: "Degradado", neon: "Neón", holo: "Holograma", gold: "Oro", frost: "Escarcha", ember: "Brasa" } as const;
const frameNames = { none: "Ninguno", ring: "Aro", prism: "Prisma", orbit: "Órbita", flame: "Llama", petals: "Pétalos", circuit: "Circuito", laurel: "Laurel" } as const;
const auraNames = { none: "Ninguna", halo: "Halo", sparks: "Chispas", bubbles: "Burbujas", snow: "Nieve", petals: "Pétalos", storm: "Tormenta" } as const;
/** How a person looks to everyone, large and alive, and small and still as in a list. */
function Personal({ cover }: { cover: string }) {
  const theme = useTheme();
  const [aura, setAura] = useState<NonNullable<Cosmetics["aura"]>>("halo");
  const [frame, setFrame] = useState<NonNullable<Cosmetics["frame"]>>("prism");
  const [name, setName] = useState<NonNullable<Cosmetics["name"]>>("holo");
  return (
    <Section title="Estilo personal">
      <Card padded={false}>
        <View style={{ height: 230, alignItems: "center", justifyContent: "center", gap: 24 }}>
          <Aura kind={aura} />
          <Avatar name="Aria del Faro" picture={cover} size={96} frame={frame} />
          <MemberName name="Aria del Faro" look={name} variant="title" live />
        </View>
        <View style={{ paddingHorizontal: 16 }}>
          <PageTabs label="Aura" options={auras.map((value) => ({ value, label: auraNames[value] }))} value={aura} onChange={setAura} />
          <PageTabs label="Marco" options={avatarFrames.map((value) => ({ value, label: frameNames[value] }))} value={frame} onChange={setFrame} />
          <PageTabs label="Nombre" options={nameStyles.map((value) => ({ value, label: nameNames[value] }))} value={name} onChange={setName} />
        </View>
        <View style={{ padding: 16, gap: 16, borderTopWidth: 1, borderColor: theme.line }}>
          {nameStyles.map((look, index) => (
            <View key={look} style={{ flexDirection: "row", alignItems: "center", gap: 18 }}>
              <Avatar name={people[index].name} size={42} frame={avatarFrames[index + 1]} />
              <View style={{ flex: 1 }}>
                <MemberName name={`${people[index].name} de Nhur`} look={look} />
                <T variant="caption" tone="muted">{nameNames[look]} · {frameNames[avatarFrames[index + 1]]}</T>
              </View>
            </View>
          ))}
        </View>
      </Card>
    </Section>
  );
}

function Talk() {
  const theme = useTheme();
  const solid = theme.bubbleFill === "gradient" || theme.bubbleFill === "solid";
  return (
    <Section title="Conversación">
      <View style={{ gap: 5 }}>
        <Bubble mine={false} first last={false} style={{ alignSelf: "flex-start", maxWidth: "82%" }}><T variant="callout">¿Has visto la luz del faro esta noche?</T></Bubble>
        <Bubble mine={false} first={false} last style={{ alignSelf: "flex-start", maxWidth: "82%" }}><T variant="callout">Parpadeaba en verde.</T></Bubble>
        <Bubble mine first last style={{ alignSelf: "flex-end", maxWidth: "82%", marginTop: 6 }}><T variant="callout" tone={solid ? "onAccent" : "ink"}>Eso solo pasa cuando alguien vuelve del mar.</T></Bubble>
      </View>
    </Section>
  );
}

function Overlays() {
  const [open, setOpen] = useState<"none" | "auto" | "tall" | "menu">("none"), [nested, setNested] = useState(false), [note, setNote] = useState("");
  const close = () => setOpen("none");
  return (
    <Section title="Por encima">
      <Card>
        <Line>
          <Button variant="glass" size="sm" onPress={() => setOpen("auto")}>Hoja breve</Button>
          <Button variant="glass" size="sm" onPress={() => setOpen("tall")}>Hoja alta</Button>
          <Button variant="glass" size="sm" onPress={() => setOpen("menu")}>Menú</Button>
          <Button variant="glass" size="sm" onPress={() => toast.success("Todo en orden")}>Aviso</Button>
          <Button variant="glass" size="sm" onPress={() => toast.error("No hay conexión. Lo enviaremos en cuanto vuelva.")}>Error</Button>
        </Line>
      </Card>
      <Sheet open={open === "auto"} onClose={close} title="Hoja breve" subtitle="Arrástrala o pulsa fuera para cerrar" footer={<Button full onPress={() => setNested(true)}>Abrir otra encima</Button>}>
        <Field label="Nota" value={note} onChangeText={setNote} placeholder="El teclado no la tapa" />
        <Notice icon="layers">Las hojas se apilan y la de abajo se aleja.</Notice>
      </Sheet>
      <Sheet open={nested} onClose={() => setNested(false)} title="La segunda">
        <T tone="muted">Al cerrarla vuelves justo donde estabas.</T>
        <Button full variant="glass" onPress={() => setNested(false)}>Volver</Button>
      </Sheet>
      <Sheet open={open === "tall"} onClose={close} title="Hoja alta" subtitle="Desplázate; arriba del todo, el mismo gesto la baja" size="tall">
        {Array.from({ length: 24 }, (_, index) => <Row key={index} icon="scroll" title={`Página ${index + 1}`} subtitle="Cuaderno del faro" />)}
      </Sheet>
      <ActionSheet
        open={open === "menu"}
        onClose={close}
        title="Cuaderno del faro"
        actions={[
          { label: "Fijar", icon: "pin", onPress: () => toast.success("Fijado") },
          { label: "Copiar enlace", icon: "link", hint: "Solo para miembros", onPress: () => toast.success("Enlace copiado") },
          { label: "Eliminar", icon: "trash", danger: true, onPress: () => toast.error("Eliminado") },
        ]}
      />
    </Section>
  );
}

function States() {
  return (
    <Section title="Estados">
      <Notice>La reunión empieza a las ocho.</Notice>
      <Notice tone="success">Tu Máscara ya está en el Entorno.</Notice>
      <Notice tone="warning">Quedan dos invitaciones.</Notice>
      <Notice tone="danger">No se ha podido enviar.</Notice>
      <Card>
        <View style={{ flexDirection: "row", gap: 12, alignItems: "center" }}>
          <Skeleton width={46} height={46} radius={15} />
          <View style={{ flex: 1, gap: 8 }}>
            <Skeleton width="62%" />
            <Skeleton width="88%" height={12} />
          </View>
        </View>
      </Card>
      <Card><Empty icon="feather" title="Todavía no hay historias" body="Escribe la primera y dale voz a este lugar." action={{ children: "Empezar", icon: "plus", onPress: celebrate }} /></Card>
    </Section>
  );
}

const scenes = [["asset:dragon", "La cueva del norte"], ["asset:planet", "Órbita baja"], ["asset:valley", "El valle dormido"], ["asset:world", "Observatorio"]] as const;
function Scenes() {
  const theme = useTheme();
  return (
    <Section title="Escenas">
      <Carousel label="Escenas" itemWidth={236}>
        {scenes.map(([picture, name]) => (
          <View key={picture} style={{ width: 236, height: 150, borderRadius: theme.radius.lg, borderCurve: "continuous", overflow: "hidden", justifyContent: "flex-end" }}>
            <Picture source={picture} style={{ position: "absolute", inset: 0 }} />
            <Glass overlay radius={theme.radius.md} style={{ margin: 8, paddingHorizontal: 12, paddingVertical: 9 }}><T variant="label" numberOfLines={1}>{name}</T></Glass>
          </View>
        ))}
      </Carousel>
    </Section>
  );
}

export function Gallery({ cover, spec }: { cover: string; spec: Parameters<typeof resolveGlowTheme>[0][number] }) {
  return (
    <>
      <Letters />
      <Materials cover={cover} spec={spec} />
      <Actions />
      <Talk />
      <Scenes />
      <Personal cover={cover} />
      <Identity cover={cover} />
      <Controls />
      <Overlays />
      <States />
      <Contrast />
    </>
  );
}
