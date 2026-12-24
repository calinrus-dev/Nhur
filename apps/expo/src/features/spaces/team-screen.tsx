import { useState } from "react";
import { View } from "react-native";
import { useLocalSearchParams } from "expo-router";
import { hasSpacePermission } from "@nhur/domain";
import { useSpace } from "@/data/social/selectors";
import { governanceHref, useWaitingCases } from "@/features/governance";
import { openCopySheet, openPasteSheet } from "@/features/packs";
import { useAreaReady } from "@/features/social/areas";
import { useSocialSelector } from "@/features/social/social-context";
import { homeHref } from "@/hooks/home-address";
import { useRouter } from "@/hooks/use-router";
import { useText } from "@/i18n";
import { Card, Counter, Empty, routes, Row, Screen, ScreenHeader, Section } from "@/ui";
import { InviteSheet } from "./invitations";
import { useSpacePowers } from "./space-bits";

/** Everything that whoever looks after a Space needs, and only what they may do. */
export function SpaceTeamScreen() {
  const { space: spaceId = "" } = useLocalSearchParams<{ space?: string }>();
  const space = useSpace(spaceId), powers = useSpacePowers(space), governed = useAreaReady("governance"), router = useRouter(), { team: t, nav } = useText();
  const channels = useSocialSelector((s) => !!space && hasSpacePermission(s, space, "manage_channels"));
  const [inviting, setInviting] = useState(false);
  const allowed = !!space && (powers.design || powers.moderate || powers.roles || powers.invite || channels);
  return (
    <Screen title={t.title} spaceId={spaceId} header={<ScreenHeader title={t.title} subtitle={space?.name} fallback={space ? routes.space(spaceId) : routes.spaces()} />}>
      {!allowed ? <Empty icon="lock" title={t.closed} body={t.closedLine} action={space ? { children: nav.goTo(space.name), href: routes.space(space.id) } : { children: nav.allSpaces, href: routes.spaces() }} /> : (
        <View style={{ gap: 22 }}>
          {powers.moderate && <Waiting spaceId={space.id} />}
          <Section title={t.people}>
            <Card style={{ padding: 8 }}>
              <Row icon="users" title={nav.parts.members} subtitle={t.membersLine} onPress={() => router.push(homeHref(space.id, "members"))} />
              <Row icon="crown" title={t.roles} subtitle={t.rolesLine} onPress={() => router.push(routes.spaceRoles(space.id))} />
              {powers.invite && <Row icon="userPlus" title={t.invite} subtitle={t.inviteLine} onPress={() => setInviting(true)} />}
            </Card>
          </Section>
          {(channels || powers.design) && (
            <Section title={t.place}>
              <Card style={{ padding: 8 }}>
                {channels && <Row icon="hash" title={nav.parts.channels} subtitle={t.channelsLine} onPress={() => router.push(homeHref(space.id, "channels"))} />}
                {powers.design && <Row icon="palette" title={t.look} subtitle={t.lookLine} onPress={() => router.push(routes.spaceStudio(space.id))} />}
                {powers.design && <Row icon="copy" title={t.copy} subtitle={t.copyLine} onPress={() => openCopySheet({ kind: "space", spaceId: space.id })} />}
                {powers.design && <Row icon="download" title={t.bring} subtitle={t.bringLine} onPress={() => openPasteSheet({ spaceId: space.id })} />}
              </Card>
            </Section>
          )}
          {governed && (
            <Section title={t.agreed}>
              <Card style={{ padding: 8 }}><Row icon="scrollText" title={t.rules} subtitle={t.rulesLine} onPress={() => router.push(governanceHref(space.id))} /></Card>
            </Section>
          )}
          <InviteSheet space={space} open={inviting} onClose={() => setInviting(false)} />
        </View>
      )}
    </Screen>
  );
}
function Waiting({ spaceId }: { spaceId: string }) {
  const space = useSpace(spaceId)!, cases = useWaitingCases(space), router = useRouter(), { team: t } = useText();
  return (
    <Card style={{ padding: 8 }}>
      <Row icon="gavel" title={t.moderation} subtitle={cases ? t.moderationWaiting(cases) : t.moderationClear} right={cases ? <Counter value={cases} /> : undefined} onPress={() => router.push(routes.spaceModeration(spaceId))} />
    </Card>
  );
}
