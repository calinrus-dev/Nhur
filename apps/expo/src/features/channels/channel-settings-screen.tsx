import { useState } from "react";
import { View } from "react-native";
import { useLocalSearchParams } from "expo-router";
import { useRouter } from "@/hooks/use-router";
import { randomUUID } from "expo-crypto";
import {
  backdropKinds,
  bubbleFills,
  bubbleShapes,
  canCreateChannel,
  compareChannels,
  defaultChannelFeatures,
  hasSpacePermission,
  normalizeChannel,
  slowModeSteps,
  spaceChannelGroups,
  spaceRating,
  type BackdropKind,
  type BubbleFill,
  type BubbleShape,
  type ChannelKind,
  type ChannelPatch,
  type ChannelRoleAccess,
  type SocialChannel,
  type SocialSpace,
  type ThemeSpec,
} from "@nhur/domain";
import { useSpace } from "@/data/social/selectors";
import { RatingField, useRating } from "@/features/safety";
import { useAreaReady } from "@/features/social/areas";
import { useSocialActions, useSocialSelector } from "@/features/social/social-context";
import {
  accentGradient,
  Button,
  Chip,
  ColorPicker,
  confirm,
  Divider,
  Empty,
  Field,
  Glass,
  Icon,
  IconButton,
  Notice,
  Row,
  routes,
  Screen,
  ScreenHeader,
  Section,
  Segmented,
  Switch,
  T,
  ThemeScope,
  toast,
  useTheme,
} from "@/ui";
import { channelIcon, channelIconChoices, kindInfo, slowModeLabel } from "./channel-kinds";
import { RoleCrest } from "./role-crest";

const backdropLabels: Record<BackdropKind, string> = {
  aurora: "Aurora", nebula: "Nebulosa", stars: "Estrellas", rain: "Lluvia", embers: "Ascuas",
  petals: "Pétalos", snow: "Nieve", grid: "Rejilla", waves: "Olas", plain: "Liso",
};
const shapeLabels: Record<BubbleShape, string> = { soft: "Suave", tail: "Con pico", pill: "Píldora", square: "Cuadrada", cut: "Cortada" };
const fillLabels: Record<BubbleFill, string> = { gradient: "Degradado", glass: "Cristal", solid: "Color", outline: "Contorno", neon: "Neón" };
type Access = "open" | "invite" | "role";

export function ChannelSettingsScreen() {
  const { space: spaceId = "", channel: channelId } = useLocalSearchParams<{ space?: string; channel?: string }>();
  const space = useSpace(spaceId);
  const channel = useSocialSelector((s) => s.channels.find((item) => item.id === channelId && item.spaceId === spaceId));
  const canManage = useSocialSelector((s) => {
    const found = s.spaces.find((item) => item.id === spaceId);
    return !!found && hasSpacePermission(s, found, "manage_channels");
  });
  const title = channelId ? "Ajustes del Canal" : "Nuevo Canal";
  if (space && canManage && (!channelId || channel))
    return <ChannelForm key={channel?.id ?? "new"} space={space} channel={channel} title={title} />;
  return (
    <Screen title={title} spaceId={spaceId} header={<ScreenHeader title={title} fallback={space ? routes.channels(spaceId) : undefined} />}>
      {space && !canManage ? (
        <Empty icon="lock" title="Sin permiso" body="Solo quien gestiona los Canales puede cambiar estos ajustes." />
      ) : (
        <Empty icon="hash" title="Canal no disponible" body="Puede que se haya retirado o que ya no tengas acceso." action={{ children: "Ver Entornos", href: routes.spaces() }} />
      )}
    </Screen>
  );
}

function initialDraft(channel: SocialChannel | undefined) {
  const current = normalizeChannel(channel ?? { id: "", spaceId: "", name: "", description: "" });
  const accent = current.theme?.accent ?? current.customColor;
  return {
    name: current.name,
    kind: current.kind,
    icon: current.icon ?? "",
    topic: current.topic || current.description,
    rules: current.rules,
    groupId: current.groupId,
    access: (current.roleAccess.length ? "role" : current.access) as Access,
    everyoneReads: current.access === "open",
    roleAccess: current.roleAccess,
    slowMode: current.slowMode,
    rating: current.rating,
    features: channel ? current.features : kindInfo.text.features,
    theme: (current.theme ?? (accent ? { accent } : {})) as ThemeSpec,
  };
}

