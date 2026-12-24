import { useState } from "react";
import { Linking, StyleSheet, View } from "react-native";
import { useRouter } from "@/hooks/use-router";
import { canReadEntry, canReadWikiPage, entryRating, pinKey, pinSpace, placedRating, profilePins, viewerState, visibleSpace, type PictureRef, type ProfilePin, type ProfileViewer, type SocialState } from "@nhur/domain";
import { mixHex, withAlpha } from "@nhur/ui";
import { useOwnerId } from "@/data/social/selectors";
import { useContentQuery } from "@/features/content/derived";
import { entryCover } from "@/features/content/entry-card";
import { entryParts } from "@/features/content/entry-parts";
import { useRating, useVeil, VeilPanel, type VeilInfo } from "@/features/safety";
import { useSocialSelector } from "@/features/social/social-context";
import { Badge, Button, gradient, Icon, Picture, Press, Reveal, routes, Section, Sheet, spaceCover, SpaceIcon, T, toast, useTheme, type IconName } from "@/ui";
import { visibleMask } from "./mask-parts";
import { PinEditor } from "./pin-editor";

export const pinKinds: Record<ProfilePin["kind"], { label: string; icon: IconName }> = {
  entry: { label: "Entrada", icon: "feather" },
  mask: { label: "Máscara", icon: "mask" },
  wiki: { label: "Wiki", icon: "book" },
  space: { label: "Entorno", icon: "spaces" },
  image: { label: "Imagen", icon: "image" },
  quote: { label: "Cita", icon: "quote" },
  link: { label: "Enlace", icon: "link" },
};

/** Whether whoever `state` belongs to can see what the pin points to. */
export function canSeePin(state: SocialState, pin: ProfilePin) {
  switch (pin.kind) {
    case "entry": return state.entries.some((entry) => entry.id === pin.id && canReadEntry(state, entry));
    case "mask": return !!state.masks?.some((mask) => mask.id === pin.id && visibleMask(state, mask));
    case "wiki": return !!state.wikiPages?.some((page) => page.id === pin.id && canReadWikiPage(state, page));
    case "space": return state.spaces.some((space) => space.id === pin.id && visibleSpace(state, space));
    default: return true;
  }
}
export const viewerKey = (viewer: ProfileViewer | null) => (viewer ? viewer.kind + (viewer.kind === "member" ? viewer.spaceId : "") : "");
/** Inside a Space the mosaic leaves out what belongs to other Spaces. */
export const usePins = (userId: string, spaceId: string | null, viewer: ProfileViewer | null) =>
  useContentQuery<ProfilePin[]>(
    `pins:${userId}:${spaceId}:${viewerKey(viewer)}`,
    (s) => [s.profile, s.spaceProfiles, s.entries, s.masks, s.wikiPages, s.spaces, s.memberships, s.channels, s.blocked],
    (s) => {
      const seen = viewerState(s, viewer);
      return profilePins(s, userId).filter((pin) => canSeePin(seen, pin) && (!spaceId || [spaceId, null].includes(pinSpace(s, pin) ?? null)));
    },
  );

