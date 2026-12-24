import { useState } from "react";
import { View } from "react-native";
import { hasSpacePermission, roleLook, rolePermissions, roleShapes, type RoleShape, type SocialSpace, type SpaceRole } from "@nhur/domain";
import { GradientField } from "@/features/spaces/gradient-field";
import { useAreaReady } from "@/features/social/areas";
import { useSocialActions, useSocialSelector } from "@/features/social/social-context";
import { PowersField } from "@/features/governance";
import { Button, confirm, Field, IconButton, MemberAvatar, Notice, Press, Row, SearchField, Segmented, Sheet, Switch, T, toast, useTheme, type IconName } from "@/ui";
import { RoleBadge, roleColors, RoleCrest, RoleName } from "./role-crest";
import { useSpacePeople } from "./use-people";

const shapeNames: Record<RoleShape, string> = { shield: "Escudo", hexagon: "Hexágono", star: "Sol", gem: "Gema", round: "Moneda", banner: "Estandarte" };
const crestIcons: IconName[] = [
  "crown", "shield", "star", "sparkles", "gem", "trophy", "medal", "flame", "bolt", "heart", "key", "wand", "feather", "brush", "music",
  "headphones", "swords", "castle", "potion", "dice", "drama", "book", "leaf", "moon", "sun", "snow", "rocket", "ghost", "paw", "coins",
];
type Tab = "look" | "powers" | "people";

export function RoleEditor({ space, role, saved, open, onClose, onSaved }: { space: SocialSpace; role: SpaceRole; saved: boolean; open: boolean; onClose: () => void; onSaved: (role: SpaceRole) => void }) {
  const { mutate } = useSocialActions();
  const [draft, setDraft] = useState(role), [tab, setTab] = useState<Tab>("look");
  const [error, setError] = useState(""), [busy, setBusy] = useState(false);
  const set = (change: Partial<SpaceRole>) => {
    setError("");
    setDraft((current) => ({ ...current, ...change }));
  };
  async function save() {
    const { memberIds: _members, ...rest } = draft;
    setBusy(true);
    const result = await mutate({ type: "role_save", spaceId: space.id, role: { ...rest, name: draft.name.trim() } });
    setBusy(false);
    if (!result.ok) return setError(result.error.message);
    toast.success("Rol guardado");
    // A new role still needs people, so the editor goes straight to them.
    if (saved) return onClose();
    onSaved(draft);
    setTab("people");
  }
  return (
    <Sheet
      open={open}
      onClose={onClose}
      size="tall"
      title={saved ? "Editar rol" : "Nuevo rol"}
      footer={
        tab === "people" ? (
          <Button full onPress={onClose}>Listo</Button>
        ) : (
          <Button full loading={busy} disabled={!draft.name.trim()} onPress={() => void save()}>{saved ? "Guardar rol" : "Crear rol"}</Button>
        )
      }
    >
      <Sample role={draft} />
      <Segmented
        label="Qué editas"
        options={[{ value: "look", label: "Aspecto", icon: "palette" }, { value: "powers", label: "Permisos", icon: "key" }, ...(saved ? [{ value: "people", label: "Personas", icon: "users" } as const] : [])]}
        value={tab}
        onChange={setTab}
      />
      {!!error && <Notice tone="danger">{error}</Notice>}
      {tab === "look" && <Look draft={draft} set={set} />}
      {tab === "powers" && <Powers space={space} draft={draft} set={set} />}
      {tab === "people" && <People space={space} role={role} />}
      {tab === "look" && saved && <Remove space={space} role={role} onDone={onClose} />}
    </Sheet>
  );
}

/** The role as everyone will meet it: in the chat, next to a name. */
function Sample({ role }: { role: SpaceRole }) {
  const theme = useTheme();
  const shown = { ...role, name: role.name.trim() || "Nuevo rol" };
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 16, padding: 14, borderRadius: theme.radius.md, borderCurve: "continuous", backgroundColor: theme.surface, borderWidth: 1, borderColor: theme.line }}>
      <RoleCrest role={shown} size={64} />
      <View style={{ flex: 1, minWidth: 0, gap: 5 }}>
        <RoleName name="Así se verá un nombre" role={shown} variant="subheading" />
        <RoleBadge role={shown} />
        <T variant="caption" tone="muted" numberOfLines={1}>¡Hola! ¿Quién se apunta hoy?</T>
      </View>
    </View>
  );
}

