import { useState, type ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { checkInStatus, levelName, localDay, type MemberView } from "@nhur/domain";
import { withAlpha } from "@nhur/ui";
import { useSpace } from "@/data/social/selectors";
import { RoleBadge, RoleName, staffRoles, topRole } from "@/features/channels/role-crest";
import { StreakFlame } from "@/features/rewards/flame";
import { daysText } from "@/features/rewards/streaks";
import { Badge, CoverHeader, Icon, LevelBadge, Press, spaceCover, T, useScreen, useTheme } from "@/ui";
import { AuraLayer, DressedAvatar } from "./look";
import { followersText } from "./person-parts";
import { titlesOf, useAbout, type Place } from "./profile-data";
import type { QuickField } from "./quick-edit";

/** Part of the cover that shows under the bars. */
const COVER = 138;
const AVATAR = 88;
/** Widest a profile gets. */
const COLUMN = 1080;

/** Role, plan, level and titles. In Global, the level of the Space where the person lives most. */
export function PersonBadges({ member, spaceId, places }: { member: MemberView; spaceId: string | null; places: Place[] }) {
  const space = useSpace(spaceId), theme = useTheme();
  const best = spaceId ? places.find((place) => place.space.id === spaceId) : places[0];
  const level = space ? levelName(space, member.level) : null;
  const { streak } = checkInStatus(best?.profile, localDay(new Date()));
  const titles = spaceId ? member.titles : titlesOf(places).slice(0, 3);
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
      {member.staff && <RoleBadge role={staffRoles[member.staff]} />}
      {member.role && <RoleBadge role={member.role} />}
      {level !== null && <LevelBadge reputation={member.reputation} name={level} />}
      {!spaceId && best?.profile && levelName(best.space, 1) !== null && <LevelBadge reputation={best.profile.reputation} name={best.space.name} />}
      {streak > 1 && (
        <View accessible accessibilityLabel={`Racha de ${daysText(streak)}`} style={{ flexDirection: "row", alignItems: "center", gap: 4, minHeight: 23, paddingLeft: 5, paddingRight: 9, borderRadius: 12, borderWidth: 1, borderColor: withAlpha(theme.warning, 0.4), backgroundColor: theme.raised }}>
          <StreakFlame days={streak} size={17} />
          <T variant="micro" weight="semibold">{daysText(streak)}</T>
        </View>
      )}
      {member.plan !== "free" && <Badge icon="sparkles">{member.plan === "glow_up" ? "Glow Up" : "Glow"}</Badge>}
      {titles.map((title) => <Badge key={title.text} color={title.color}>{title.text}</Badge>)}
    </View>
  );
}

export function StatusPill({ status, onPress }: { status: { emoji: string; text: string } | null | undefined; onPress?: () => void }) {
  const theme = useTheme();
  if (!status && !onPress) return null;
  const style = { flexDirection: "row", alignItems: "center", alignSelf: "flex-start", maxWidth: "100%", gap: 7, minHeight: 32, paddingHorizontal: 12, paddingVertical: 5, borderRadius: theme.radius.pill, backgroundColor: theme.raised, borderWidth: 1, borderColor: withAlpha(theme.accent, status ? 0.4 : 0.2) } as const;
  const content = status ? (
    <>
      {!!status.emoji && <T variant="callout">{status.emoji}</T>}
      {!!status.text && <T variant="caption" weight="medium" numberOfLines={1} style={{ flexShrink: 1 }}>{status.text}</T>}
    </>
  ) : (
    <>
      <Icon name="smile" size={15} />
      <T variant="caption" tone="muted">¿En qué andas?</T>
    </>
  );
  return onPress
    ? <Press label={status ? `Cambiar tu estado: ${status.text || status.emoji}` : "Poner un estado"} hitSlop={6} onPress={onPress} style={style}>{content}</Press>
    : <View style={style}>{content}</View>;
}

