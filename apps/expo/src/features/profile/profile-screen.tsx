import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { useLocalSearchParams } from "expo-router";
import { useRouter } from "@/hooks/use-router";
import { viewerCanWrite, type ProfileViewer } from "@nhur/domain";
import { useMember, useMySpaces, useOwnerId, useSpace } from "@/data/social/selectors";
import { useVisits } from "@/features/rewards/use-visits";
import { MainHeader } from "@/features/shell/headers";
import { useText } from "@/i18n";
import { useSocialSelector } from "@/features/social/social-context";
import {
  Button, Empty, Icon, IconButton, MemberAvatar, PageTabs, Press, routes, Row, Screen, Sheet, ScreenHeader, SpaceIcon, T, toast, useTheme, useWide,
} from "@/ui";
import { LookSheet } from "./look-picker";
import { openMemberSheet } from "./member-sheet";
import { ProfileContent } from "./profile-content";
import { profileTabs, useAbout, usePlaces, useProfileTab } from "./profile-data";
import { ProfileHero } from "./profile-hero";
import { Yours } from "./yours";
import { QuickEdit, type QuickField } from "./quick-edit";

function FollowedPerson({ userId, onPick }: { userId: string; onPick: () => void }) {
  const { name } = useMember(userId);
  return (
    <Row
      title={name}
      left={<MemberAvatar userId={userId} size={40} />}
      onPress={() => {
        onPick();
        openMemberSheet(userId);
      }}
    />
  );
}

type Panel = "identity" | "following" | "look" | "viewer";
export function ProfileScreen() {
  const params = useLocalSearchParams<{ space?: string }>();
  const router = useRouter(), wide = useWide(), { nav } = useText();
  const ownerId = useOwnerId(), spaces = useMySpaces();
  const [viewer, setViewer] = useState<ProfileViewer | null>(null);
  const [panel, setPanel] = useState<Panel | null>(null), [field, setField] = useState<QuickField | null>(null);
  const [tab, setTab] = useProfileTab();
  const asked = useSpace(params.space);
  // Someone from a Space knows the profile of that Space; everyone else, the global one.
  const shownId = viewer ? (viewer.kind === "member" ? viewer.spaceId : null) : (asked?.id ?? null);
  const space = useSpace(shownId);
  const member = useMember(ownerId, shownId);
  const places = usePlaces(ownerId, viewer);
  const { theme } = useAbout(ownerId, shownId);
  const follows = useSocialSelector((s) => s.follows) ?? [];
  const closePanel = () => setPanel(null);
  const look = (next: ProfileViewer) => {
    setViewer(next);
    closePanel();
  };

  return (
    <Screen
      title={nav.places.profile}
      spaceId={shownId}
      theme={theme}
      dock
      maxWidth={wide ? 1080 : 760}
      sticky={<PageTabs label="Partes de tu perfil" options={profileTabs} value={tab} onChange={setTab} />}
      header={
        viewer ? <ViewerBar viewer={viewer} onChange={() => setPanel("viewer")} onExit={() => setViewer(null)} /> : (
          <MainHeader title={nav.places.profile} right={<IconButton icon="eye" label="Ver tu perfil como los demás" onPress={() => setPanel("viewer")} />}>
            <Press label={`${space ? `Tu perfil en ${space.name}` : "Tu perfil general"}. Cambiar`} onPress={() => setPanel("identity")} style={{ flexDirection: "row", alignItems: "center", alignSelf: "flex-start", maxWidth: "100%", gap: 6, minHeight: 44 }}>
              <T variant="subheading" weight="display" numberOfLines={2} style={{ flexShrink: 1 }}>{space?.name ?? "Tu perfil"}</T>
              <Icon name="chevronDown" size={17} />
            </Press>
          </MainHeader>
        )
      }
    >
      {params.space && !asked && !viewer ? (
        <Empty icon="spaces" title="Entorno no encontrado" body="Puede que ya no exista o que no tengas acceso." action={{ children: "Ver tu perfil", onPress: () => router.setParams({ space: "" }) }} />
      ) : (
        <>
          <ProfileHero member={member} spaceId={shownId} places={places} onEdit={viewer ? undefined : setField}>
            {viewer
              ? <VisitorActions viewer={viewer} />
              : <OwnActions spaceId={shownId} inside={spaces.some((item) => item.id === shownId)} onLook={() => setPanel("look")} onFollowing={() => setPanel("following")} />}
          </ProfileHero>
          {!viewer && <Yours />}
          <ProfileContent userId={ownerId} spaceId={shownId} own={!viewer} viewer={viewer} places={places} tab={tab} onTab={setTab} />
        </>
      )}

      <QuickEdit field={field} onClose={() => setField(null)} spaceId={shownId} />
      <LookSheet open={panel === "look"} onClose={closePanel} />
      <Sheet open={panel === "identity"} onClose={closePanel} title="Tu perfil" subtitle="Tienes uno general y puedes tener otro nombre y otra cara en cada Entorno.">
        <View style={{ marginHorizontal: -8 }}>
          {[null, ...spaces].map((item) => (
            <Row
              key={item?.id ?? "global"}
              title={item?.name ?? "General"}
              subtitle={item ? undefined : "El que ve cualquiera"}
              icon={item ? undefined : "user"}
              left={item ? <SpaceIcon space={item} size={38} /> : undefined}
              selected={(item?.id ?? null) === shownId}
              right={null}
              onPress={() => {
                closePanel();
                router.setParams({ space: item?.id ?? "" });
              }}
            />
          ))}
        </View>
      </Sheet>
      <Sheet open={panel === "viewer"} onClose={closePanel} title="¿Quién te mira?" subtitle="Verás tu perfil tal y como le llega.">
        <View style={{ marginHorizontal: -8 }}>
          <Row title="Cualquiera" subtitle="Alguien que acaba de encontrarte" icon="global" selected={viewer?.kind === "anyone"} onPress={() => look({ kind: "anyone" })} />
          <Row title="Quien te sigue" subtitle="Lo mismo que cualquiera, y tus Entradas en Siguiendo" icon="userCheck" selected={viewer?.kind === "follower"} onPress={() => look({ kind: "follower" })} />
          {spaces.map((item) => (
            <Row key={item.id} title={`Alguien de ${item.name}`} subtitle="Con tu perfil de ese Entorno" left={<SpaceIcon space={item} size={38} />} selected={viewer?.kind === "member" && viewer.spaceId === item.id} onPress={() => look({ kind: "member", spaceId: item.id })} />
          ))}
        </View>
      </Sheet>
      <Sheet open={panel === "following"} onClose={closePanel} title="Siguiendo">
        {follows.length
          ? follows.map((id) => <FollowedPerson key={id} userId={id} onPick={closePanel} />)
          : <Empty icon="userPlus" title="Aún no sigues a nadie" body="Abre el perfil de alguien y pulsa Seguir." />}
      </Sheet>
    </Screen>
  );
}