function ChannelForm({ space, channel, title }: { space: SocialSpace; channel?: SocialChannel; title: string }) {
  const router = useRouter();
  const { mutate } = useSocialActions();
  const groups = useSocialSelector((s) => spaceChannelGroups(s, space.id));
  const nextPosition = useSocialSelector(
    (s) => Math.max(-1, ...s.channels.filter((item) => item.spaceId === space.id).sort(compareChannels).map((item) => item.position ?? 0)) + 1,
  );
  const canCreate = useSocialSelector((s) => canCreateChannel(s, space));
  const canArchive = useSocialSelector((s) => hasSpacePermission(s, space, "delete_channels"));
  const floor = useRating((s) => spaceRating(s, space.id)), canRate = useAreaReady("age");
  const [draft, setDraft] = useState(() => initialDraft(channel));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const set = (change: Partial<typeof draft>) => {
    setError("");
    setDraft((current) => ({ ...current, ...change }));
  };
  const setTheme = (change: ThemeSpec) =>
    set({ theme: Object.fromEntries(Object.entries({ ...draft.theme, ...change }).filter(([, value]) => value !== undefined)) });
  const roles = [...(space.presentation?.roles ?? [])].sort((a, b) => (b.rank ?? 10) - (a.rank ?? 10));

  const chooseKind = (kind: ChannelKind) =>
    set(channel ? { kind } : { kind, features: kindInfo[kind].features, slowMode: kindInfo[kind].slowMode });

  function setRole(roleId: string, right: "read" | "write", value: boolean) {
    const current = draft.roleAccess.find((access) => access.roleId === roleId) ?? { roleId, read: false, write: false };
    const next: ChannelRoleAccess = { ...current, [right]: value };
    if (right === "write" && value) next.read = true;
    if (right === "read" && !value) next.write = false;
    const others = draft.roleAccess.filter((access) => access.roleId !== roleId);
    set({ roleAccess: next.read || next.write ? [...others, next] : others });
  }

  async function save() {
    const name = draft.name.trim();
    if (!name) return setError("Ponle un nombre al Canal.");
    if (draft.access === "role" && !draft.roleAccess.length) return setError("Elige al menos un rol en el apartado de acceso.");
    const patch: ChannelPatch = {
      name,
      description: draft.topic.trim(),
      topic: draft.topic.trim(),
      rules: draft.rules.trim(),
      kind: draft.kind,
      icon: draft.icon,
      groupId: draft.groupId,
      access: draft.access === "invite" || (draft.access === "role" && !draft.everyoneReads) ? "invite" : "open",
      roleAccess: draft.access === "role" ? draft.roleAccess : [],
      slowMode: draft.slowMode,
      features: { ...defaultChannelFeatures, ...draft.features },
      theme: draft.theme,
      // JSON drops what is undefined, so being for everyone says so with a value.
      ...(canRate && (draft.rating || channel?.rating) ? { rating: draft.rating ?? { age: 0, reasons: [] } } : {}),
    };
    setSaving(true);
    let id = channel?.id;
    if (!id) {
      id = randomUUID();
      const created = await mutate({ type: "create_channel", channel: { id, spaceId: space.id, name, description: draft.topic.trim() } });
      if (!created.ok) {
        setSaving(false);
        return setError(created.error.message);
      }
      patch.position = nextPosition;
    }
    const result = await mutate({ type: "channel_update", channelId: id, patch });
    setSaving(false);
    if (!result.ok) {
      setError(result.error.message);
      // The Channel already exists: keep editing that one instead of creating a second.
      if (!channel) router.replace(routes.channelSettings(space.id, id));
      return toast.error(result.error.message);
    }
    toast.success(channel ? "Canal actualizado" : "Canal creado");
    if (router.canGoBack()) router.back();
    else router.replace(routes.channels(space.id));
  }

  async function archive() {
    if (!channel) return;
    const archived = !channel.archivedAt;
    if (archived && !(await confirm({ title: `¿Archivar «${channel.name}»?`, body: "Deja de verse, conserva sus mensajes y puedes recuperarlo desde Organizar Canales.", action: "Archivar", danger: true }))) return;
    const result = await mutate({ type: "channel_archive", channelId: channel.id, archived, at: new Date().toISOString() });
    if (!result.ok) return toast.error(result.error.message);
    toast.success(archived ? "Canal archivado" : "Canal recuperado");
    if (archived) router.replace(routes.channels(space.id));
  }

  return (
    <Screen
      title={title}
      spaceId={space.id}
      header={<ScreenHeader title={title} subtitle={space.name} fallback={routes.channels(space.id)} />}
      footer={
        <Glass overlay radius={0} style={{ paddingHorizontal: 16, paddingVertical: 12, gap: 8 }}>
          {!!error && <T variant="caption" tone="danger" accessibilityLiveRegion="polite">{error}</T>}
          <Button full size="lg" loading={saving} disabled={!channel && !canCreate} onPress={() => void save()}>
            {channel ? "Guardar cambios" : "Crear Canal"}
          </Button>
        </Glass>
      }
    >
      {!channel && !canCreate && <Notice tone="warning">De momento solo la cuenta propietaria puede crear Canales en este Entorno.</Notice>}
      <ThemeScope spaceId={space.id} override={draft.theme}>
        <Preview name={draft.name} topic={draft.topic} icon={channelIcon({ id: "", spaceId: space.id, name: "", description: "", kind: draft.kind, icon: draft.icon })} />
      </ThemeScope>

      <Section title="Tipo">
        <Glass style={{ padding: 6 }}>
          {(Object.keys(kindInfo) as ChannelKind[]).map((kind) => (
            <Row
              key={kind}
              title={kindInfo[kind].label}
              subtitle={kindInfo[kind].explanation}
              icon={kindInfo[kind].icon}
              selected={draft.kind === kind}
              right={draft.kind === kind ? <Icon name="check" size={18} /> : null}
              onPress={() => chooseKind(kind)}
            />
          ))}
        </Glass>
        <Notice>{`Recomendado: ${kindInfo[draft.kind].advice}`}</Notice>
        {!!channel && (
          <Button variant="ghost" size="sm" icon="wand" onPress={() => { set({ features: kindInfo[draft.kind].features, slowMode: kindInfo[draft.kind].slowMode }); toast.info("Ajustes recomendados aplicados. Guarda para confirmarlos."); }}>
            Usar ajustes recomendados
          </Button>
        )}
      </Section>

      <Section title="Presentación">
        <Field label="Nombre" value={draft.name} onChangeText={(name) => set({ name })} maxLength={60} counter />
        <Field label="Tema" hint="Aparece bajo el nombre del Canal." value={draft.topic} onChangeText={(topic) => set({ topic })} maxLength={240} counter />
        <Field label="Normas" value={draft.rules} onChangeText={(rules) => set({ rules })} maxLength={2000} multiline counter />
        <T variant="label" tone="muted">Icono</T>
        <View accessibilityRole="radiogroup" style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
          <Chip selected={!draft.icon} onPress={() => set({ icon: "" })}>El del tipo</Chip>
          {channelIconChoices.map((icon, index) => (
            <IconButton
              key={icon}
              icon={icon}
              label={`Icono ${index + 1} de ${channelIconChoices.length}`}
              selected={draft.icon === icon}
              variant={draft.icon === icon ? "primary" : "plain"}
              onPress={() => set({ icon })}
            />
          ))}
        </View>
        <T variant="label" tone="muted">Grupo</T>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
          <Chip selected={!groups.some((group) => group.id === draft.groupId)} onPress={() => set({ groupId: null })}>Sin grupo</Chip>
          {groups.map((group) => (
            <Chip key={group.id} selected={draft.groupId === group.id} onPress={() => set({ groupId: group.id })}>{group.name}</Chip>
          ))}
        </View>
      </Section>

      <Section title="Acceso">
        <Segmented
          label="Quién puede entrar"
          value={draft.access}
          onChange={(access) => set({ access })}
          options={[
            { value: "open", label: "Abierto", icon: "global" },
            { value: "invite", label: "Invitación", icon: "lock" },
            { value: "role", label: "Por rol", icon: "shield" },
          ]}
        />
        <T variant="callout" tone="muted">
          {draft.access === "open"
            ? draft.kind === "announcements"
              ? "Todo el Entorno lee. Solo escribe el equipo."
              : "Todo el Entorno lee y escribe."
            : draft.access === "invite"
              ? "Solo entran el equipo y quienes tengan una invitación a este Canal."
              : "Cada rol lee o escribe según lo que marques. El equipo siempre puede."}
        </T>
        {draft.access === "role" &&
          (roles.length ? (
            <Glass style={{ padding: 6, gap: 4 }}>
              <Row title="Cualquiera puede leer" subtitle="Los roles solo deciden quién escribe." right={<Switch label="Cualquiera puede leer" value={draft.everyoneReads} onChange={(everyoneReads) => set({ everyoneReads })} />} />
              <Divider />
              {roles.map((role) => {
                const access = draft.roleAccess.find((item) => item.roleId === role.id);
                return (
                  <View key={role.id} style={{ flexDirection: "row", alignItems: "center", gap: 8, minHeight: 52, paddingHorizontal: 12 }}>
                    <RoleCrest role={role} size={26} />
                    <T variant="label" numberOfLines={1} style={{ flex: 1 }}>{role.name}</T>
                    {!draft.everyoneReads && (
                      <Chip selected={!!access?.read} onPress={() => setRole(role.id, "read", !access?.read)}>Lee</Chip>
                    )}
                    <Chip selected={!!access?.write} onPress={() => setRole(role.id, "write", !access?.write)}>Escribe</Chip>
                  </View>
                );
              })}
            </Glass>
          ) : (
            <Notice>Este Entorno todavía no tiene roles.</Notice>
          ))}
        {draft.access === "role" && !roles.length && (
          <Button variant="glass" icon="shield" href={routes.spaceRoles(space.id)}>Crear roles</Button>
        )}
        <RatingField title="Para quién es el Canal" value={draft.rating} floor={floor} onChange={(rating) => set({ rating })} />
      </Section>

      <Section title="Modo lento" subtitle="Espera entre mensajes de una misma persona">
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
          {slowModeSteps.map((seconds) => (
            <Chip key={seconds} selected={draft.slowMode === seconds} onPress={() => set({ slowMode: seconds })}>{slowModeLabel(seconds)}</Chip>
          ))}
        </View>
      </Section>

      <Section title="Funciones">
        <T variant="label" tone="muted">Máscaras</T>
        <Segmented
          label="Máscaras"
          value={draft.features.masks}
          onChange={(masks) => set({ features: { ...draft.features, masks } })}
          options={[{ value: "off", label: "No" }, { value: "optional", label: "Opcionales" }, { value: "required", label: "Obligatorias" }]}
        />
        <Glass style={{ padding: 6 }}>
          {([
            ["dice", "Dados", "dice", "Tiradas dentro del chat."],
            ["media", "Archivos", "attach", "Imágenes, audios y documentos."],
            ["links", "Enlaces", "link", "Direcciones web en los mensajes."],
            ["reactions", "Reacciones", "smile", "Responder con emojis."],
          ] as const).map(([key, label, icon, explanation]) => (
            <Row
              key={key}
              title={label}
              subtitle={explanation}
              icon={icon}
              right={<Switch label={label} value={draft.features[key]} onChange={(value) => set({ features: { ...draft.features, [key]: value } })} />}
            />
          ))}
        </Glass>
      </Section>

      <Section title="Aspecto" subtitle="Lo que no cambies se hereda del Entorno">
        <Row
          title="Color propio"
          icon="palette"
          right={<Switch label="Color propio" value={!!draft.theme.accent} onChange={(own) => setTheme({ accent: own ? "#8B5CF6" : undefined, accentAlt: undefined })} />}
        />
        {!!draft.theme.accent && <ColorPicker label="Color del Canal" value={draft.theme.accent} onChange={(accent) => setTheme({ accent, accentAlt: undefined })} />}
        <Choices label="Fondo" options={backdropKinds} names={backdropLabels} value={draft.theme.backdrop} onChange={(backdrop) => setTheme({ backdrop })} />
        <Choices label="Forma de la burbuja" options={bubbleShapes} names={shapeLabels} value={draft.theme.bubble} onChange={(bubble) => setTheme({ bubble })} />
        <Choices label="Relleno de la burbuja" options={bubbleFills} names={fillLabels} value={draft.theme.bubbleFill} onChange={(bubbleFill) => setTheme({ bubbleFill })} />
      </Section>

      {!!channel && canArchive && (
        <Button full variant={channel.archivedAt ? "glass" : "danger"} icon={channel.archivedAt ? "restore" : "archive"} onPress={() => void archive()}>
          {channel.archivedAt ? "Recuperar Canal" : "Archivar Canal"}
        </Button>
      )}
    </Screen>
  );
}

