import { createContext, useContext, useState, type PropsWithChildren, type ReactNode } from "react";
import { Linking, View } from "react-native";
import { useRouter } from "@/hooks/use-router";
import {
  canReadEntry,
  homeSectionNames,
  type HomeSection,
  type HomeSectionKind,
  type SocialSpace,
  type SocialState,
} from "@nhur/domain";
import { withAlpha } from "@nhur/ui";
import { useIsMember, useMember } from "@/data/social/selectors";
import { useSpacePresence, type PresenceStatus } from "@/data/realtime";
import { ChannelHighlights } from "@/features/channels/channel-list";
import { EntryCard } from "@/features/content/entry-card";
import { openMemberSheet } from "@/features/profile/member-sheet";
import { CheckInCard } from "@/features/rewards";
import { useSocialSelector } from "@/features/social/social-context";
import {
  Button, Card, Chip, Empty, Icon, IconButton, MemberAvatar, Picture, Press, Reveal, routes, Row, ScrollRow,
  Section, Sheet, T, toast, useTheme, useWide, type IconName,
} from "@/ui";
import { countLabel, iconOr, useSpaceProfiles } from "./space-bits";

export const sectionIcons: Record<HomeSectionKind, IconName> = {
  announcement: "megaphone", featured: "sparkles", latest: "feather", channels: "hash", wiki: "books",
  members: "users", checkin: "calendarCheck", links: "link", text: "type", gallery: "images",
};
/** What a member comes back for every day. It goes first, whatever place the rest of Home gives it. */
export const dailyKinds: readonly HomeSectionKind[] = ["channels", "checkin"];
/** Sections that read well in the narrow column of wide screens. */
export const asideKinds: readonly HomeSectionKind[] = ["checkin", "members", "links"];

const OrderContext = createContext(0);
/** Entrance of a section. It lives inside each one, so a section without content leaves no gap. */
function Block({ children }: PropsWithChildren) {
  return <Reveal index={useContext(OrderContext)}>{children}</Reveal>;
}
interface SectionProps {
  section: HomeSection;
  space: SocialSpace;
  canDesign: boolean;
  /** Opens the tab with every Entry. */
  onEntries: () => void;
}
export function HomeSectionView({ index, ...props }: SectionProps & { index: number }) {
  const Body = views[props.section.kind];
  return (
    <OrderContext.Provider value={index}>
      <Body {...props} />
    </OrderContext.Provider>
  );
}
const titleOf = (section: HomeSection) => section.title?.trim() || homeSectionNames[section.kind];

/** Only the people who design the Space see that a section is waiting for content. */
function Waiting({ section, space, canDesign, hint }: SectionProps & { hint: string }) {
  if (!canDesign) return null;
  return (
    <Block>
      <Card padded={false}>
        <Row icon={sectionIcons[section.kind]} title={titleOf(section)} subtitle={hint} right={<Button size="sm" variant="ghost" href={routes.spaceStudio(space.id)}>Editar</Button>} />
      </Card>
    </Block>
  );
}

function Announcement(props: SectionProps) {
  const { section } = props, theme = useTheme();
  if (!section.text?.trim() && !section.image) return <Waiting {...props} hint="Escribe el anuncio en el estudio." />;
  return (
    <Block>
      <Card glow={0.45} padded={false}>
        {!!section.image && <Picture source={section.image} style={{ width: "100%", height: 168 }} />}
        <View style={{ flexDirection: "row", gap: 13, padding: 16 }}>
          <View style={{ width: 40, height: 40, borderRadius: theme.radius.sm, alignItems: "center", justifyContent: "center", backgroundColor: theme.washStrong }}>
            <Icon name="megaphone" size={20} color={theme.accentInk} />
          </View>
          <View style={{ flex: 1, gap: 5 }}>
            <T variant="heading">{titleOf(section)}</T>
            {!!section.text && <T tone="muted" selectable>{section.text}</T>}
          </View>
        </View>
      </Card>
    </Block>
  );
}