const shade = gradient("linear-gradient(180deg, rgba(0, 0, 0, 0) 22%, rgba(0, 0, 0, 0.55) 62%, rgba(0, 0, 0, 0.88) 100%)");
interface TileProps { onLongPress?: () => void }
/** Picture that fills the tile, with its words on the lower part. */
function PictureTile({ picture, height, icon, kind, title, detail, onPress, onLongPress }: TileProps & { picture: PictureRef | null; height: number; icon: IconName; kind: string; title?: string; detail?: string; onPress: () => void }) {
  const theme = useTheme();
  return (
    <Press label={[kind, title, detail].filter(Boolean).join(". ")} onPress={onPress} onLongPress={onLongPress} style={{ height, borderRadius: theme.radius.lg, borderCurve: "continuous", overflow: "hidden", borderWidth: 1, borderColor: theme.line, justifyContent: "flex-end" }}>
      <Picture source={picture} style={StyleSheet.absoluteFill} />
      {!!title && <View style={[StyleSheet.absoluteFill, shade]} />}
      {!!title && (
        <View style={{ padding: 12, gap: 3 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 5 }}>
            <Icon name={icon} size={12} color="rgba(255, 255, 255, 0.85)" />
            <T variant="micro" weight="semibold" color="rgba(255, 255, 255, 0.85)" numberOfLines={1} style={{ flexShrink: 1 }}>{kind}</T>
          </View>
          <T variant="label" weight="semibold" color="#FFFFFF" numberOfLines={3}>{title}</T>
          {!!detail && <T variant="caption" color="rgba(255, 255, 255, 0.82)" numberOfLines={2}>{detail}</T>}
        </View>
      )}
    </Press>
  );
}
/** Its page is where it can be uncovered. */
function CoveredTile({ veil, height, onPress }: { veil: VeilInfo; height: number; onPress: () => void }) {
  const theme = useTheme();
  return <VeilPanel small rating={veil.rating!} state={veil.state} onOpen={onPress} style={{ height, borderRadius: theme.radius.lg }} />;
}
function EntryTile({ id, onLongPress }: TileProps & { id: string }) {
  const router = useRouter();
  const entry = useSocialSelector((s) => s.entries.find((item) => item.id === id));
  const veil = useVeil(`entry:${id}`, useRating((s) => entry && entryRating(s, entry)), entry?.authorId === useOwnerId());
  if (!entry) return null;
  if (veil.covered) return <CoveredTile veil={veil} height={184} onPress={() => router.push(routes.entry(id))} />;
  return <PictureTile picture={entryCover(entry) ?? entryParts(entry.body).pictures[0]?.source ?? null} height={184} icon="feather" kind={entry.category ?? "Entrada"} title={entry.title} onPress={() => router.push(routes.entry(id))} onLongPress={onLongPress} />;
}
function MaskTile({ id, onLongPress }: TileProps & { id: string }) {
  const router = useRouter();
  const mask = useSocialSelector((s) => s.masks?.find((item) => item.id === id));
  const veil = useVeil(`mask:${id}`, useRating((s) => mask && placedRating(s, mask)), mask?.ownerId === useOwnerId());
  if (!mask) return null;
  if (veil.covered) return <CoveredTile veil={veil} height={216} onPress={() => router.push(routes.mask(id))} />;
  return (
    <View style={{ borderRadius: 24, boxShadow: `0 6px 22px ${withAlpha(mask.color, 0.28)}` }}>
      <PictureTile picture={mask.avatar ?? mask.cover} height={216} icon="mask" kind="Máscara" title={mask.name} detail={mask.tagline} onPress={() => router.push(routes.mask(id))} onLongPress={onLongPress} />
    </View>
  );
}
function WikiTile({ id, onLongPress }: TileProps & { id: string }) {
  const router = useRouter();
  const page = useSocialSelector((s) => s.wikiPages?.find((item) => item.id === id));
  const space = useSocialSelector((s) => s.spaces.find((item) => item.id === page?.spaceId));
  const veil = useVeil(`wiki:${id}`, useRating((s) => page && placedRating(s, page)), page?.authorId === useOwnerId());
  if (!page) return null;
  if (veil.covered) return <CoveredTile veil={veil} height={156} onPress={() => router.push(routes.wikiPage(id))} />;
  return <PictureTile picture={page.cover ?? (space ? spaceCover(space) : null)} height={156} icon="book" kind={space ? `Wiki · ${space.name}` : "Wiki"} title={page.title} onPress={() => router.push(routes.wikiPage(id))} onLongPress={onLongPress} />;
}
function SpaceTile({ id, onLongPress }: TileProps & { id: string }) {
  const theme = useTheme(), router = useRouter();
  const space = useSocialSelector((s) => s.spaces.find((item) => item.id === id));
  if (!space) return null;
  return (
    <Press label={`Entorno ${space.name}`} onPress={() => router.push(routes.space(id))} onLongPress={onLongPress} style={{ borderRadius: theme.radius.lg, borderCurve: "continuous", overflow: "hidden", borderWidth: 1, borderColor: theme.line, backgroundColor: theme.raised }}>
      <Picture source={spaceCover(space)} style={{ height: 58 }} />
      <View style={{ padding: 12, paddingTop: 0, gap: 4 }}>
        <View style={{ marginTop: -20 }}><SpaceIcon space={space} size={40} /></View>
        <T variant="label" weight="semibold" numberOfLines={1}>{space.name}</T>
        <T variant="caption" tone="muted" numberOfLines={2}>{space.presentation?.tagline ?? space.description}</T>
      </View>
    </Press>
  );
}
function QuoteTile({ pin, onLongPress }: TileProps & { pin: Extract<ProfilePin, { kind: "quote" }> }) {
  const theme = useTheme();
  const body = (
    <>
      <Icon name="quote" size={18} color={theme.accentInk} />
      <T variant={pin.text.length < 90 ? "subheading" : "callout"} selectable={!onLongPress}>{pin.text}</T>
      {!!pin.author && <T variant="caption" tone="muted">{pin.author}</T>}
    </>
  );
  const style = [{ gap: 8, padding: 15, borderRadius: theme.radius.lg, borderCurve: "continuous" as const, borderLeftWidth: 3, borderLeftColor: theme.accent, backgroundColor: mixHex(theme.raised, theme.accent, 0.08) }];
  return onLongPress ? <Press label={`Cita: ${pin.text}`} onPress={onLongPress} style={style}>{body}</Press> : <View style={style}>{body}</View>;
}
export const openLink = (url: string) => void Linking.openURL(url).catch(() => toast.error("No se pudo abrir el enlace."));
function LinkTile({ pin, onLongPress }: TileProps & { pin: Extract<ProfilePin, { kind: "link" }> }) {
  const theme = useTheme();
  return (
    <Press role="link" label={`${pin.label}. Abre ${pin.url}`} onPress={() => openLink(pin.url)} onLongPress={onLongPress} style={{ flexDirection: "row", alignItems: "center", gap: 10, padding: 13, borderRadius: theme.radius.lg, borderCurve: "continuous", borderWidth: 1, borderColor: theme.line, backgroundColor: theme.raised }}>
      <Icon name="link" size={18} color={theme.accentInk} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <T variant="label" weight="semibold" numberOfLines={2}>{pin.label}</T>
        <T variant="caption" tone="muted" numberOfLines={1}>{pin.url.replace(/^https?:\/\/(www\.)?/i, "").split("/")[0]}</T>
      </View>
    </Press>
  );
}
function ImageTile({ pin, onLongPress }: TileProps & { pin: Extract<ProfilePin, { kind: "image" }> }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <PictureTile picture={pin.picture} height={172} icon="image" kind="Imagen" title={pin.caption} onPress={() => setOpen(true)} onLongPress={onLongPress} />
      <Sheet open={open} onClose={() => setOpen(false)} title={pin.caption || "Imagen"}>
        <Picture source={pin.picture} label={pin.caption} fit="contain" style={{ width: "100%", aspectRatio: 1, borderRadius: 16 }} />
      </Sheet>
    </>
  );
}
function PinTile({ pin, onLongPress }: TileProps & { pin: ProfilePin }) {
  switch (pin.kind) {
    case "entry": return <EntryTile id={pin.id} onLongPress={onLongPress} />;
    case "mask": return <MaskTile id={pin.id} onLongPress={onLongPress} />;
    case "wiki": return <WikiTile id={pin.id} onLongPress={onLongPress} />;
    case "space": return <SpaceTile id={pin.id} onLongPress={onLongPress} />;
    case "image": return <ImageTile pin={pin} onLongPress={onLongPress} />;
    case "quote": return <QuoteTile pin={pin} onLongPress={onLongPress} />;
    case "link": return <LinkTile pin={pin} onLongPress={onLongPress} />;
  }
}

