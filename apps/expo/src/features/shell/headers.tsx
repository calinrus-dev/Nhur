import type { ReactNode } from "react";
import { View } from "react-native";
import { useRouter } from "expo-router";
import type { SocialSpace } from "@nhur/domain";
import { useOwnerId } from "@/data/social/selectors";
import { useUnreadNotices } from "@/features/activity/notices";
import { useSocialSelector } from "@/features/social/social-context";
import { Glass, Icon, IconButton, MemberAvatar, Press, routes, ScreenHeader, SpaceIcon, T, useTheme, useWide } from "@/ui";
import { openDrawer } from "./drawer";
import { openPlaces } from "./places";

/** The same bar on the four main tabs: your face opens your panel, and Search and Notices never move. */
export function MainHeader({ title, children, right }: { title: string; children?: ReactNode; right?: ReactNode }) {
  const router = useRouter(), theme = useTheme(), wide = useWide(), ownerId = useOwnerId();
  const failed = useSocialSelector((s) => s.outbox.filter((item) => item.status === "failed").length);
  const news = useUnreadNotices() + failed;
  return (
    <ScreenHeader
      back={false}
      // The side rail of wide screens already has the face and the notices.
      left={!wide && (
        <Press label="Tu panel" hint="Estado, Máscaras, Biblioteca y Ajustes" pressScale={0.92} onPress={openDrawer} style={{ width: 48, height: 48, alignItems: "center", justifyContent: "center" }}>
          <MemberAvatar userId={ownerId} size={38} />
          <View style={{ position: "absolute", right: 0, bottom: 1, width: 19, height: 19, borderRadius: 10, alignItems: "center", justifyContent: "center", backgroundColor: theme.raised, borderWidth: 1, borderColor: theme.lineStrong }}>
            <Icon name="menu" size={11} color={theme.ink} strokeWidth={2.4} />
          </View>
        </Press>
      )}
      right={
        <>
          {right}
          <IconButton icon="search" label="Buscar" onPress={() => router.push(routes.search())} />
          {!wide && <IconButton icon="bell" label={news ? `Avisos, ${news === 1 ? "1 nuevo" : `${news} nuevos`}` : "Avisos"} badge={news} onPress={() => router.push(routes.notifications())} />}
        </>
      }
    >
      {children ?? <T variant="heading" weight="display" numberOfLines={1}>{title}</T>}
    </ScreenHeader>
  );
}

/** Top of the four parts of a Space: where you are, and the way to anywhere else. */
export function SpaceHeader({ space, section, bare = false, right }: { space: SocialSpace; section: string; /** The name is already in big letters on the page. */ bare?: boolean; right?: ReactNode }) {
  const router = useRouter(), theme = useTheme(), wide = useWide();
  return (
    <ScreenHeader
      fallback={routes.spaces()}
      title={section}
      subtitle={space.name}
      right={
        <>
          <IconButton icon="search" label={`Buscar en ${space.name}`} variant="glass" onPress={() => router.push(routes.search(undefined, space.id))} />
          {right}
        </>
      }
    >
      {/* The side rail of wide screens is already a way out. */}
      {wide ? undefined : (
        <Press label={`${space.name}, ${section}. Ir a otro sitio`} hint="Global, tus chats y tus otros Entornos" pressScale={0.96} onPress={openPlaces} style={{ alignSelf: "flex-start", maxWidth: "100%", height: 44, flexDirection: "row", alignItems: "center", gap: bare ? 5 : 9, paddingLeft: 6, paddingRight: bare ? 9 : 12 }}>
          <Glass overlay radius={theme.corners === "sharp" ? theme.radius.md : 22} lit={false} style={{ position: "absolute", inset: 0 }} />
          <SpaceIcon space={space} size={32} />
          {!bare && (
            <View style={{ flexShrink: 1, minWidth: 0 }}>
              <T variant="label" weight="semibold" numberOfLines={1}>{space.name}</T>
              <T variant="micro" tone="muted" numberOfLines={1}>{section}</T>
            </View>
          )}
          <Icon name="chevronDown" size={15} />
        </Press>
      )}
    </ScreenHeader>
  );
}