function Entries({ ids, layout, title }: { ids: string[]; layout: HomeSection["layout"]; title: string }) {
  const wide = useWide();
  if (layout === "carousel")
    return (
      <ScrollRow label={title} gap={12} snap={292}>
        {ids.map((id) => <View key={id} style={{ width: 280 }}><EntryCard entryId={id} layout="cover" hideSpace /></View>)}
      </ScrollRow>
    );
  if (layout === "grid")
    return (
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 12 }}>
        {ids.map((id) => <View key={id} style={{ width: wide ? "31%" : "47%", flexGrow: 1 }}><EntryCard entryId={id} layout="cover" hideSpace /></View>)}
      </View>
    );
  return <View style={{ gap: 12 }}>{ids.map((id) => <EntryCard key={id} entryId={id} layout={layout === "banner" ? "cover" : "card"} hideSpace />)}</View>;
}
function Featured(props: SectionProps) {
  const { section, space } = props;
  const ids = useSocialSelector((s) =>
    (section.entryIds ?? []).filter((id) => s.entries.some((entry) => entry.id === id && entry.spaceId === space.id && canReadEntry(s, entry))),
  );
  if (!ids.length) return <Waiting {...props} hint="Elige las Entradas que quieres destacar." />;
  return <Block><Section title={titleOf(section)}><Entries ids={ids} layout={section.layout ?? "carousel"} title={titleOf(section)} /></Section></Block>;
}
const newestEntries = (state: SocialState, spaceId: string) =>
  state.entries
    .filter((entry) => entry.spaceId === spaceId && entry.kind !== "template" && (entry.reviewStatus ?? "published") === "published" && canReadEntry(state, entry))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

function Latest({ section, space, onEntries }: SectionProps) {
  const member = useIsMember(space.id), layout = section.layout ?? "list";
  const count = layout === "list" ? 3 : 6;
  const ids = useSocialSelector((s) => newestEntries(s, space.id).slice(0, count + 1).map((entry) => entry.id));
  if (!ids.length && !member) return null;
  return (
    <Block>
      <Section title={titleOf(section)} action={ids.length > 0 && <Button size="sm" variant="ghost" onPress={onEntries}>Ver todas</Button>}>
        {ids.length ? <Entries ids={ids.slice(0, count)} layout={layout} title={titleOf(section)} /> : <FirstEntry space={space} />}
      </Section>
    </Block>
  );
}
function FirstEntry({ space }: { space: SocialSpace }) {
  return (
    <Card>
      <T variant="subheading">Todavía no hay Entradas</T>
      <T variant="callout" tone="muted">Estrena el Entorno con una historia, una imagen o una pregunta.</T>
      <Button icon="feather" size="sm" href={routes.compose(space.id)}>Escribir la primera</Button>
    </Card>
  );
}

const PAGE = 12;
const orders = [{ value: "new", label: "Recientes" }, { value: "liked", label: "Más queridas" }, { value: "talked", label: "Más comentadas" }] as const;
type Order = (typeof orders)[number]["value"];
/** Every Entry of a Space. */
export function SpaceEntries({ space }: { space: SocialSpace }) {
  const member = useIsMember(space.id);
  const [order, setOrder] = useState<Order>("new"), [count, setCount] = useState(PAGE);
  const ids = useSocialSelector((s) => {
    const entries = newestEntries(s, space.id);
    // Sorting is stable, so a tie leaves the newest first.
    if (order === "liked") entries.sort((a, b) => (b.likeCount ?? 0) - (a.likeCount ?? 0));
    if (order === "talked") entries.sort((a, b) => (b.commentCount ?? 0) - (a.commentCount ?? 0));
    return entries.map((entry) => entry.id);
  });
  if (!ids.length)
    return member ? <FirstEntry space={space} /> : <Empty icon="feather" title="Todavía no hay Entradas" body="Únete y escribe la primera." />;
  return (
    <View style={{ width: "100%", maxWidth: 760, alignSelf: "center", gap: 14 }}>
      <ScrollRow label="Orden de las Entradas">
        {orders.map((item) => <Chip key={item.value} selected={item.value === order} onPress={() => setOrder(item.value)}>{item.label}</Chip>)}
      </ScrollRow>
      {ids.slice(0, count).map((id) => <EntryCard key={id} entryId={id} hideSpace />)}
      {ids.length > count && <Button variant="glass" full onPress={() => setCount(count + PAGE)}>Ver más</Button>}
    </View>
  );
}