interface PartProps { draft: SpaceRole; set: (change: Partial<SpaceRole>) => void }
function Look({ draft, set }: PartProps) {
  const theme = useTheme(), drawable = useAreaReady("roleLook");
  const [from, to] = roleColors(draft), look = roleLook(draft);
  return (
    <>
      <Field label="Nombre" value={draft.name} maxLength={40} counter placeholder="Mentoría, Guardia, Artista…" onChangeText={(name) => set({ name })} />
      {/* Where the server does not store them yet, it would refuse the whole role. */}
      {drawable && (
        <>
          <T variant="label" tone="muted">Forma</T>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
            {roleShapes.map((shape) => (
              <Press key={shape} label={`Forma: ${shapeNames[shape]}`} selected={look.shape === shape} haptic="select" onPress={() => set({ shape })} style={{ flexGrow: 1, flexBasis: "28%", alignItems: "center", gap: 6, paddingVertical: 10, borderRadius: theme.radius.md, borderWidth: 1.5, borderColor: look.shape === shape ? theme.accentInk : theme.line }}>
                <RoleCrest role={{ ...draft, shape, glow: false }} size={40} />
                <T variant="micro" tone={look.shape === shape ? "ink" : "muted"}>{shapeNames[shape]}</T>
              </Press>
            ))}
          </View>
          <T variant="label" tone="muted">Icono</T>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 4 }}>
            {crestIcons.map((icon) => <IconButton key={icon} icon={icon} label={`Icono ${icon}`} selected={look.icon === icon} onPress={() => set({ icon })} />)}
          </View>
        </>
      )}
      <T variant="label" tone="muted">Colores</T>
      <GradientField names={["Nombre", "Fondo"]} value={{ from, to }} onChange={(pair) => set({ customColor: pair.from, background: pair.to })} />
      <Row title="Luz propia" subtitle="El nombre y el escudo brillan." icon="sparkles" right={<Switch label="Luz propia" value={!!draft.glow} onChange={(glow) => set({ glow })} />} />
    </>
  );
}

function Powers({ space, draft, set }: PartProps & { space: SocialSpace }) {
  const granted = useSocialSelector((s) => rolePermissions.filter((id) => hasSpacePermission(s, space, id)));
  return <PowersField value={draft.permissions ?? []} granted={granted} onChange={(permissions) => set({ permissions })} />;
}

function People({ space, role }: { space: SocialSpace; role: SpaceRole }) {
  const { mutate } = useSocialActions();
  const [query, setQuery] = useState("");
  const needle = query.trim().toLowerCase();
  const found = useSpacePeople(space.id).filter((person) => person.name.toLowerCase().includes(needle));
  const holders = space.presentation?.roles.find((item) => item.id === role.id)?.memberIds ?? [];
  async function assign(userId: string, on: boolean) {
    const result = await mutate({ type: "role_assign", spaceId: space.id, roleId: role.id, userId, on });
    if (!result.ok) toast.error(result.error.message);
  }
  return (
    <>
      <SearchField value={query} onChangeText={setQuery} placeholder="Buscar personas" />
      <View style={{ marginHorizontal: -8 }}>
        {found.map((person) => (
          <Row
            key={person.userId}
            title={person.name}
            left={<MemberAvatar userId={person.userId} spaceId={space.id} name={person.name} size={36} />}
            right={<Switch label={`${person.name} tiene el rol`} value={holders.includes(person.userId)} onChange={(on) => void assign(person.userId, on)} />}
          />
        ))}
      </View>
      {!found.length && <T variant="callout" tone="muted">Nadie coincide.</T>}
    </>
  );
}

function Remove({ space, role, onDone }: { space: SocialSpace; role: SpaceRole; onDone: () => void }) {
  const { mutate } = useSocialActions();
  async function remove() {
    if (!(await confirm({ title: `¿Eliminar «${role.name}»?`, body: "Sus personas pierden los permisos y el acceso que daba a Canales.", action: "Eliminar rol", danger: true }))) return;
    const result = await mutate({ type: "role_remove", spaceId: space.id, roleId: role.id });
    if (!result.ok) return toast.error(result.error.message);
    onDone();
  }
  return <Button full variant="danger" icon="trash" onPress={() => void remove()}>Eliminar rol</Button>;
}