const tall = (pin: ProfilePin) =>
  pin.kind === "quote" ? 70 + Math.ceil(pin.text.length / 18) * 22 : { entry: 184, mask: 216, wiki: 156, space: 140, image: 172, link: 66 }[pin.kind];
/** Each piece goes to the shortest column, so the order is kept from top to bottom. */
function inColumns(pins: readonly ProfilePin[], count: number) {
  const columns = Array.from({ length: count }, () => ({ height: 0, pins: [] as ProfilePin[] }));
  for (const pin of pins) {
    const shortest = columns.reduce((low, column) => (column.height < low.height ? column : low));
    shortest.pins.push(pin);
    shortest.height += tall(pin) + 10;
  }
  return columns.map((column) => column.pins);
}

/** What a person keeps at the top of their profile. The owner arranges it here. */
export function PinBoard({ userId, spaceId, viewer, editable }: { userId: string; spaceId: string | null; viewer: ProfileViewer | null; editable: boolean }) {
  const theme = useTheme();
  const pins = usePins(userId, spaceId, viewer);
  const [width, setWidth] = useState(0), [editing, setEditing] = useState(false);
  if (!pins.length && !editable) return null;
  const edit = () => setEditing(true);
  return (
    <Section title="Destacado" action={editable && pins.length > 0 ? <Button size="sm" variant="ghost" icon="edit" onPress={edit}>Organizar</Button> : undefined}>
      <View onLayout={(event) => setWidth(event.nativeEvent.layout.width)}>
        {pins.length ? (
          <View style={{ flexDirection: "row", gap: 10 }}>
            {inColumns(pins, pins.length === 1 ? 1 : width >= 620 ? 3 : 2).map((column, side) => (
              <View key={side} style={{ flex: 1, minWidth: 0, gap: 10 }}>
                {column.map((pin, index) => (
                  <Reveal key={pinKey(pin)} index={index * 2 + side}>
                    <PinTile pin={pin} onLongPress={editable ? edit : undefined} />
                  </Reveal>
                ))}
              </View>
            ))}
          </View>
        ) : (
          <Press label="Fijar algo en tu perfil" onPress={edit} style={{ alignItems: "center", gap: 10, padding: 24, borderRadius: theme.radius.lg, borderWidth: 1.5, borderStyle: "dashed", borderColor: theme.lineStrong }}>
            <View style={{ flexDirection: "row", gap: 6, flexWrap: "wrap", justifyContent: "center" }}>
              {Object.values(pinKinds).map((kind) => <Badge key={kind.label} icon={kind.icon}>{kind.label}</Badge>)}
            </View>
            <T variant="label" weight="semibold">Pon aquí lo que te define</T>
            <T variant="caption" tone="muted" align="center">Es lo primero que se ve de ti.</T>
          </Press>
        )}
      </View>
      {editable && <PinEditor open={editing} onClose={() => setEditing(false)} />}
    </Section>
  );
}
