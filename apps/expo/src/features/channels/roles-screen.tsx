import { useState } from "react";
import { View } from "react-native";
import { useLocalSearchParams } from "expo-router";
import { randomUUID } from "expo-crypto";
import { canOpenSpace, hasSpacePermission, memberRank, type MemberView, type SocialSpace, type SpaceRole } from "@nhur/domain";
import { useOwnerId, useSpace } from "@/data/social/selectors";
import { Unavailable } from "@/features/safety";
import { useSocialActions, useSocialSelector } from "@/features/social/social-context";
import { AvatarStack, Badge, Button, Empty, IconButton, Press, routes, Screen, ScreenHeader, Section, T, toast, useTheme } from "@/ui";
import { RoleCrest, roleInk, staffRoles } from "./role-crest";
import { RoleEditor } from "./role-editor";
import { holdersOf, isStaffRole, RoleSheet } from "./role-sheet";
import { useSpacePeople } from "./use-people";

export function RolesScreen() {
  const { space: spaceId = "" } = useLocalSearchParams<{ space?: string }>();
  const found = useSpace(spaceId);
  const space = useSocialSelector((s) => !!found && canOpenSpace(s, found)) ? found : undefined;
  return (
    <Screen title="Roles" spaceId={spaceId} header={<ScreenHeader title="Roles" subtitle={space?.name} fallback={space ? routes.space(spaceId) : undefined} />}>
      {space ? (
        <RoleList space={space} />
      ) : (
        <Unavailable target={{ kind: "space", id: spaceId }}>
          <Empty icon="shield" title="Entorno no disponible" body="Puede que ya no tengas acceso." action={{ children: "Ver Entornos", href: routes.spaces() }} />
        </Unavailable>
      )}
    </Screen>
  );
}

function RoleList({ space }: { space: SocialSpace }) {
  const { mutate } = useSocialActions(), ownerId = useOwnerId();
  const canManage = useSocialSelector((s) => hasSpacePermission(s, space, "manage_roles"));
  const [viewing, setViewing] = useState<string | null>(null), [sorting, setSorting] = useState(false);
  // The editor keeps its role while its sheet leaves.
  const [target, setTarget] = useState<SpaceRole | null>(null), [open, setOpen] = useState(false);
  const rank = memberRank(space, ownerId);
  const roles = [...(space.presentation?.roles ?? [])].sort((a, b) => (b.rank ?? 10) - (a.rank ?? 10));
  const people = useSpacePeople(space.id);
  const editable = (role: SpaceRole) => canManage && !isStaffRole(role) && (role.rank ?? 10) < rank;
  const movable = roles.filter(editable);
  const team = [staffRoles.owner, staffRoles.admin, staffRoles.moderator].filter((role) => holdersOf(space, role).length > 0);
  const seen = [...team, ...roles].find((role) => role.id === viewing) ?? null;

  /** Keeps the set of positions and hands them out in the new order. */
  async function move(role: SpaceRole, direction: 1 | -1) {
    const next = [...movable];
    const index = next.findIndex((item) => item.id === role.id);
    next.splice(index + direction, 0, ...next.splice(index, 1));
    const ranks = movable.map((item) => item.rank ?? 10);
    for (let i = ranks.length - 2; i >= 0; i--) ranks[i] = Math.max(ranks[i], ranks[i + 1] + 1);
    for (const [position, item] of next.entries()) {
      if ((item.rank ?? 10) === ranks[position]) continue;
      const { memberIds: _members, ...rest } = item;
      const result = await mutate({ type: "role_save", spaceId: space.id, role: { ...rest, rank: ranks[position] } });
      if (!result.ok) return toast.error(result.error.message);
    }
  }
  function edit(role: SpaceRole) {
    setViewing(null);
    setTarget(role);
    setOpen(true);
  }
  const create = () =>
    edit({ id: randomUUID(), name: "", color: "violet", customColor: "#8B5CF6", background: "#22D3EE", glow: true, rank: Math.max(0, Math.min(10, rank - 1)), permissions: [], memberIds: [] });

  return (
    <>
      <Section title="Equipo">
        <View style={{ gap: 8 }}>{team.map((role) => <RoleRow key={role.id} people={people} ids={holdersOf(space, role)} role={role} onPress={() => setViewing(role.id)} />)}</View>
      </Section>
      <Section
        title="Roles del Entorno"
        subtitle={sorting ? "El de arriba manda más" : undefined}
        action={
          canManage && (
            <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
              {movable.length > 1 && <IconButton icon={sorting ? "check" : "sort"} label={sorting ? "Terminar de ordenar" : "Ordenar roles"} selected={sorting} onPress={() => setSorting(!sorting)} />}
              <Button size="sm" icon="plus" onPress={create}>Nuevo</Button>
            </View>
          )
        }
      >
        {roles.length ? (
          <View style={{ gap: 8 }}>
            {roles.map((role) => {
              const index = movable.findIndex((item) => item.id === role.id);
              return (
                <View key={role.id} style={{ flexDirection: "row", alignItems: "center", gap: 2 }}>
                  <View style={{ flex: 1, minWidth: 0 }}><RoleRow people={people} ids={role.memberIds} role={role} onPress={() => setViewing(role.id)} /></View>
                  {sorting && (index >= 0 ? (
                    <>
                      <IconButton icon="up" label={`Subir ${role.name}`} disabled={index === 0} onPress={() => void move(role, -1)} />
                      <IconButton icon="down" label={`Bajar ${role.name}`} disabled={index === movable.length - 1} onPress={() => void move(role, 1)} />
                    </>
                  ) : (
                    <Badge icon="lock">Superior</Badge>
                  ))}
                </View>
              );
            })}
          </View>
        ) : (
          <Empty icon="shield" title="Sin roles propios" body="Crea roles para dar permisos, abrir Canales y distinguir a tu gente." action={canManage ? { children: "Crear rol", icon: "plus", onPress: create } : undefined} />
        )}
      </Section>
      <RoleSheet space={space} role={seen} onClose={() => setViewing(null)} onEdit={seen && editable(seen) ? () => edit(seen) : undefined} />
      {target && (
        <RoleEditor key={target.id} space={space} role={roles.find((role) => role.id === target.id) ?? target} saved={roles.some((role) => role.id === target.id)} open={open} onClose={() => setOpen(false)} onSaved={setTarget} />
      )}
    </>
  );
}

function RoleRow({ role, ids, people, onPress }: { role: SpaceRole; ids: string[]; people: MemberView[]; onPress: () => void }) {
  const theme = useTheme();
  const faces = people.filter((person) => ids.includes(person.userId)).slice(0, 3).map((person) => ({ id: person.userId, name: person.name, picture: person.avatar }));
  const holders = `${ids.length} ${ids.length === 1 ? "persona" : "personas"}`;
  return (
    <Press
      label={`${role.name}, ${holders}`}
      pressScale={0.985}
      onPress={onPress}
      style={{ flexDirection: "row", alignItems: "center", gap: 13, minHeight: 68, paddingVertical: 10, paddingHorizontal: 12, borderRadius: theme.radius.md, borderCurve: "continuous", backgroundColor: theme.surface, borderWidth: 1, borderColor: theme.line }}
    >
      <RoleCrest role={role} size={46} />
      <View style={{ flex: 1, minWidth: 0, gap: 1 }}>
        <T variant="subheading" color={roleInk(theme, role)} numberOfLines={1}>{role.name}</T>
        <T variant="caption" tone="muted">{holders}</T>
      </View>
      <AvatarStack people={faces} size={26} />
    </Press>
  );
}
