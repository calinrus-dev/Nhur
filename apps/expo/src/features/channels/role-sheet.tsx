import { View } from "react-native";
import { memberRank, powerGroups, roleTier, type SocialSpace, type SpaceRole } from "@nhur/domain";
import { useSpacePresence } from "@/data/realtime";
import { openMemberSheet } from "@/features/profile/member-sheet";
import { Button, Icon, MemberAvatar, Row, Section, Sheet, T, useTheme } from "@/ui";
import { RoleHero, staffRoles } from "./role-crest";
import { useSpacePeople } from "./use-people";

const standings = ["Rol de la comunidad", "Rol veterano", "Rol destacado", "Rol de confianza"] as const;
const staffLines: Record<string, string> = {
  owner: "Lleva este Entorno y puede hacerlo todo",
  admin: "Puede hacerlo todo, salvo cambiar de propietario",
  moderator: "Cuida la convivencia",
};
const staffPowers: Record<string, string[]> = {
  owner: ["Todos los permisos del Entorno"],
  admin: ["Todos los permisos del Entorno"],
  moderator: ["Entrar en los privados", "Revisar y ocultar Entradas", "Retirar mensajes", "Silenciar", "Ocultar perfiles", "Destacar en Global"],
};
export const isStaffRole = (role: SpaceRole) => Object.hasOwn(staffRoles, role.id);

/** People with a role or with a place in the team. */
export function holdersOf(space: SocialSpace, role: SpaceRole): string[] {
  if (role.id === "owner") return space.ownerId ? [space.ownerId] : [];
  if (role.id === "admin") return space.admins ?? [];
  if (role.id === "moderator") return space.moderators ?? [];
  return role.memberIds;
}

/** What a role is, what it can do and who has it. */
export function RoleSheet({ space, role, onClose, onEdit }: { space: SocialSpace; role: SpaceRole | null; onClose: () => void; onEdit?: () => void }) {
  return (
    <Sheet open={!!role} onClose={onClose} title="Rol" subtitle={space.name} size="tall" footer={onEdit && <Button full variant="glass" icon="edit" onPress={onEdit}>Editar rol</Button>}>
      {role && <RoleDetail space={space} role={role} onClose={onClose} />}
    </Sheet>
  );
}
function RoleDetail({ space, role, onClose }: { space: SocialSpace; role: SpaceRole; onClose: () => void }) {
  const theme = useTheme(), presence = useSpacePresence(space.id);
  const ids = holdersOf(space, role);
  const holders = useSpacePeople(space.id)
    .filter((person) => ids.includes(person.userId))
    .sort((a, b) => Number(!!presence[b.userId]) - Number(!!presence[a.userId]) || memberRank(space, b.userId) - memberRank(space, a.userId));
  const staff = isStaffRole(role);
  const powers = staff ? staffPowers[role.id] : powerGroups.flatMap((group) => group.powers).filter((power) => role.permissions?.includes(power.id)).map((power) => power.name);
  return (
    <>
      <RoleHero role={role} line={staff ? staffLines[role.id] : standings[roleTier(role)]} />
      <Section title="Qué puede hacer">
        {powers.length ? (
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
            {powers.map((power) => (
              <View key={power} style={{ flexDirection: "row", alignItems: "center", gap: 7, minHeight: 34, paddingHorizontal: 12, borderRadius: theme.radius.sm, backgroundColor: theme.fill }}>
                <Icon name="check" size={15} color={theme.success} strokeWidth={2.6} />
                <T variant="caption" weight="medium">{power}</T>
              </View>
            ))}
          </View>
        ) : (
          <T variant="callout" tone="muted">Es un distintivo: da color, escudo y acceso a los Canales que lo pidan.</T>
        )}
      </Section>
      <Section title={ids.length === 1 ? "Lo tiene 1 persona" : `Lo tienen ${ids.length} personas`}>
        {holders.length ? (
          <View style={{ marginHorizontal: -8 }}>
            {holders.map((person) => (
              <Row
                key={person.userId}
                title={person.own ? `${person.name} (tú)` : person.name}
                subtitle={presence[person.userId] ? "En línea" : undefined}
                left={<MemberAvatar userId={person.userId} spaceId={space.id} name={person.name} size={40} presence={presence[person.userId]} />}
                onPress={() => {
                  onClose();
                  openMemberSheet(person.userId, space.id);
                }}
              />
            ))}
          </View>
        ) : (
          <T variant="callout" tone="muted">Todavía no lo lleva nadie.</T>
        )}
      </Section>
    </>
  );
}
