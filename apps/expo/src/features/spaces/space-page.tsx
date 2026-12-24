import { useEffect, useState } from "react";
import { View } from "react-native";
import { useLocalSearchParams } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { canReadWiki, membershipRestriction, spaceHome, spaceUsesMasks, type HomeSection, type SocialSpace } from "@nhur/domain";
import { useIsMember, useSpace } from "@/data/social/selectors";
import { ChannelsPart } from "@/features/channels/channels-part";
import { MemberList } from "@/features/channels/member-list";
import { WikiPart } from "@/features/content/wiki-screen";
import { ClosingNotice, OwnershipInvite, RulesNews } from "@/features/governance";
import { Unavailable } from "@/features/safety";
import { useSocialSelector, useSocialStatus } from "@/features/social/social-context";
import { homeHref, spaceParts, type SpacePart } from "@/hooks/home-address";
import { useRouter } from "@/hooks/use-router";
import { useText } from "@/i18n";
import { Empty, Notice, PageTabs, routes, Screen, ScreenHeader, Skeleton, useWide } from "@/ui";
import { About } from "./about";
import { asideKinds, dailyKinds, HomeSectionView, SpaceEntries } from "./home-sections";
import { RedeemSheet } from "./invitations";
import { JoinButton, useSpacePowers } from "./space-bits";
import { SpaceCover } from "./space-cover";
import { SpaceMenu } from "./space-menu";

/** A Space opened by its address. The ones of this person live in Home, and this only takes there. */
export function SpaceScreen({ part = "home" }: { part?: SpacePart }) {
  const { space: spaceId = "", view } = useLocalSearchParams<{ space?: string; view?: string }>();
  const space = useSpace(spaceId), member = useIsMember(spaceId), { ready } = useSocialStatus(), router = useRouter(), { nav: t } = useText();
  const [shown, setShown] = useState(part), [half, setHalf] = useState(view);
  const mine = ready && !!space && member;
  useEffect(() => {
    if (mine) router.replace(homeHref(spaceId, shown, half));
  }, [half, mine, router, shown, spaceId]);
  if (mine) return null;
  if (!space)
    return (
      <Screen title={t.space} header={<ScreenHeader title={t.space} fallback={routes.explore()} />}>
        {ready ? (
          <Unavailable target={{ kind: "space", id: spaceId }}>
            <Empty icon="compass" title={t.noSpace} body={t.noSpaceLine} action={{ children: t.goExplore, href: routes.explore() }} />
          </Unavailable>
        ) : (
          <>
            <Skeleton height={240} radius={24} />
            <Skeleton width="60%" height={30} />
            <Skeleton height={120} radius={20} />
          </>
        )}
      </Screen>
    );
  return <SpacePage space={space} part={shown} view={half} onPart={(next, nextView) => { setShown(next); setHalf(nextView); }} standalone />;
}

