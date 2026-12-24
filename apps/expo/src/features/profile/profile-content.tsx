import { useState } from "react";
import { useWindowDimensions, View } from "react-native";
import { useRouter } from "@/hooks/use-router";
import type { ProfileViewer } from "@nhur/domain";
import { useMember, useMySpaces } from "@/data/social/selectors";
import { RoleBadge, staffRoles } from "@/features/channels/role-crest";
import { EntryCard } from "@/features/content/entry-card";
import { CheckInCard } from "@/features/rewards";
import { useVisits } from "@/features/rewards/use-visits";
import { Badge, Button, Card, Chip, Empty, Press, Reveal, routes, Row, Section, Sheet, SpaceIcon, T, useWide } from "@/ui";
import { MaskCard } from "./mask-parts";
import { LevelMeter, LinkList, Wall } from "./person-parts";
import { PinBoard } from "./pins";
import { useAbout, useEntriesOf, useMasksOf, type Place, type ProfileTab } from "./profile-data";

export interface ProfileContentProps {
  userId: string;
  spaceId: string | null;
  /** The account itself, looking with its own eyes. */
  own: boolean;
  viewer: ProfileViewer | null;
  places: Place[];
  tab: ProfileTab;
  onTab: (tab: ProfileTab) => void;
}

/** What each tab of a profile shows. On wide screens, who the person is stays at one side. */
export function ProfileContent(props: ProfileContentProps) {
  const wide = useWide(), { height } = useWindowDimensions();
  // Enough room for a short tab not to throw the page back when the previous one was long.
  const room = { minHeight: Math.round(height * 0.6) };
  const body = <Reveal key={`${props.tab}-${props.spaceId}`} style={{ gap: 20 }}><Tab {...props} wide={wide} /></Reveal>;
  if (!wide) return <View style={room}>{body}</View>;
  return (
    <View style={[{ flexDirection: "row", gap: 28, alignItems: "flex-start" }, room]}>
      <View style={{ flex: 6, minWidth: 0 }}>{body}</View>
      <View style={{ flex: 3, minWidth: 0, gap: 20 }}>
        <About {...props} />
        {props.tab !== "places" && props.places.length > 0 && (
          <Section title="Comunidades">
            {props.places.slice(0, 3).map((place) => <PlaceCard key={place.space.id} {...props} place={place} />)}
            {props.places.length > 3 && <Button size="sm" variant="ghost" onPress={() => props.onTab("places")}>Ver todas</Button>}
          </Section>
        )}
      </View>
    </View>
  );
}
function Tab({ wide, ...props }: ProfileContentProps & { wide: boolean }) {
  const { userId, spaceId, own, viewer, places } = props;
  switch (props.tab) {
    case "featured":
      return (
        <>
          <PinBoard userId={userId} spaceId={spaceId} viewer={viewer} editable={own} />
          {!wide && <About {...props} />}
          <Latest {...props} />
        </>
      );
    case "entries": return <Entries {...props} />;
    case "masks": return <Masks {...props} />;
    case "wall": return <Wall userId={userId} spaceId={spaceId} own={own} still={!!viewer} />;
    case "places":
      return places.length
        ? (
          <>
            {own && places.length > 1 && <CheckInCard />}
            {places.map((place) => <PlaceCard key={place.space.id} {...props} place={place} />)}
          </>
        )
        : <Empty icon="spaces" title={own ? "Aún no estás en ningún Entorno" : "Sin Entornos a la vista"} body={own ? "Únete a uno y aquí verás tu nivel, tu racha y tu rol." : "Puede que esté en sitios privados."} action={own ? { children: "Explorar Entornos", icon: "compass", href: routes.discover() } : undefined} />;
  }
}

function About({ userId, spaceId }: ProfileContentProps) {
  const router = useRouter(), { card, interests } = useAbout(userId, spaceId);
  const topics = interests.split(",").map((item) => item.trim()).filter(Boolean), links = card?.links ?? [];
  if (!topics.length && !links.length) return null;
  return (
    <View style={{ gap: 10 }}>
      {topics.length > 0 && (
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
          {topics.map((topic) => <Chip key={topic} onPress={() => router.push(routes.search(topic))}>{topic}</Chip>)}
        </View>
      )}
      {links.length > 0 && <LinkList links={links} />}
    </View>
  );
}

function Latest({ userId, spaceId, own, viewer, onTab }: ProfileContentProps) {
  const ids = useEntriesOf(userId, spaceId, viewer);
  if (!ids.length) return own ? null : <EmptyEntries own={false} spaceId={spaceId} />;
  return (
    <Section title="Lo último" action={ids.length > 2 ? <Button size="sm" variant="ghost" iconRight="chevronRight" onPress={() => onTab("entries")}>{`Ver las ${ids.length}`}</Button> : undefined}>
      {ids.slice(0, 2).map((id) => <EntryCard key={id} entryId={id} layout="compact" hideSpace={!!spaceId} />)}
    </Section>
  );
}
const EmptyEntries = ({ own, spaceId }: { own: boolean; spaceId: string | null }) => (
  <Empty
    icon="feather"
    title="Sin Entradas todavía"
    body={own ? "Lo que publiques aparecerá aquí." : "Cuando publique algo, lo verás aquí."}
    action={own ? { children: "Escribir una Entrada", icon: "edit", href: routes.compose(spaceId) } : undefined}
  />
);
const PAGE = 8;
function Entries({ userId, spaceId, own, viewer }: ProfileContentProps) {
  const ids = useEntriesOf(userId, spaceId, viewer);
  const [count, setCount] = useState(PAGE);
  if (!ids.length) return <EmptyEntries own={own} spaceId={spaceId} />;
  return (
    <View style={{ gap: 12 }}>
      {own && <Button size="sm" variant="glass" icon="edit" href={routes.compose(spaceId)}>Escribir una Entrada</Button>}
      {ids.slice(0, count).map((id) => <EntryCard key={id} entryId={id} layout="compact" hideSpace={!!spaceId} />)}
      {ids.length > count && <Button variant="glass" full onPress={() => setCount(count + PAGE)}>Ver más</Button>}
    </View>
  );
}