function Choices<V extends string>({ label, options, names, value, onChange }: { label: string; options: readonly V[]; names: Record<V, string>; value: V | undefined; onChange: (value: V | undefined) => void }) {
  return (
    <View style={{ gap: 8 }}>
      <T variant="label" tone="muted">{label}</T>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        <Chip selected={!value} onPress={() => onChange(undefined)}>Del Entorno</Chip>
        {options.map((option) => (
          <Chip key={option} selected={value === option} onPress={() => onChange(option)}>{names[option]}</Chip>
        ))}
      </View>
    </View>
  );
}

const bubbleRadius: Record<BubbleShape, number> = { soft: 18, tail: 18, pill: 26, square: 6, cut: 14 };
/** A small room with the colour, background and bubble this Channel will have. */
function Preview({ name, topic, icon }: { name: string; topic: string; icon: ReturnType<typeof channelIcon> }) {
  const theme = useTheme();
  const solidInk = theme.bubbleFill === "gradient" || theme.bubbleFill === "solid";
  const radius = bubbleRadius[theme.bubble];
  return (
    <View accessibilityLabel="Vista previa del Canal" style={{ borderRadius: theme.radius.lg, overflow: "hidden", backgroundColor: theme.canvas, borderWidth: 1, borderColor: theme.line, padding: 14, gap: 10 }}>
      <View style={{ position: "absolute", top: -60, right: -40, width: 180, height: 180, borderRadius: 90, backgroundColor: theme.wash, display: theme.backdrop.kind === "plain" ? "none" : "flex" }} />
      <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
        <Icon name={icon} size={22} color={theme.accentInk} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <T variant="subheading" numberOfLines={1}>{name || "Nombre del Canal"}</T>
          <T variant="caption" tone="muted" numberOfLines={1}>{topic || "Tema del Canal"}</T>
        </View>
        <T variant="micro" tone="faint">{backdropLabels[theme.backdrop.kind]}</T>
      </View>
      <View style={{ alignSelf: "flex-start", maxWidth: "80%", paddingHorizontal: 14, paddingVertical: 9, borderRadius: radius, borderBottomLeftRadius: theme.bubble === "tail" ? 4 : radius, backgroundColor: theme.raised }}>
        <T variant="callout">¿Quién se apunta hoy?</T>
      </View>
      <View
        style={[
          {
            alignSelf: "flex-end",
            maxWidth: "80%",
            paddingHorizontal: 14,
            paddingVertical: 9,
            borderRadius: radius,
            borderBottomRightRadius: theme.bubble === "tail" ? 4 : radius,
            borderTopRightRadius: theme.bubble === "cut" ? 2 : radius,
          },
          theme.bubbleFill === "gradient" && accentGradient(theme),
          theme.bubbleFill === "solid" && { backgroundColor: theme.accent },
          theme.bubbleFill === "glass" && { backgroundColor: theme.washStrong },
          theme.bubbleFill === "outline" && { borderWidth: 1.5, borderColor: theme.accent },
          theme.bubbleFill === "neon" && { borderWidth: 1.5, borderColor: theme.accent, boxShadow: `0 0 16px ${theme.washStrong}` },
        ]}
      >
        <T variant="callout" tone={solidInk ? "onAccent" : "ink"}>¡Yo! Dadme un minuto.</T>
      </View>
    </View>
  );
}