/** The whole list lives in its own tab. Home brings what has moved, and the wide layout already has it at the side. */
function Channels({ section, space }: SectionProps) {
  const member = useIsMember(space.id);
  const count = useSocialSelector((s) => s.channels.filter((channel) => channel.spaceId === space.id && !channel.archivedAt).length);
  if (!count) return null;
  if (!member)
    return (
      <Block>
        <Card padded={false}>
          <Row icon="lock" title={countLabel(count, "Canal te espera", "Canales te esperan")} subtitle="Únete para leer y participar." />
        </Card>
      </Block>
    );
  return (
    <Block>
      <Section title={titleOf(section)} action={<Button size="sm" variant="ghost" href={routes.channels(space.id)}>{`Ver los ${count}`}</Button>}>
        <ChannelHighlights spaceId={space.id} />
      </Section>
    </Block>
  );
}

function Wiki({ section, space }: SectionProps) {
  const theme = useTheme(), member = useIsMember(space.id);
  const categories = useSocialSelector((s) =>
    (s.wikiCategories ?? []).filter((category) => category.spaceId === space.id && !category.parentId).sort((a, b) => a.position - b.position),
  );
  const pages = useSocialSelector((s) =>
    (s.wikiPages ?? [])
      .filter((page) => page.spaceId === space.id && page.status === "approved")
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
      .slice(0, 3),
  );
  if (!categories.length && !pages.length)
    return member ? (
      <Block>
        <Card padded={false}>
          <Row icon="books" title={titleOf(section)} subtitle="Aún está en blanco. Escribe la primera página." right={<Button size="sm" variant="ghost" href={routes.editWikiPage(space.id)}>Empezar</Button>} />
        </Card>
      </Block>
    ) : null;
  return (
    <Block>
      <Section title={titleOf(section)} action={<Button size="sm" variant="ghost" href={routes.wiki(space.id)}>Abrir</Button>}>
        {categories.length > 0 && (
          <ScrollRow label={`Categorías de ${titleOf(section)}`} gap={12} snap={150}>
            {categories.map((category) => (
              <Press key={category.id} label={category.name} href={routes.wiki(space.id, category.id)} style={{ width: 138, height: 104, padding: 12, justifyContent: "space-between", borderRadius: theme.radius.md, borderCurve: "continuous", overflow: "hidden", borderWidth: 1, borderColor: theme.line, backgroundColor: theme.surface }}>
                {!!category.cover && (
                  <>
                    <Picture source={category.cover} style={{ position: "absolute", inset: 0 }} />
                    <View style={{ position: "absolute", inset: 0, backgroundColor: withAlpha(theme.canvas, 0.66) }} />
                  </>
                )}
                <Icon name={iconOr(category.icon, "book")} size={22} color={theme.accentInk} />
                <T variant="label" weight="semibold" numberOfLines={2}>{category.name}</T>
              </Press>
            ))}
          </ScrollRow>
        )}
        {pages.length > 0 && <PageRows pages={pages} />}
      </Section>
    </Block>
  );
}
function PageRows({ pages }: { pages: { id: string; title: string; summary: string }[] }) {
  const router = useRouter();
  return (
    <Card padded={false} style={{ gap: 0, padding: 4 }}>
      {pages.map((page) => <Row key={page.id} icon="file" title={page.title} subtitle={page.summary} onPress={() => router.push(routes.wikiPage(page.id))} />)}
    </Card>
  );
}

function Members({ section, space }: SectionProps) {
  const presence = useSpacePresence(space.id), profiles = useSpaceProfiles(space.id), wide = useWide();
  const ids = [...new Set([...Object.keys(presence), ...profiles.map((profile) => profile.userId), ...(space.ownerId ? [space.ownerId] : [])])]
    .sort((a, b) => Number(presence[b] === "online") - Number(presence[a] === "online"))
    .slice(0, 12);
  if (!ids.length) return null;
  const people = ids.map((id) => <Person key={id} userId={id} spaceId={space.id} presence={presence[id]} />);
  return (
    <Block>
      <Section title={titleOf(section)} action={<Button size="sm" variant="ghost" href={routes.spaceMembers(space.id)}>Ver todos</Button>}>
        {wide ? <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 12 }}>{people}</View> : <ScrollRow label={titleOf(section)} gap={12} snap={86}>{people}</ScrollRow>}
      </Section>
    </Block>
  );
}
function Person({ userId, spaceId, presence }: { userId: string; spaceId: string; presence?: PresenceStatus }) {
  const member = useMember(userId, spaceId);
  return (
    <Press label={`${member.name}${presence === "online" ? ", en línea" : ""}`} onPress={() => openMemberSheet(userId, spaceId)} style={{ width: 74, alignItems: "center", gap: 8, paddingVertical: 4 }}>
      <MemberAvatar userId={userId} spaceId={spaceId} size={54} presence={presence} />
      <T variant="caption" align="center" numberOfLines={/\s/.test(member.name) ? 2 : 1}>{member.name}</T>
    </Press>
  );
}

