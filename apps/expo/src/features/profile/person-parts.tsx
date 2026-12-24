import { View } from "react-native";
import { availableMeasures, canReadFile, checkInStatus, levelName, levelProgress, localDay, type MemberView, type SpaceProfile, type SpaceRole } from "@nhur/domain";
import { accentPalette } from "@nhur/ui";
import { CommentThread } from "@/features/content/comments";
import { openModeration, openPersonFile } from "@/features/governance";
import { ReportSheet as SafetyReport } from "@/features/safety";
import { useAreaReady } from "@/features/social/areas";
import { useSocialActions, useSocialSelector } from "@/features/social/social-context";
import { useSpace } from "@/data/social/selectors";
import { Chip, confirm, Icon, Notice, Progress, T, toast, useTheme } from "@/ui";
import { openLink } from "./pins";
import { usePlaces } from "./profile-data";

export const staffLabels = { owner: "Propietario", admin: "Administración", moderator: "Moderación" } as const;
export const roleColor = (role: SpaceRole) => role.customColor ?? accentPalette[role.color].ink;

export const followersText = ({ followers }: MemberView) =>
  followers === undefined ? null : followers === 1 ? "1 seguidor" : `${followers.toLocaleString("es-ES")} seguidores`;
export function LinkList({ links }: { links: { label: string; url: string }[] }) {
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
      {links.map((link) => (
        <Chip key={link.url} icon="link" onPress={() => openLink(link.url)}>
          {link.label}
        </Chip>
      ))}
    </View>
  );
}

/** Level, way to the next one and the streak of a person inside one Space. */
export function LevelMeter({ spaceId, profile }: { spaceId: string; profile: SpaceProfile | undefined }) {
  const theme = useTheme();
  const space = useSpace(spaceId);
  const reputation = profile?.reputation ?? 0;
  const { level, to, ratio } = levelProgress(reputation);
  const { streak } = checkInStatus(profile, localDay(new Date()));
  const name = levelName(space, level);
  return (
    <View style={{ gap: 8 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
        <T variant="subheading" style={{ flex: 1 }} numberOfLines={1}>{name ? `Nivel ${level} · ${name}` : `${reputation} de reputación`}</T>
        <View accessible accessibilityLabel={`Racha de ${streak} días`} style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
          <Icon name="flame" size={17} color={streak ? theme.warning : theme.inkFaint} filled={streak > 0} />
          <T variant="label" tone={streak ? "warning" : "faint"}>{streak}</T>
        </View>
      </View>
      <Progress ratio={ratio} label="Progreso hacia el siguiente nivel" />
      <T variant="caption" tone="faint">
        {ratio < 1 ? `${reputation.toLocaleString("es-ES")} / ${to.toLocaleString("es-ES")} de reputación` : "Nivel máximo"}
      </T>
    </View>
  );
}

/** Wall of a person. In a preview it can be read, but nothing answers. The global one is for whoever shares a Space with them. */
export function Wall({ userId, spaceId, own, still = false }: { userId: string; spaceId?: string | null; own: boolean; still?: boolean }) {
  const places = usePlaces(userId), memberships = useSocialSelector((s) => s.memberships);
  if (!own && !spaceId && !places.some(({ space }) => memberships.includes(space.id)))
    return <Notice>Este muro es para quien comparte un Entorno con esa persona.</Notice>;
  return (
    <View pointerEvents={still ? "none" : "auto"}>
      <CommentThread target="profile" targetId={userId} spaceId={spaceId ?? null} title={own ? "Tu muro" : "Muro"} docked={still} />
    </View>
  );
}

export function useFollow(userId: string, name: string) {
  const following = useSocialSelector((s) => !!s.follows?.includes(userId));
  const { mutate } = useSocialActions();
  const toggle = async () => {
    const result = await mutate({ type: "follow", userId, on: !following });
    if (!result.ok) toast.error(result.error.message);
    else if (!following) toast.success(`Ahora sigues a ${name}.`);
  };
  return { following, toggle };
}

export function useBlock(userId: string, name: string) {
  const { mutate } = useSocialActions();
  return async () => {
    const accepted = await confirm({
      title: `¿Bloquear a ${name}?`,
      body: "Dejarás de ver lo que publica y no podrá escribirte.",
      action: "Bloquear",
      danger: true,
    });
    if (!accepted) return false;
    const result = await mutate({ type: "block", userId, name: name.slice(0, 40) });
    if (result.ok) toast.success("Cuenta bloqueada.");
    else toast.error(result.error.message);
    return result.ok;
  };
}

export function ReportSheet({ open, onClose, userId, spaceId, name }: { open: boolean; onClose: () => void; userId: string; spaceId?: string | null; name: string }) {
  return <SafetyReport key={userId} target={{ kind: "person", id: userId, spaceId, name }} open={open} onClose={onClose} />;
}

/** What the team of this Space can do about this person: a measure, and their file. */
export function useTeamActions(userId: string, spaceId?: string | null) {
  const governed = useAreaReady("governance");
  const can = useSocialSelector((s) => {
    const space = governed ? s.spaces.find((item) => item.id === spaceId) : undefined;
    return { measure: !!space && availableMeasures(s, space, userId).length > 0, file: !!space && canReadFile(s, space, userId) };
  });
  return {
    measure: can.measure ? () => openModeration({ spaceId: spaceId!, userId }) : null,
    file: can.file ? () => openPersonFile(spaceId!, userId) : null,
  };
}
