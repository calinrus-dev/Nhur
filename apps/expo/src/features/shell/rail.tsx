import { ScrollView, StyleSheet, View } from "react-native";
import { useGlobalSearchParams, usePathname, useRouter, type Href } from "expo-router";
import Animated, { useAnimatedStyle, useDerivedValue, withSpring } from "react-native-reanimated";
import { hasSpacePermission } from "@nhur/domain";
import { useMySpaces, useOwnerId, useSpace } from "@/data/social/selectors";
import { ChannelList } from "@/features/channels/channel-list";
import { useSocialSelector } from "@/features/social/social-context";
import { accentGradient, Counter, gradient, Icon, IconButton, MemberAvatar, Picture, Press, routes, Row, SpaceIcon, spaceCover, springs, T, ThemeScope, useTheme, type IconName } from "@/ui";
import { withAlpha } from "@nhur/ui";
import { useUnreadNotices } from "@/features/activity/notices";
import { openCreate } from "./create-sheet";
import { useCurrentSpaceId } from "./current-space";
import { openDrawer } from "./drawer";
import { SignalMark } from "./signal-mark";
import { signalText, useSignals } from "./unread";

/** Side navigation of wide screens: Spaces on the edge and, inside one, its panel with Channels. */
export function Rail() {
  const theme = useTheme(), router = useRouter(), pathname = usePathname();
  const spaces = useMySpaces(), current = useCurrentSpaceId(), signals = useSignals(), notices = useUnreadNotices(), ownerId = useOwnerId();
  return (
    <View style={{ flexDirection: "row", backgroundColor: theme.canvas }}>
      <View role="navigation" aria-label="Entornos" style={{ width: 76, alignItems: "center", paddingVertical: 14, gap: 10, borderRightWidth: StyleSheet.hairlineWidth, borderRightColor: theme.line }}>
        <Press label="Abrir tu panel" onPress={openDrawer}>
          <MemberAvatar userId={ownerId} size={44} />
        </Press>
        <View style={{ gap: 2 }}>
          <Destination icon="global" title="Global" href={routes.global()} />
          <Destination icon="spaces" title="Entornos" href={routes.spaces()} />
          <Destination icon="chats" title="Chats" count={signals.chats} href={routes.chats()} />
          <Destination icon="bell" title="Avisos" count={notices} href={routes.notifications()} />
        </View>
        <View style={{ width: 30, height: 1, backgroundColor: theme.lineStrong }} />
        <ScrollView showsVerticalScrollIndicator={false} style={{ flex: 1, width: "100%" }} contentContainerStyle={{ alignItems: "center", gap: 12, paddingVertical: 6 }}>
          {spaces.map((space) => (
            <View key={space.id} style={{ width: "100%", alignItems: "center" }}>
              <Marker active={space.id === current} />
              <Press label={[space.name, signalText(signals.spaces[space.id])].filter(Boolean).join(", ")} selected={space.id === current} href={routes.space(space.id)}>
                <SpaceIcon space={space} size={46} active={space.id === current} />
                <SignalMark signal={signals.spaces[space.id]} style={{ position: "absolute", top: -4, right: -5 }} />
              </Press>
            </View>
          ))}
        </ScrollView>
        <Press label="Crear" haptic="press" onPress={() => openCreate(current)} style={[{ width: 46, height: 46, borderRadius: 23, alignItems: "center", justifyContent: "center", backgroundColor: theme.accent }, accentGradient(theme)]}>
          <Icon name="plus" size={23} color={theme.onAccent} strokeWidth={2.4} />
        </Press>
        <IconButton icon="settings" label="Ajustes" selected={pathname === "/settings"} onPress={() => router.push(routes.settings())} />
      </View>
      {current && (
        <ThemeScope spaceId={current}>
          <SpacePanel spaceId={current} />
        </ThemeScope>
      )}
    </View>
  );
}
/** Same name and picture as in the bar of a phone. */
function Destination({ icon, title, count = 0, href }: { icon: IconName; title: string; count?: number; href: Href }) {
  const theme = useTheme(), active = usePathname() === href;
  return (
    <Press label={count ? `${title}, ${count} sin leer` : title} href={href} selected={active} pressScale={0.92} hoverStyle={{ backgroundColor: theme.fill }} style={{ width: 64, height: 50, alignItems: "center", justifyContent: "center", gap: 2, borderRadius: theme.radius.md, backgroundColor: active ? theme.wash : undefined }}>
      <View>
        <Icon name={icon} size={21} color={active ? theme.accentInk : theme.inkMuted} strokeWidth={active ? 2.2 : 1.8} />
        {count > 0 && <Counter value={count} style={{ position: "absolute", top: -7, left: 13 }} />}
      </View>
      <T variant="micro" color={active ? theme.ink : theme.inkMuted} numberOfLines={1} maxFontSizeMultiplier={1.2}>{title}</T>
    </Press>
  );
}
function Marker({ active }: { active: boolean }) {
  const theme = useTheme();
  const shown = useDerivedValue(() => withSpring(active ? 1 : 0, springs.smooth));
  const style = useAnimatedStyle(() => ({ height: 34 * shown.get(), opacity: shown.get() }));
  return <Animated.View style={[{ position: "absolute", left: 0, top: 6, width: 4, borderTopRightRadius: 4, borderBottomRightRadius: 4, backgroundColor: theme.ink }, style]} />;
}
function SpacePanel({ spaceId }: { spaceId: string }) {
  const theme = useTheme(), router = useRouter(), pathname = usePathname();
  const { id, channel } = useGlobalSearchParams<{ id?: string; channel?: string }>();
  const space = useSpace(spaceId);
  const manages = useSocialSelector((s) => !!space && hasSpacePermission(s, space, "manage_space"));
  if (!space) return null;
  return (
    <View role="navigation" aria-label={space.name} style={{ width: 268, borderRightWidth: StyleSheet.hairlineWidth, borderRightColor: theme.line, backgroundColor: theme.surface }}>
      <Press label={`Inicio de ${space.name}`} href={routes.space(space.id)} pressScale={1} style={{ height: 118, justifyContent: "flex-end" }}>
        <Picture source={spaceCover(space)} style={StyleSheet.absoluteFill} />
        <View style={[StyleSheet.absoluteFill, gradient(`linear-gradient(180deg, ${withAlpha(theme.canvas, 0.1)} 0%, ${theme.surface} 100%)`)]} />
        <T variant="heading" weight="display" numberOfLines={1} style={{ paddingHorizontal: 16, paddingBottom: 10 }}>{space.name}</T>
      </Press>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ padding: 8, paddingBottom: 24, gap: 2 }}>
        <Row icon="home" title="Inicio" selected={pathname === "/space"} right={null} onPress={() => router.push(routes.space(space.id))} />
        <Row icon="hash" title="Canales" selected={pathname === "/channels"} right={null} onPress={() => router.push(routes.channels(space.id))} />
        <Row icon="books" title="Wiki" selected={pathname.startsWith("/wiki")} right={null} onPress={() => router.push(routes.wiki(space.id))} />
        <Row icon="users" title="Miembros" selected={pathname === "/space-members"} right={null} onPress={() => router.push(routes.spaceMembers(space.id))} />
        {manages && <Row icon="palette" title="Estudio" selected={pathname === "/space-studio"} right={null} onPress={() => router.push(routes.spaceStudio(space.id))} />}
        <View style={{ height: 10 }} />
        <ChannelList spaceId={space.id} compact activeChannelId={pathname === "/chat" ? id : pathname === "/call" ? channel : undefined} />
      </ScrollView>
    </View>
  );
}
