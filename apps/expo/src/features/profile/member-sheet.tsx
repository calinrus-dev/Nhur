import { useState } from "react";
import { StyleSheet, View } from "react-native";
import type { Href } from "expo-router";
import { useRouter } from "@/hooks/use-router";
import { create } from "zustand";
import { useSocialSelector } from "@/features/social/social-context";
import { useMember, useOwnerId, useSpace } from "@/data/social/selectors";
import { RoleName, topRole } from "@/features/channels/role-crest";
import { Avatar, Button, IconButton, Picture, Press, routes, Row, ScrollRow, Sheet, spaceCover, T, ThemeScope, useTheme } from "@/ui";
import { InCommon } from "./in-common";
import { InviteTo, useInvitableSpaces } from "./invite-to";
import { AuraLayer, DressedAvatar } from "./look";
import { followersText, LevelMeter, ReportSheet, useBlock, useFollow, useTeamActions } from "./person-parts";
import { useAbout, useEntriesOf, useMasksOf, usePlaces } from "./profile-data";
import { PersonBadges, StatusPill } from "./profile-hero";
import { usePinHost } from "./use-identity";

const useMemberSheet = create<{ userId: string | null; spaceId: string | null; open: boolean }>(() => ({ userId: null, spaceId: null, open: false }));
/** Opens the quick card of a person over any screen. */
export const openMemberSheet = (userId: string, spaceId?: string | null) =>
  useMemberSheet.setState({ userId, spaceId: spaceId ?? null, open: true });
const close = () => useMemberSheet.setState({ open: false });