function Masks({ userId, spaceId, own, viewer }: ProfileContentProps) {
  const router = useRouter(), mySpaces = useMySpaces();
  const masks = useMasksOf(userId, spaceId, viewer);
  const [width, setWidth] = useState(0), [choosing, setChoosing] = useState(false);
  const columns = width >= 700 ? 4 : width >= 480 ? 3 : 2, card = Math.floor((width - 12 * (columns - 1)) / columns);
  const create = () => (spaceId ? router.push(routes.editMask(spaceId)) : setChoosing(true));
  return (
    <View style={{ gap: 14 }} onLayout={(event) => setWidth(event.nativeEvent.layout.width)}>
      {masks.length > 0 ? (
        <>
          <View style={{ flexDirection: "row", gap: 8 }}>
            {own && <Button size="sm" variant="glass" icon="plus" onPress={create}>Nueva Máscara</Button>}
            <Button size="sm" variant="ghost" iconRight="chevronRight" href={routes.masks(spaceId)}>Galería</Button>
          </View>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 12 }}>
            {width > 0 && masks.map((mask) => <MaskCard key={mask.id} mask={mask} width={card} onPress={() => router.push(routes.mask(mask.id))} />)}
          </View>
        </>
      ) : (
        <Empty
          icon="mask"
          title={own ? "Crea tu primer personaje" : "Sin Máscaras a la vista"}
          body={own ? (mySpaces.length ? "Dale nombre, rostro e historia." : "Cada Máscara vive en un Entorno. Únete a uno para empezar.") : "Todavía no enseña ningún personaje."}
          action={!own ? undefined : mySpaces.length ? { children: "Crear Máscara", icon: "plus", onPress: create } : { children: "Explorar Entornos", icon: "compass", href: routes.discover() }}
        />
      )}
      <Sheet open={choosing} onClose={() => setChoosing(false)} title="¿En qué Entorno?" subtitle="Cada Máscara vive en un Entorno.">
        {mySpaces.map((space) => (
          <Row
            key={space.id}
            title={space.name}
            left={<SpaceIcon space={space} size={40} />}
            onPress={() => {
              setChoosing(false);
              router.push(routes.editMask(space.id));
            }}
          />
        ))}
      </Sheet>
    </View>
  );
}

/** Visit of today to one Space. The protector of the streak counts here too. */
function OwnVisit({ spaceId }: { spaceId: string }) {
  const { visits, reward, done, busy, checkIn } = useVisits(spaceId);
  if (!visits.length) return null;
  return <Button size="sm" variant={done ? "glass" : "primary"} icon={done ? "check" : "calendarCheck"} disabled={done} loading={busy} onPress={() => void checkIn()}>{done ? "Hecho hoy" : `Fichar · +${reward}`}</Button>;
}
/** Level, streak and role of a person in one Space. The owner checks in from here. */
function PlaceCard({ place: { space, profile }, userId, own, viewer }: ProfileContentProps & { place: Place }) {
  const router = useRouter(), member = useMember(userId, space.id);
  const joined = profile && new Date(profile.joinedAt).toLocaleDateString("es-ES", { month: "long", year: "numeric" });
  const head = (
    <>
      <SpaceIcon space={space} size={44} />
      <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
        <T variant="subheading" numberOfLines={1}>{space.name}</T>
        <T variant="caption" tone="muted" numberOfLines={1}>{[profile?.name, joined && `desde ${joined}`].filter(Boolean).join(" · ") || "Miembro"}</T>
      </View>
    </>
  );
  const row = { flexDirection: "row", alignItems: "center", gap: 12 } as const;
  const badges = member.staff || member.role || member.titles.length > 0;
  return (
    <Card>
      {viewer ? <View style={row}>{head}</View> : (
        <Press label={own ? `Tu perfil en ${space.name}` : `Su perfil en ${space.name}`} pressScale={0.985} onPress={() => (own ? router.setParams({ space: space.id }) : router.push(routes.member(userId, space.id)))} style={row}>{head}</Press>
      )}
      {badges && (
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
          {member.staff && <RoleBadge role={staffRoles[member.staff]} />}
          {member.role && <RoleBadge role={member.role} />}
          {member.titles.map((title) => <Badge key={title.text} color={title.color}>{title.text}</Badge>)}
        </View>
      )}
      <LevelMeter spaceId={space.id} profile={profile} />
      {own && (
        <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8 }}>
          <OwnVisit spaceId={space.id} />
          <Button size="sm" variant="glass" icon="spaces" href={routes.space(space.id)}>Entrar</Button>
        </View>
      )}
    </Card>
  );
}