function OwnActions({ spaceId, inside, onLook, onFollowing }: { spaceId: string | null; inside: boolean; onLook: () => void; onFollowing: () => void }) {
  const { busy, done, checkIn } = useVisits(spaceId ?? undefined), pending = inside && !done;
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
      {pending
        ? <Button style={{ flex: 1 }} icon="calendarCheck" loading={busy} onPress={() => void checkIn()}>Fichar</Button>
        : <Button style={{ flex: 1 }} icon="edit" href={routes.editProfile(spaceId)}>Editar</Button>}
      <Button style={{ flex: 1 }} variant="glass" icon="palette" onPress={onLook}>Aspecto</Button>
      {pending && <IconButton icon="edit" label="Editar perfil" variant="glass" href={routes.editProfile(spaceId)} />}
      <IconButton icon="users" label="Personas que sigues" variant="glass" onPress={onFollowing} />
    </View>
  );
}

const only = () => toast.info("Es una vista previa: este botón es para quien te visita.");
function VisitorActions({ viewer }: { viewer: ProfileViewer }) {
  const writes = useSocialSelector((s) => viewerCanWrite(s, viewer)), follows = viewer.kind === "follower";
  return (
    <View style={{ flexDirection: "row", gap: 8 }}>
      <Button style={{ flex: 1 }} icon={follows ? "userCheck" : "userPlus"} variant={follows ? "glass" : "primary"} onPress={only}>{follows ? "Siguiendo" : "Seguir"}</Button>
      {writes && <Button style={{ flex: 1 }} icon="send" variant="glass" onPress={only}>Mensaje</Button>}
    </View>
  );
}

/** Takes the place of the header, so it is never lost while the page scrolls. */
function ViewerBar({ viewer, onChange, onExit }: { viewer: ProfileViewer; onChange: () => void; onExit: () => void }) {
  const theme = useTheme(), space = useSpace(viewer.kind === "member" ? viewer.spaceId : null);
  const who = viewer.kind === "anyone" ? "cualquiera" : viewer.kind === "follower" ? "quien te sigue" : `alguien de ${space?.name ?? "un Entorno"}`;
  return (
    <View style={{ flex: 1 }}>
      <View style={[StyleSheet.absoluteFill, { backgroundColor: theme.raised, borderBottomWidth: 2, borderBottomColor: theme.accent }]} />
      <ScreenHeader back={false} left={<View style={{ paddingLeft: 6 }}><Icon name="eye" size={20} color={theme.accentInk} /></View>} right={<Button size="sm" icon="close" onPress={onExit}>Salir</Button>}>
        <Press label={`Te ve ${who}. Cambiar`} onPress={onChange} style={{ minHeight: 44, justifyContent: "center" }}>
          <T variant="micro" tone="muted">Así te ve</T>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 5 }}>
            <T variant="label" weight="semibold" numberOfLines={1} style={{ flexShrink: 1 }}>{who}</T>
            <Icon name="chevronDown" size={15} />
          </View>
        </Press>
      </ScreenHeader>
    </View>
  );
}