const COVER = 116;
function MemberCard({ userId, spaceId, onReport, onInvite }: { userId: string; spaceId: string | null; onReport: () => void; onInvite: () => void }) {
  const theme = useTheme(), router = useRouter();
  const own = userId === useOwnerId();
  const member = useMember(userId, spaceId), space = useSpace(spaceId);
  const { card, bio } = useAbout(userId, spaceId);
  const places = usePlaces(userId), masks = useMasksOf(userId, spaceId, null), entries = useEntriesOf(userId, spaceId, null);
  const latest = useSocialSelector((s) => s.entries.find((entry) => entry.id === entries[0]));
  const blocked = useSocialSelector((s) => s.blocked.includes(userId));
  const invitable = useInvitableSpaces(userId), team = useTeamActions(userId, spaceId);
  const { following, toggle } = useFollow(userId, member.name);
  const block = useBlock(userId, member.name);
  const go = (href: Href) => {
    close();
    router.push(href);
  };
  const profile = own ? routes.profile(spaceId) : routes.member(userId, spaceId);
  const line = [card?.pronouns, space?.name, followersText(member)].filter(Boolean).join(" · ");
  return (
    <View style={{ gap: 13 }}>
      <Press label={`Ver el perfil de ${member.name}`} pressScale={0.985} onPress={() => go(profile)} style={{ marginTop: 4 }}>
        <View style={{ height: COVER, borderRadius: theme.radius.lg, borderCurve: "continuous", overflow: "hidden" }}>
          <Picture source={member.cover ?? (space ? spaceCover(space) : null)} style={StyleSheet.absoluteFill} />
          <AuraLayer aura={member.cosmetics?.aura} height={COVER} />
        </View>
        <View style={{ flexDirection: "row", gap: 20, paddingLeft: 16, paddingRight: 4, marginTop: -40 }}>
          <DressedAvatar member={member} size={78} />
          <View style={{ flex: 1, minWidth: 0, paddingTop: 45, gap: 1 }}>
            <RoleName name={member.name} role={topRole(member)} look={member.cosmetics?.name} live variant="heading" weight="display" />
            {!!line && <T variant="caption" tone="muted" numberOfLines={1}>{line}</T>}
          </View>
        </View>
      </Press>
      <StatusPill status={card?.status} />
      {!!bio && !blocked && <T variant="callout" tone="muted" numberOfLines={2}>{bio}</T>}
      <PersonBadges member={member} spaceId={spaceId} places={places} />
      {own ? (
        <View style={{ flexDirection: "row", gap: 8 }}>
          <Button style={{ flex: 1 }} icon="user" onPress={() => go(profile)}>Tu perfil</Button>
          <Button style={{ flex: 1 }} icon="edit" variant="glass" onPress={() => go(routes.editProfile(spaceId))}>Editar</Button>
        </View>
      ) : !blocked && (
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          <Button style={{ flex: 1 }} icon="send" onPress={() => go(routes.chat(`dm:${userId}`))}>Mensaje</Button>
          <Button style={{ flex: 1 }} variant="glass" icon={following ? "userCheck" : "userPlus"} onPress={() => void toggle()}>{following ? "Siguiendo" : "Seguir"}</Button>
          {invitable.length > 0 && <IconButton icon="ticket" label="Invitar a un Entorno" variant="glass" onPress={onInvite} />}
        </View>
      )}
      {!own && !blocked && (
        <InCommon places={places} onPress={() => go(routes.member(userId, spaceId, "places"))} />
      )}
      {!blocked && (masks.length > 0 || !!latest) && (
        <View style={{ gap: 8 }}>
          <T variant="label" weight="semibold">{space ? `En ${space.name}` : "Lo que hace aquí"}</T>
          {masks.length > 0 && (
            <ScrollRow label={`Máscaras de ${member.name}`} gap={12} bleed={20}>
              {masks.map((mask) => (
                <Press key={mask.id} label={`Máscara ${mask.name}`} onPress={() => go(routes.mask(mask.id))} style={{ width: 66, alignItems: "center", gap: 5 }}>
                  <Avatar name={mask.name} picture={mask.avatar} color={mask.color} size={54} />
                  <T variant="micro" tone="muted" numberOfLines={1}>{mask.name}</T>
                </Press>
              ))}
            </ScrollRow>
          )}
          {latest && (
            <View style={{ marginHorizontal: -12 }}>
              <Row title={latest.title} subtitle={own ? "Tu última Entrada" : "Su última Entrada"} icon="feather" onPress={() => go(routes.entry(latest.id))} />
            </View>
          )}
        </View>
      )}
      {spaceId && !blocked && <LevelMeter spaceId={spaceId} profile={places.find((place) => place.space.id === spaceId)?.profile} />}
      {!own && (
        <View style={{ flexDirection: "row", justifyContent: "center", gap: 4 }}>
          <Button size="sm" variant="ghost" onPress={() => go(profile)}>Ver perfil</Button>
          {team.measure && <IconButton size="sm" icon="gavel" label="Tomar una medida" color={theme.inkMuted} onPress={() => { close(); team.measure!(); }} />}
          <IconButton size="sm" icon="flag" label="Denunciar" color={theme.inkMuted} onPress={onReport} />
          {!blocked && <IconButton size="sm" icon="ban" label="Bloquear" color={theme.inkMuted} onPress={() => void block().then((done) => done && close())} />}
        </View>
      )}
    </View>
  );
}

/** Mounted once in the root layout. */
export function MemberSheetHost() {
  const { userId, spaceId, open } = useMemberSheet();
  const [after, setAfter] = useState<"report" | "invite" | null>(null);
  usePinHost();
  const name = useMember(userId ?? "", spaceId).name;
  const { theme } = useAbout(userId ?? "", spaceId);
  if (!userId) return null;
  return (
    <>
      <Sheet open={open} onClose={close}>
        <ThemeScope spaceId={spaceId} override={theme}>
          <MemberCard
            userId={userId}
            spaceId={spaceId}
            onReport={() => {
              close();
              setAfter("report");
            }}
            onInvite={() => {
              close();
              setAfter("invite");
            }}
          />
        </ThemeScope>
      </Sheet>
      <InviteTo key={userId} userId={userId} name={name} open={after === "invite"} onClose={() => setAfter(null)} />
      <ReportSheet open={after === "report"} onClose={() => setAfter(null)} userId={userId} spaceId={spaceId} name={name} />
    </>
  );
}
