import { StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { SocialSpace } from "@nhur/domain";
import { withAlpha } from "@nhur/ui";
import { useSpacePresence } from "@/data/realtime";
import { useIsMember } from "@/data/social/selectors";
import { useMemberNames } from "@/features/chat/people";
import { useWaitingCases } from "@/features/governance";
import { useFormat, useText } from "@/i18n";
import { useRouter } from "@/hooks/use-router";
import { AnimatedNumber, AvatarStack, Counter, gradient, Icon, IconButton, Picture, Press, routes, SpaceIcon, spaceCover, T, usePane, useTheme, useWide, type IconName } from "@/ui";
import { useSpacePowers, useSpaceProfiles } from "./space-bits";

/**
 * Top of a Space, the same over its five parts. It floats over the page, so only its buttons take touches:
 * everywhere else the finger moves what is under it.
 */
export function SpaceCover({ space, standalone, onMembers, onMore }: { space: SocialSpace; /** Opened over something else, so it needs the way back. */ standalone: boolean; onMembers: () => void; onMore: () => void }) {
  const theme = useTheme(), insets = useSafeAreaInsets(), wide = useWide(), pane = usePane(), router = useRouter(), { nav: t, kit } = useText();
  const powers = useSpacePowers(space), waiting = useWaitingCases(space);
  const shade = (alpha: number) => withAlpha(theme.canvas, alpha);
  const leads = powers.design || powers.moderate || powers.roles || powers.invite;
  return (
    <View style={{ minHeight: insets.top + (wide ? 340 : 268), justifyContent: "flex-end", pointerEvents: "box-none" }}>
      <View style={[StyleSheet.absoluteFill, { pointerEvents: "none" }]}>
        <Picture source={spaceCover(space)} style={StyleSheet.absoluteFill} />
        <View style={[StyleSheet.absoluteFill, gradient(`linear-gradient(180deg, ${shade(0.5)} 0%, ${shade(0.16)} 20%, ${shade(0.62)} 40%, ${shade(0.88)} 62%, ${shade(1)} 100%)`)]} />
      </View>
      <View style={{ position: "absolute", top: insets.top + 8, left: 10 + pane.left, right: 10 + pane.right, flexDirection: "row", justifyContent: "space-between", pointerEvents: "box-none" }}>
        {standalone ? <IconButton icon="back" label={kit.back} variant="glass" onPress={() => (router.canGoBack() ? router.back() : router.replace(routes.explore()))} /> : <View />}
        <IconButton icon="search" label={t.searchIn(space.name)} variant="glass" href={routes.search(undefined, space.id)} />
      </View>
      <View style={{ width: "100%", maxWidth: 1120, alignSelf: "center", gap: 10, paddingTop: insets.top + 60, paddingHorizontal: 16, paddingBottom: 14, pointerEvents: "box-none" }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 13, pointerEvents: "none" }}>
          <SpaceIcon space={space} size={58} active />
          <View style={{ flex: 1, minWidth: 0, gap: 1 }}>
            <T variant={wide ? "display" : "title"}>{space.name}</T>
            {!!space.presentation?.tagline && <T variant="callout" tone="muted">{space.presentation.tagline}</T>}
          </View>
        </View>
        <People space={space} onPress={onMembers} />
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, pointerEvents: "box-none" }}>
          {leads && <CoverButton icon="shield" title={t.team} count={waiting} onPress={() => router.push(routes.spaceTeam(space.id))} />}
          <CoverButton icon="more" title={t.more} label={t.moreOf(space.name)} onPress={onMore} />
        </View>
      </View>
    </View>
  );
}
function CoverButton({ icon, title, label = title, count = 0, onPress }: { icon: IconName; title: string; label?: string; count?: number; onPress: () => void }) {
  const theme = useTheme();
  return (
    <Press label={count ? `${label}, ${count}` : label} onPress={onPress} style={{ minHeight: 44, flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 15, borderRadius: theme.radius.md, borderCurve: "continuous", backgroundColor: theme.raised, borderWidth: 1, borderColor: theme.line }}>
      <Icon name={icon} size={18} color={theme.ink} />
      <T variant="label" weight="semibold">{title}</T>
      {count > 0 && <Counter value={count} />}
    </Press>
  );
}
function People({ space, onPress }: { space: SocialSpace; onPress: () => void }) {
  const theme = useTheme(), presence = useSpacePresence(space.id), profiles = useSpaceProfiles(space.id), member = useIsMember(space.id), { nav: t } = useText(), { number } = useFormat();
  const here = profiles.filter((profile) => presence[profile.userId]);
  const faces = useMemberNames(here.map((profile) => profile.userId), space.id);
  const online = Math.max(space.onlineCount ?? 0, Object.keys(presence).length);
  const members = Math.max(space.memberCount ?? 0, profiles.length, Object.keys(presence).length);
  if (!members && !online) return null;
  return (
    <Press label={t.peopleHere(number(members), number(online))} disabled={!member && space.visibility === "private"} onPress={onPress} style={{ flexDirection: "row", alignItems: "center", gap: 10, minHeight: 44, alignSelf: "flex-start" }}>
      {here.length > 0 && <AvatarStack people={faces.map(({ userId, name }, index) => ({ id: userId, name, picture: here[index].avatar }))} total={Math.min(here.length, 5)} />}
      <View style={{ flexShrink: 1, flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: 5 }}>
        {members > 0 && <><AnimatedNumber value={members} variant="label" weight="semibold" /><T variant="caption" tone="muted">{t.members(members)}</T></>}
        {online > 0 && (
          <>
            <View style={{ width: 8, height: 8, borderRadius: 4, marginLeft: 6, backgroundColor: theme.success }} />
            <AnimatedNumber value={online} variant="label" weight="semibold" />
            <T variant="caption" tone="muted">{t.online}</T>
          </>
        )}
      </View>
    </Press>
  );
}
