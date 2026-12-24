import { useState } from "react";
import { View } from "react-native";
import { useLocalSearchParams } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { membershipRestriction, spaceHome, type HomeSection, type SocialSpace } from "@nhur/domain";
import { useIsMember, useSpace } from "@/data/social/selectors";
import { useSpacePresence } from "@/data/realtime";
import { useMemberNames } from "@/features/chat/people";
import { ClosingNotice, OwnershipInvite, RulesNews } from "@/features/governance";
import { Unavailable } from "@/features/safety";
import { SpaceHeader } from "@/features/shell/headers";
import { SpaceDock } from "@/features/shell/space-dock";
import { useSocialSelector, useSocialStatus } from "@/features/social/social-context";
import {
  AnimatedNumber, AvatarStack, CoverHeader, Empty, IconButton, Notice, PageTabs, Press, routes, Screen, ScreenHeader, Skeleton, SpaceIcon, spaceCover, T, useTextScale, useTheme, useWide,
} from "@/ui";
import { About } from "./about";
import { asideKinds, dailyKinds, HomeSectionView, SpaceEntries } from "./home-sections";
import { RedeemSheet } from "./invitations";
import { JoinButton, useSpacePowers, useSpaceProfiles } from "./space-bits";
import { SpaceMenu } from "./space-menu";