/** Two lines of biography. The rest opens in place. */
export function Bio({ text, onEdit }: { text: string; onEdit?: () => void }) {
  const [open, setOpen] = useState(false);
  const long = text.length > 96 || text.split("\n").length > 2;
  if (!text) return onEdit ? <Press label="Escribir tu biografía" hitSlop={6} onPress={onEdit} style={{ alignSelf: "flex-start" }}><T variant="callout" tone="muted">Cuenta algo de ti…</T></Press> : null;
  const words = <T variant="callout" selectable={!onEdit} numberOfLines={open || !long ? undefined : 2}>{text}</T>;
  return (
    <View style={{ gap: 2 }}>
      {onEdit ? <Press label="Editar tu biografía" pressScale={0.99} onPress={onEdit}>{words}</Press> : words}
      {long && (
        <Press haptic="select" hitSlop={10} expanded={open} onPress={() => setOpen(!open)} style={{ alignSelf: "flex-start" }}>
          <T variant="caption" weight="semibold" tone="accent">{open ? "Ver menos" : "Ver más"}</T>
        </Press>
      )}
    </View>
  );
}

/** Who someone is, in the first screen of a phone. With `onEdit`, each part is changed by touching it. */
export function ProfileHero({ member, spaceId, places, onEdit, children }: {
  member: MemberView;
  spaceId: string | null;
  places: Place[];
  onEdit?: (field: QuickField) => void;
  children: ReactNode;
}) {
  const { top, width } = useScreen(), theme = useTheme();
  // The cover reaches both sides of the window, and so does its light.
  const side = Math.min(0, (COLUMN - width) / 2);
  const space = useSpace(spaceId);
  const { card, bio } = useAbout(member.userId, spaceId);
  const height = top + COVER;
  const line = [card?.pronouns, space?.name, followersText(member)].filter(Boolean).join(" · ");
  const name = <RoleName name={member.name} role={topRole(member)} look={member.cosmetics?.name} live variant="title" weight="display" numberOfLines={2} />;
  const face = <DressedAvatar member={member} size={AVATAR} halo />;
  return (
    <>
      <CoverHeader picture={member.cover ?? (space ? spaceCover(space) : null)} height={height}>
        <View style={{ position: "absolute", left: side, right: side, bottom: 0, height }}>
          <AuraLayer aura={member.cosmetics?.aura} height={height} />
        </View>
        {onEdit && (
          <Press label="Cambiar portada" pressScale={1} onPress={() => onEdit("cover")} style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: COVER }}>
            <View style={{ position: "absolute", top: 10, right: 14, width: 32, height: 32, borderRadius: 16, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(0, 0, 0, 0.55)" }}>
              <Icon name="camera" size={16} color="#FFFFFF" />
            </View>
          </Press>
        )}
        <View pointerEvents="box-none" style={{ flexDirection: "row", alignItems: "flex-end", gap: 22, paddingLeft: 10 }}>
          {onEdit ? <Press label="Cambiar retrato" onPress={() => onEdit("photo")}>{face}</Press> : face}
          <View pointerEvents="box-none" style={{ flex: 1, minWidth: 0, gap: 2 }}>
            {onEdit ? (
              <Press label={`Cambiar tu nombre: ${member.name}`} pressScale={0.98} onPress={() => onEdit("name")} style={{ alignSelf: "flex-start", maxWidth: "100%" }}>{name}</Press>
            ) : name}
            {!!line && <T variant="caption" tone="muted" numberOfLines={2}>{line}</T>}
          </View>
        </View>
      </CoverHeader>
      <View style={{ gap: 11, marginTop: -2 }}>
        <StatusPill status={card?.status} onPress={onEdit && (() => onEdit("status"))} />
        <Bio key={bio} text={bio} onEdit={onEdit && (() => onEdit("bio"))} />
        <PersonBadges member={member} spaceId={spaceId} places={places} />
        {children}
      </View>
      <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: theme.lineStrong }} />
    </>
  );
}