function CheckIn({ space }: SectionProps) {
  const member = useIsMember(space.id);
  return member ? <Block><CheckInCard spaceId={space.id} /></Block> : null;
}

function Links(props: SectionProps) {
  const { section } = props;
  if (!section.links?.length) return <Waiting {...props} hint="Añade los enlaces que importan aquí." />;
  return (
    <Block>
      <Section title={titleOf(section)}>
        <Card padded={false} style={{ gap: 0, padding: 4 }}>
          {section.links.map((link, index) => (
            <Row
              key={index}
              icon={iconOr(link.icon, "link")}
              title={link.label}
              subtitle={link.url.replace(/^https:\/\/(www\.)?/, "").replace(/\/$/, "")}
              right={<Icon name="external" size={17} />}
              onPress={() => void Linking.openURL(link.url).catch(() => toast.error("No se ha podido abrir el enlace."))}
            />
          ))}
        </Card>
      </Section>
    </Block>
  );
}
function TextBlock(props: SectionProps) {
  const { section } = props;
  if (!section.text?.trim()) return <Waiting {...props} hint="Escribe el texto en el estudio." />;
  return (
    <Block>
      <Card>
        {!!section.title?.trim() && <T variant="heading">{section.title}</T>}
        <T selectable>{section.text}</T>
      </Card>
    </Block>
  );
}
function Gallery(props: SectionProps) {
  const { section } = props, theme = useTheme(), wide = useWide();
  const [open, setOpen] = useState<number | null>(null);
  const images = section.images ?? [];
  if (!images.length) return <Waiting {...props} hint="Añade imágenes en el estudio." />;
  const picture = (index: number, height: number) => (
    <Press label={`Ampliar imagen ${index + 1} de ${images.length}`} onPress={() => setOpen(index)} style={{ height, borderRadius: theme.radius.md, borderCurve: "continuous", overflow: "hidden" }}>
      <Picture source={images[index]} style={{ flex: 1 }} />
    </Press>
  );
  const step = (by: number) => open !== null && setOpen((open + by + images.length) % images.length);
  let content: ReactNode;
  if (section.layout === "grid")
    content = (
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
        {images.map((image, index) => <View key={image + index} style={{ width: wide ? "31%" : "47%", flexGrow: 1 }}>{picture(index, 132)}</View>)}
      </View>
    );
  else if (section.layout === "list" || section.layout === "banner")
    content = <View style={{ gap: 10 }}>{images.map((image, index) => <View key={image + index}>{picture(index, 200)}</View>)}</View>;
  else
    content = (
      <ScrollRow label={titleOf(section)} gap={12} snap={232}>
        {images.map((image, index) => <View key={image + index} style={{ width: 220 }}>{picture(index, 150)}</View>)}
      </ScrollRow>
    );
  return (
    <Block>
      <Section title={titleOf(section)}>
        {content}
        <Sheet open={open !== null} onClose={() => setOpen(null)} title={titleOf(section)} subtitle={open === null ? undefined : `${open + 1} de ${images.length}`}>
          <Picture source={images[open ?? 0]} fit="contain" label={`Imagen ${(open ?? 0) + 1}`} style={{ height: 380, borderRadius: theme.radius.md }} />
          {images.length > 1 && (
            <View style={{ flexDirection: "row", justifyContent: "center", gap: 20 }}>
              <IconButton icon="chevronLeft" label="Imagen anterior" variant="glass" onPress={() => step(-1)} />
              <IconButton icon="chevronRight" label="Imagen siguiente" variant="glass" onPress={() => step(1)} />
            </View>
          )}
        </Sheet>
      </Section>
    </Block>
  );
}
const views: Record<HomeSectionKind, (props: SectionProps) => ReactNode> = {
  announcement: Announcement, featured: Featured, latest: Latest, channels: Channels, wiki: Wiki,
  members: Members, checkin: CheckIn, links: Links, text: TextBlock, gallery: Gallery,
};