export function SpaceHomeScreen() {
  const { space: spaceId } = useLocalSearchParams<{ space: string }>();
  const space = useSpace(spaceId), { ready } = useSocialStatus();
  if (!space)
    return (
      <Screen title="Entorno" header={<ScreenHeader title="Entorno" fallback={routes.spaces()} />}>
        {ready ? (
          <Unavailable target={{ kind: "space", id: spaceId }}>
            <Empty icon="compass" title="No encontramos este Entorno" body="Puede ser privado o haberse retirado. Si tienes un código, entra desde Entornos." action={{ children: "Ir a Entornos", href: routes.spaces() }} />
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
  return <Home space={space} />;
}

// The bar below already leads to Channels, the wiki and the members. These tabs only add what it lacks.
const tabs = [{ value: "today", label: "Portada", icon: "home" }, { value: "entries", label: "Entradas", icon: "feather" }] as const;
type Tab = (typeof tabs)[number]["value"];

function Home({ space }: { space: SocialSpace }) {
  const wide = useWide(), member = useIsMember(space.id), powers = useSpacePowers(space), insets = useSafeAreaInsets(), textScale = useTextScale();
  const [menu, setMenu] = useState(false), [redeeming, setRedeeming] = useState(false), [tab, setTab] = useState<Tab>("today");
  const restriction = useSocialSelector((s) => membershipRestriction(s, space.id));
  const locked = space.visibility === "private" && !member;
  const shown = locked ? [] : spaceHome(space).filter((section) => !section.hidden);
  const isDaily = (section: HomeSection) => member && dailyKinds.includes(section.kind);
  const daily = shown.filter(isDaily).sort((a, b) => dailyKinds.indexOf(a.kind) - dailyKinds.indexOf(b.kind));
  const sections = [...daily, ...shown.filter((section) => !isDaily(section))];
  const main = wide ? sections.filter((section) => !asideKinds.includes(section.kind)) : sections;
  const aside = wide ? sections.filter((section) => asideKinds.includes(section.kind)) : [];
  const today = tab === "today" || locked;
  const render = (list: typeof sections) =>
    list.map((section, index) => (
      <HomeSectionView key={section.id} index={index} section={section} space={space} canDesign={powers.design} onEntries={() => setTab("entries")} />
    ));
  return (
    <Screen
      title={space.name}
      spaceId={space.id}
      maxWidth={1120}
      step={today ? 0 : 1}
      dock={member ? <SpaceDock spaceId={space.id} active="home" /> : undefined}
      sticky={locked ? undefined : <PageTabs label={`Secciones de ${space.name}`} options={tabs} value={tab} onChange={setTab} />}
      footer={
        !member && !locked ? (
          <View style={{ padding: 16, paddingBottom: insets.bottom + 16, width: "100%", maxWidth: 560, alignSelf: "center" }}>
            <JoinButton space={space} size="lg" full />
          </View>
        ) : undefined
      }
      header={
        <SpaceHeader space={space} section="Inicio" bare={today && !wide} right={<IconButton icon="more" label={`Más de ${space.name}`} variant="glass" onPress={() => setMenu(true)} />} />
      }
    >
      {today ? (
        <>
          <CoverHeader picture={spaceCover(space)} height={insets.top + (wide ? 330 : 262) + (textScale - 1) * 200}>
            <Identity space={space} />
          </CoverHeader>
          {restriction && (
            <Notice tone="warning">
              {`${restriction.kind === "ban" ? "Tu acceso está suspendido" : "No puedes publicar por ahora"}. Motivo: ${restriction.reason}`}
            </Notice>
          )}
          <ClosingNotice spaceId={space.id} />
          <OwnershipInvite space={space} />
          <RulesNews space={space} />
          {!member && <About space={space} />}
          {locked && (
            <Empty icon="globeLock" title="Este Entorno es privado" body="Necesitas una invitación para ver lo que hay dentro." action={{ children: "Tengo un código", icon: "key", onPress: () => setRedeeming(true) }} />
          )}
          {wide && aside.length > 0 && main.length > 0 ? (
            <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 24 }}>
              <View style={{ flex: 1, minWidth: 0, gap: 24 }}>{render(main)}</View>
              <View style={{ width: 340, gap: 24 }}>{render(aside)}</View>
            </View>
          ) : (
            <View style={{ gap: 22 }}>{render([...aside, ...main])}</View>
          )}
          {member && !sections.length && (
            <Empty icon="layout" title="Inicio está vacío" body={powers.design ? "Elige en el estudio qué quieres enseñar al entrar." : "Pasa por los Canales mientras se prepara."} action={powers.design ? { children: "Abrir el estudio", icon: "palette", href: routes.spaceStudio(space.id) } : { children: "Ver Canales", icon: "hash", href: routes.channels(space.id) }} />
          )}
        </>
      ) : (
        <SpaceEntries space={space} />
      )}
      <SpaceMenu space={space} open={menu} onClose={() => setMenu(false)} />
      <RedeemSheet open={redeeming} onClose={() => setRedeeming(false)} />
    </Screen>
  );
}

function Identity({ space }: { space: SocialSpace }) {
  const theme = useTheme(), presence = useSpacePresence(space.id), profiles = useSpaceProfiles(space.id);
  const here = profiles.filter((profile) => presence[profile.userId]);
  const faces = useMemberNames(here.map((profile) => profile.userId), space.id);
  const online = Math.max(space.onlineCount ?? 0, Object.keys(presence).length);
  const members = Math.max(space.memberCount ?? 0, profiles.length, Object.keys(presence).length);
  return (
    <View style={{ gap: 6 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 13 }}>
        <SpaceIcon space={space} size={58} active />
        <View style={{ flex: 1, minWidth: 0, gap: 1 }}>
          <T variant="title" numberOfLines={2}>{space.name}</T>
          {!!space.presentation?.tagline && <T variant="caption" tone="muted" numberOfLines={1}>{space.presentation.tagline}</T>}
        </View>
      </View>
      <Press label={`${members} miembros, ${online} en línea. Ver miembros`} href={routes.spaceMembers(space.id)} style={{ flexDirection: "row", alignItems: "center", gap: 10, minHeight: 44, alignSelf: "flex-start" }}>
        {here.length > 0 && <AvatarStack people={faces.map(({ userId, name }, index) => ({ id: userId, name, picture: here[index].avatar }))} total={Math.min(here.length, 5)} />}
        <View style={{ flexShrink: 1, flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: 5 }}>
          {members > 0 && (
            <>
              <AnimatedNumber value={members} variant="label" weight="semibold" />
              <T variant="caption" tone="muted">{members === 1 ? "miembro" : "miembros"}</T>
            </>
          )}
          {online > 0 && (
            <>
              <View style={{ width: 8, height: 8, borderRadius: 4, marginLeft: 6, backgroundColor: theme.success }} />
              <AnimatedNumber value={online} variant="label" weight="semibold" />
              <T variant="caption" tone="muted">en línea</T>
            </>
          )}
        </View>
      </Press>
    </View>
  );
}
