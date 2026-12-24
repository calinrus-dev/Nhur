import { useState, type ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { useRouter } from "expo-router";
import {
  canReadEntry,
  entryFormatOf,
  entryRating,
  entryTags,
  entryUnlocked,
  isPlainRating,
  quizScore,
  type ContentRating,
  type EntryFormat,
  type PictureRef,
  type SocialEntry,
} from "@nhur/domain";
import { LinkCard } from "@/blocks/renderer/block-renderer";
import { PictureMosaic } from "@/blocks/renderer/gallery-block";
import { QuestionBlock } from "@/blocks/renderer/question-block";
import { RatingBadge, useRating, useVeil, VeilPanel, type VeilInfo } from "@/features/safety";
import { useMember, useOwnerId, useSpace } from "@/data/social/selectors";
import { useSocialSelector } from "@/features/social/social-context";
import { Badge, Button, Glass, gradient, Icon, IconButton, MemberName, Notice, Picture, Press, Progress, routes, ScrollRow, T, ThemeScope, useTheme } from "@/ui";
import { AuthorLine } from "./author-line";
import { useEntryReactions } from "./entry-actions";
import { EntryMenu } from "./entry-menu";
import { entryParts, type EntryParts } from "./entry-parts";
import { counted, formatInfo, shortTime } from "./formats";
import { LikeButton } from "./like-button";
import { AuthorEdge, AuthorWash, LivingCover } from "./living-cover";
import { PinButton } from "./pin-button";

type Layout = "card" | "compact" | "cover";
const ownCover = (entry: Pick<SocialEntry, "cover" | "art">): PictureRef | null => entry.cover ?? (entry.art ? `asset:${entry.art}` : null);
/** Cover for anywhere that does not draw a veil. One with a warning has none. */
export const entryCover = (entry: Pick<SocialEntry, "cover" | "art" | "rating">): PictureRef | null => (isPlainRating(entry.rating) ? ownCover(entry) : null);
/** Its first picture, when it can be shown without asking. */
const firstPicture = ({ pictures }: EntryParts) => pictures.find((picture) => isPlainRating(picture.rating))?.source;

/** Preview of an Entry for feeds, Space homes and profiles. Renders nothing when it cannot be read. */
export function EntryCard({ entryId, layout = "card", hideSpace = false }: { entryId: string; layout?: Layout; hideSpace?: boolean }) {
  const { entry, open } = useSocialSelector((s) => {
    const found = s.entries.find((item) => item.id === entryId);
    return found && canReadEntry(s, found) ? { entry: found, open: entryUnlocked(s, found) } : { entry: undefined, open: false };
  });
  // Among its own kind the place has already been accepted; outside it, what the place asks for counts too.
  const rating = useRating((s) => (entry && !hideSpace ? entryRating(s, entry) : entry?.rating));
  const veil = useVeil(`entry:${entryId}`, rating, entry?.authorId === useOwnerId());
  // Keeps its id: rows are reused for other Entries while scrolling.
  const [menu, setMenu] = useState({ id: "", open: false });
  if (!entry) return null;
  const parts = entryParts(entry.body);
  const props = { entry, parts, open, hideSpace, rating, veil, onMenu: () => setMenu({ id: entry.id, open: true }) };
  return (
    <ThemeScope spaceId={entry.spaceId}>
      {layout === "compact" ? <CompactCard {...props} /> : layout === "cover" ? <CoverCard {...props} /> : <FullCard {...props} />}
      {menu.id === entry.id && <EntryMenu entry={entry} open={menu.open} onClose={() => setMenu({ id: entry.id, open: false })} />}
    </ThemeScope>
  );
}

interface CardProps { entry: SocialEntry; parts: EntryParts; open: boolean; hideSpace: boolean; rating?: ContentRating; veil: VeilInfo; onMenu: () => void }
const excerptOf = ({ entry, parts, open, veil }: CardProps) => (veil.covered ? "" : open ? parts.excerpt : `Contenido desbloqueable por ${entry.unlockPrice} LX.`);

function FullCard(props: CardProps) {
  const { entry, parts, open, hideSpace, rating, veil, onMenu } = props;
  const theme = useTheme(), router = useRouter();
  const { plan } = useMember(entry.authorId, entry.spaceId, entry.authorName);
  const { liked, saved, like, save, share } = useEntryReactions(entry.id);
  const format = entryFormatOf(entry), cover = veil.covered ? null : ownCover(entry), tags = entryTags(entry);
  const go = () => router.push(routes.entry(entry.id));
  return (
    <Glass solid lit={plan === "glow_up" ? false : undefined} glow={entry.coverStyle === "glow" || (plan === "glow_up" && theme.light === "immersive") ? 0.35 : 0} style={{ overflow: "hidden" }}>
      <AuthorWash plan={plan} style={{ flexDirection: "row", alignItems: "center", gap: 4, paddingLeft: 14, paddingRight: 6, paddingTop: 12, paddingBottom: 10 }}>
        <AuthorLine userId={entry.authorId} name={entry.authorName} spaceId={entry.spaceId} createdAt={entry.createdAt} extra={entry.editedAt ? "editada" : format === "blog" && open && parts.minutes > 1 ? `${parts.minutes} min` : undefined} hideSpace={hideSpace} />
        <IconButton icon="more" label={`Opciones de ${entry.title}`} color={theme.inkMuted} onPress={onMenu} />
      </AuthorWash>
      {entry.reviewStatus && entry.reviewStatus !== "published" && (
        <View style={{ paddingHorizontal: 14, paddingBottom: 12 }}>
          <Notice tone="warning">{entry.reviewStatus === "pending" ? "Espera la revisión del Entorno." : `Oculta por moderación${entry.moderation ? `: ${entry.moderation.reason}` : "."}`}</Notice>
        </View>
      )}
      <Press role="link" label={`${formatInfo[format].label}: ${entry.title}`} pressScale={0.99} hoverStyle={{ backgroundColor: theme.fill }} onPress={go} onLongPress={onMenu}>
        {!!cover && format !== "gallery" && (
          <LivingCover source={cover} focus={parts.focus} alive={plan === "glow_up" || theme.light === "immersive"} style={{ aspectRatio: 1.85, maxHeight: 340, width: "100%" }} />
        )}
        <View style={{ gap: 7, paddingHorizontal: 16, paddingTop: cover && format !== "gallery" ? 14 : 2, paddingBottom: 12 }}>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
            {format !== "blog" && <Badge icon={formatInfo[format].icon}>{formatInfo[format].label}</Badge>}
            {!veil.covered && <RatingBadge rating={rating} />}
          </View>
          <T variant="heading" numberOfLines={3}>{entry.title}</T>
          {!!excerptOf(props) && <T variant="callout" tone="muted" numberOfLines={cover ? 2 : 4}>{excerptOf(props)}</T>}
        </View>
      </Press>
      {veil.covered && <View style={{ paddingHorizontal: 14, paddingBottom: 12 }}><VeilPanel rating={rating!} state={veil.state} onOpen={veil.toggle} /></View>}
      {open && !veil.covered && <FormatPreview entry={entry} parts={parts} format={format} onOpen={go} />}
      {veil.lifted && <Button size="sm" variant="ghost" icon="eyeOff" style={{ marginHorizontal: 8 }} onPress={veil.toggle}>Volver a tapar</Button>}
      {tags.length > 0 && (
        <View style={{ paddingHorizontal: 16, paddingBottom: 8 }}>
          <ScrollRow label="Etiquetas" gap={14}>
            {tags.map((tag) => (
              <Press key={tag} role="link" label={`Buscar ${tag}`} hitSlop={8} haptic="select" onPress={() => router.push(routes.search("#" + tag))}>
                <T variant="caption" weight="medium" tone="muted">#{tag}</T>
              </Press>
            ))}
          </ScrollRow>
        </View>
      )}
      <View style={{ flexDirection: "row", alignItems: "center", paddingHorizontal: 8, paddingBottom: 6 }}>
        <LikeButton key={entry.id} liked={liked} count={entry.likeCount ?? (liked ? 1 : 0)} what="esta Entrada" onToggle={(on) => void like(on)} />
        <Press label={entry.commentCount ? counted(entry.commentCount, "comentario", "comentarios") : "Comentar"} onPress={() => router.push({ pathname: "/entry", params: { id: entry.id, focus: "comments" } })} style={s.action}>
          <Icon name="chat" size={20} />
          {!!entry.commentCount && <T variant="label" tone="muted">{entry.commentCount.toLocaleString("es-ES")}</T>}
        </Press>
        <View style={{ flex: 1 }} />
        <PinButton pin={{ kind: "entry", id: entry.id }} />
        <IconButton icon="share" label="Compartir" color={theme.inkMuted} onPress={() => void share(entry)} />
        <IconButton icon="bookmark" label={saved ? "Quitar de Guardado" : "Guardar"} filled={saved} color={saved ? theme.accentInk : theme.inkMuted} onPress={() => void save()} />
      </View>
      <AuthorEdge plan={plan} radius={theme.radius.lg} />
    </Glass>
  );
}

function FormatPreview({ entry, parts, format, onOpen }: { entry: SocialEntry; parts: EntryParts; format: EntryFormat; onOpen: () => void }) {
  let content: ReactNode = null;
  const first = parts.questions[0];
  if (format === "gallery" && parts.pictures.length) content = <PictureMosaic pictures={parts.pictures} max={4} height={170} onOpen={onOpen} />;
  else if (format === "poll" && first) content = <QuestionBlock key={entry.id} flat question={first.question} blockId={first.blockId} entryId={entry.id} />;
  else if (format === "quiz" && first) content = <QuizSummary entry={entry} parts={parts} onOpen={onOpen} />;
  else if (format === "link" && parts.link) content = <LinkCard url={parts.link.url} label={parts.link.label} />;
  return content && <View style={{ paddingHorizontal: 14, paddingBottom: 12 }}>{content}</View>;
}
function QuizSummary({ entry, parts, onOpen }: { entry: SocialEntry; parts: EntryParts; onOpen: () => void }) {
  const theme = useTheme();
  const { total, answered, right } = useSocialSelector((s) =>
    quizScore(parts.blocks, (s.votes ?? []).filter((vote) => vote.entryId === entry.id && vote.userId === s.ownerId)));
  const finished = answered === total;
  return (
    <Press label={finished ? `Ver mi resultado: ${right} de ${total}` : answered ? "Seguir el cuestionario" : "Empezar el cuestionario"} onPress={onOpen} pressScale={0.985} style={{ flexDirection: "row", alignItems: "center", gap: 13, minHeight: 60, padding: 12, borderRadius: theme.radius.md, borderCurve: "continuous", backgroundColor: theme.fill }}>
      <Icon name={finished ? "trophy" : "quiz"} size={22} color={theme.accentInk} />
      <View style={{ flex: 1, gap: 7 }}>
        <T variant="label" weight="semibold">{finished ? `Has acertado ${right} de ${total}` : answered ? `Llevas ${answered} de ${total}` : counted(total, "pregunta", "preguntas")}</T>
        {answered > 0 && <Progress ratio={(finished ? right : answered) / total} height={5} label="Progreso del cuestionario" />}
      </View>
      <T variant="label" weight="semibold" tone="accent">{finished ? "Repasar" : answered ? "Seguir" : "Jugar"}</T>
    </Press>
  );
}

function CompactCard(props: CardProps) {
  const { entry, parts, hideSpace, rating, veil, onMenu } = props;
  const theme = useTheme(), router = useRouter(), space = useSpace(entry.spaceId);
  const member = useMember(entry.authorId, entry.spaceId, entry.authorName);
  const format = entryFormatOf(entry), cover = veil.covered ? null : ownCover(entry) ?? firstPicture(parts);
  return (
    <Press
      role="link"
      label={`${formatInfo[format].label}: ${entry.title}, de ${member.name}`}
      pressScale={0.985}
      hoverStyle={{ backgroundColor: theme.fill }}
      onPress={() => router.push(routes.entry(entry.id))}
      onLongPress={onMenu}
      style={{ flexDirection: "row", alignItems: "center", gap: 13, padding: 8, borderRadius: theme.radius.md, borderCurve: "continuous" }}
    >
      <View style={{ width: 68, height: 68, borderRadius: theme.radius.sm, borderCurve: "continuous", overflow: "hidden", alignItems: "center", justifyContent: "center", backgroundColor: theme.fill }}>
        {cover ? <Picture source={cover} focus={parts.focus} style={StyleSheet.absoluteFill} /> : <Icon name={veil.covered ? "eyeOff" : formatInfo[format].icon} size={24} color={theme.accentInk} />}
      </View>
      <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
        {!hideSpace && !!space && <T variant="micro" weight="semibold" tone="accent" numberOfLines={1}>{space.name}</T>}
        <T variant="label" weight="semibold" numberOfLines={2}>{entry.title}</T>
        <View style={s.byline}>
          <MemberName name={member.name} look={member.cosmetics?.name} variant="caption" weight="medium" tone="muted" style={{ flexShrink: 1 }} />
          <T variant="caption" tone="muted" style={{ flexShrink: 0 }}>· {shortTime(entry.createdAt)}</T>
        </View>
        <RatingBadge rating={rating} />
      </View>
      <Tally entry={entry} />
    </Press>
  );
}
function Tally({ entry, color, row = false }: { entry: SocialEntry; color?: string; row?: boolean }) {
  const theme = useTheme(), ink = color ?? theme.inkMuted;
  return (
    <View style={row ? { flexDirection: "row", gap: 8 } : { alignItems: "flex-end", gap: 4 }}>
      {!!entry.likeCount && <View style={s.tally}><T variant="caption" color={ink}>{entry.likeCount.toLocaleString("es-ES")}</T><Icon name="heart" size={13} color={ink} /></View>}
      {!!entry.commentCount && <View style={s.tally}><T variant="caption" color={ink}>{entry.commentCount.toLocaleString("es-ES")}</T><Icon name="chat" size={13} color={ink} /></View>}
    </View>
  );
}

function CoverCard(props: CardProps) {
  const { entry, parts, hideSpace, rating, veil, onMenu } = props;
  const theme = useTheme(), router = useRouter(), space = useSpace(entry.spaceId);
  const member = useMember(entry.authorId, entry.spaceId, entry.authorName);
  const format = entryFormatOf(entry);
  return (
    <Press
      role="link"
      label={`${formatInfo[format].label}: ${entry.title}, de ${member.name}`}
      pressScale={0.98}
      onPress={() => router.push(routes.entry(entry.id))}
      onLongPress={onMenu}
      style={{ width: "100%", height: 230, borderRadius: theme.radius.lg, borderCurve: "continuous", overflow: "hidden", justifyContent: "flex-end", borderWidth: 1, borderColor: theme.line }}
    >
      <LivingCover source={veil.covered ? null : ownCover(entry) ?? firstPicture(parts)} focus={parts.focus} alive={member.plan === "glow_up" || theme.light === "immersive"} style={StyleSheet.absoluteFill} />
      <View style={[StyleSheet.absoluteFill, gradient("linear-gradient(180deg, rgba(0, 0, 0, 0.05) 20%, rgba(0, 0, 0, 0.82) 100%)")]} />
      <View style={{ gap: 5, padding: 16 }}>
        <T variant="micro" weight="semibold" color="#FFFFFF" numberOfLines={1}>
          {[formatInfo[format].label, hideSpace ? "" : space?.name].filter(Boolean).join(" · ")}
        </T>
        <T variant="heading" color="#FFFFFF" numberOfLines={3}>{entry.title}</T>
        <RatingBadge rating={rating} style={{ backgroundColor: "rgba(0, 0, 0, 0.6)" }} />
        <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
          <View style={[s.byline, { flex: 1 }]}>
            <MemberName name={member.name} look={theme.scheme === "dark" ? member.cosmetics?.name : undefined} variant="caption" color="#FFFFFF" style={{ flexShrink: 1 }} />
            <T variant="caption" color="rgba(255, 255, 255, 0.82)">· {shortTime(entry.createdAt)}</T>
          </View>
          <Tally entry={entry} color="#FFFFFF" row />
        </View>
      </View>
      <AuthorEdge plan={member.plan} radius={theme.radius.lg} />
    </Press>
  );
}
const s = StyleSheet.create({
  action: { minHeight: 44, minWidth: 44, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 7, paddingHorizontal: 8 },
  byline: { flexDirection: "row", alignItems: "center", gap: 4, minWidth: 0 },
  tally: { flexDirection: "row", alignItems: "center", gap: 4 },
});