export function SpacePage({ space, part: asked, view, onPart, standalone = false }: { space: SocialSpace; part: SpacePart; view?: string; onPart: (part: SpacePart, view?: string) => void; standalone?: boolean }) {
  const member = useIsMember(space.id), insets = useSafeAreaInsets(), { nav: t } = useText();
  const [menu, setMenu] = useState(false);
  const readsWiki = useSocialSelector((s) => canReadWiki(s, space.id)), usesMasks = useSocialSelector((s) => spaceUsesMasks(s, space.id));
  const locked = space.visibility === "private" && !member;
  const parts = locked ? (["home"] as const) : spaceParts.filter((item) => (item === "channels" ? member : item !== "wiki" || readsWiki));
  const part = parts.some((item) => item === asked) ? asked : "home", masks = part === "wiki" && view === "masks";
  const list = part === "members" || (part === "wiki" && !masks);
  return (
    <Screen
      title={part === "home" ? space.name : `${t.parts[part]} · ${space.name}`}
      spaceId={space.id}
      maxWidth={1120}
      scroll={!list}
      step={parts.findIndex((item) => item === part) + (masks ? spaceParts.length : 0)}
      dock
      cover={<SpaceCover space={space} standalone={standalone} onMembers={() => onPart("members")} onMore={() => setMenu(true)} />}
      sticky={locked ? undefined : <PageTabs label={t.partsOf(space.name)} options={parts.map((value) => ({ value, label: t.parts[value] }))} value={part} onChange={(next) => onPart(next)} />}
      footer={
        !member && !locked ? (
          <View style={{ padding: 16, paddingBottom: insets.bottom + 16, width: "100%", maxWidth: 560, alignSelf: "center" }}>
            <JoinButton space={space} size="lg" full />
          </View>
        ) : undefined
      }
    >
      {part === "home" && <Front space={space} member={member} locked={locked} onPart={onPart} />}
      {part === "channels" && <ChannelsPart space={space} />}
      {part === "entries" && <SpaceEntries space={space} />}
      {part === "wiki" && <WikiPart space={space} masks={masks} usesMasks={usesMasks || masks} onHalf={(half) => onPart("wiki", half === "masks" ? half : undefined)} />}
      {part === "members" && <MemberList space={space} />}
      <SpaceMenu space={space} open={menu} onClose={() => setMenu(false)} />
    </Screen>
  );
}

function Front({ space, member, locked, onPart }: { space: SocialSpace; member: boolean; locked: boolean; onPart: (part: SpacePart) => void }) {
  const wide = useWide(), powers = useSpacePowers(space), { nav: t } = useText();
  const [redeeming, setRedeeming] = useState(false);
  const restriction = useSocialSelector((s) => membershipRestriction(s, space.id));
  const shown = locked ? [] : spaceHome(space).filter((section) => !section.hidden);
  const isDaily = (section: HomeSection) => member && dailyKinds.includes(section.kind);
  const daily = shown.filter(isDaily).sort((a, b) => dailyKinds.indexOf(a.kind) - dailyKinds.indexOf(b.kind));
  const sections = [...daily, ...shown.filter((section) => !isDaily(section))];
  const main = wide ? sections.filter((section) => !asideKinds.includes(section.kind)) : sections;
  const aside = wide ? sections.filter((section) => asideKinds.includes(section.kind)) : [];
  const render = (list: typeof sections) =>
    list.map((section, index) => (
      <HomeSectionView key={section.id} index={index} section={section} space={space} canDesign={powers.design} onEntries={() => onPart("entries")} />
    ));
  return (
    <>
      {restriction && <Notice tone="warning">{(restriction.kind === "ban" ? t.banned : t.silenced)(restriction.reason)}</Notice>}
      <ClosingNotice spaceId={space.id} />
      <OwnershipInvite space={space} />
      <RulesNews space={space} />
      {!member && <About space={space} />}
      {locked && <Empty icon="globeLock" title={t.locked} body={t.lockedLine} action={{ children: t.haveCode, icon: "key", onPress: () => setRedeeming(true) }} />}
      {wide && aside.length > 0 && main.length > 0 ? (
        <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 24 }}>
          <View style={{ flex: 1, minWidth: 0, gap: 24 }}>{render(main)}</View>
          <View style={{ width: 340, gap: 24 }}>{render(aside)}</View>
        </View>
      ) : (
        <View style={{ gap: 22 }}>{render([...aside, ...main])}</View>
      )}
      {member && !sections.length && (
        <Empty icon="layout" title={t.bare} body={powers.design ? t.bareTeam : t.bareMember} action={powers.design ? { children: t.openStudio, icon: "palette", href: routes.spaceStudio(space.id) } : { children: t.seeChannels, icon: "hash", onPress: () => onPart("channels") }} />
      )}
      <RedeemSheet open={redeeming} onClose={() => setRedeeming(false)} />
    </>
  );
}
