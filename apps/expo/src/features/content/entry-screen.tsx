import { useEffect, useRef, useState, type ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { useLocalSearchParams } from "expo-router";
import { useRouter } from "@/hooks/use-router";
import { randomUUID } from "expo-crypto";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  canAccessChannel,
  canReadEntry,
  entryFormatOf,
  entryTags,
  entryUnlocked,
  lxBalance,
  quizScore,
  relatedEntries,
  unlockEntry,
  type MemberView,
  type SocialEntry,
} from "@nhur/domain";
import { useMember, useOwnerId, useSpace } from "@/data/social/selectors";
import { RoleName, topRole } from "@/features/channels/role-crest";
import { AuraLayer } from "@/features/profile/look";
import { openMemberSheet } from "@/features/profile/member-sheet";
import { Unavailable } from "@/features/safety";
import { useSocialActions, useSocialSelector, useSocialStatus } from "@/features/social/social-context";
import {
  AnimatedNumber,
  Badge,
  Button,
  Card,
  celebrate,
  Chip,
  Empty,
  Glass,
  Halo,
  Icon,
  IconButton,
  MemberAvatar,
  Notice,
  Press,
  Progress,
  Row,
  routes,
  Screen,
  ScreenHeader,
  ScrollRow,
  Section,
  Skeleton,
  T,
  ThemeScope,
  toast,
  useTheme,
  useWide,
} from "@/ui";
import { AuthorLine } from "./author-line";
import { CommentDock, placeKey, startWriting, stopWriting, useWriting, type CommentPlace } from "./comment-composer";
import { CommentThread } from "./comments";
import { useContentQuery } from "./derived";
import { useEntryReactions } from "./entry-actions";
import { EntryCard, entryCover } from "./entry-card";
import { EntryMenu } from "./entry-menu";
import { entryParts, type EntryParts } from "./entry-parts";
import { formatInfo } from "./formats";
import { LikeButton } from "./like-button";
import { AuthorEdge, AuthorWash } from "./living-cover";
import { PinButton } from "./pin-button";
import { Reader } from "./reader";

export function EntryScreen() {
  const { id, focus, comment } = useLocalSearchParams<{ id: string; focus?: string; comment?: string }>();
  const { ready } = useSocialStatus();
  const entry = useSocialSelector((s) => s.entries.find((item) => item.id === id && canReadEntry(s, item)));
  if (entry) return <EntryPage key={entry.id} entry={entry} startAtComments={focus === "comments" || !!comment} pointed={comment} />;
  return (
    <Screen title="Entrada" header={<ScreenHeader title="Entrada" />}>
      {ready ? (
        <Unavailable target={{ kind: "entry", id }}>
          <Empty
            icon="file"
            title="Esta Entrada no está disponible"
            body="Puede que se haya retirado o que pertenezca a un lugar al que no tienes acceso."
            action={{ children: "Ir a Inicio", href: routes.global() }}
          />
        </Unavailable>
      ) : (
        <View style={{ gap: 16 }}>
          <Skeleton height={240} radius={24} />
          <Skeleton width="70%" height={30} />
          <Skeleton /><Skeleton /><Skeleton width="55%" />
        </View>
      )}
    </Screen>
  );
}

function EntryPage({ entry, startAtComments, pointed }: { entry: SocialEntry; startAtComments: boolean; /** Comment that the link points to. */ pointed?: string }) {
  const router = useRouter(), space = useSpace(entry.spaceId), wide = useWide();
  const { plan, cosmetics } = useMember(entry.authorId, entry.spaceId, entry.authorName);
  const immersive = useTheme().light === "immersive";
  // The page carries the aura of whoever wrote it.
  const aura = cosmetics?.aura ?? (plan === "glow_up" || immersive ? "sparks" : undefined);
  const parts = entryParts(entry.body), format = entryFormatOf(entry), tags = entryTags(entry);
  const open = useSocialSelector((s) => entryUnlocked(s, entry));
  const channel = useSocialSelector((s) => s.channels.find((item) => item.id === entry.channelId && s.memberships.includes(item.spaceId) && canAccessChannel(s, item)));
  const related = useContentQuery(
    "related:" + entry.id,
    (s) => [s.entries, s.memberships, s.blocked],
    (s) => relatedEntries(s, entry).map((item) => item.id),
  );
  const [menu, setMenu] = useState(false);
  const place: CommentPlace = { target: "entry", targetId: entry.id, spaceId: entry.spaceId };
  const writing = useWriting((state) => state.writing?.place === placeKey(place));
  useEffect(() => stopWriting, []);
  const conversation = format === "question";
  const comments = <CommentThread docked target="entry" targetId={entry.id} spaceId={entry.spaceId} authorId={entry.authorId} pointed={pointed} title={conversation ? "Respuestas" : "Comentarios"} />;
  return (
    <>
      <Reader
        title={entry.title}
        spaceId={entry.spaceId}
        channelId={entry.channelId}
        entryId={entry.id}
        picture={entryCover(entry) ?? (format === "gallery" ? (parts.pictures[0]?.source ?? null) : null)}
        blocks={open ? parts.blocks : null}
        locked={<UnlockPanel entry={entry} />}
        startAfter={startAtComments}
        actions={<IconButton icon="more" label="Opciones" onPress={() => setMenu(true)} />}
        footer={writing || conversation ? <CommentDock place={place} /> : <ActionBar entry={entry} place={place} />}
        hero={
          <View style={{ gap: 10 }}>
            <View pointerEvents="none" style={{ position: "absolute", left: -16, right: -16, bottom: 0, height: 230 }}><AuraLayer aura={aura} height={230} /></View>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 7 }}>
              <Badge icon={formatInfo[format].icon}>{formatInfo[format].label}</Badge>
              {!!entry.category && <Badge color="#FFFFFF">{entry.category}</Badge>}
            </View>
            <T variant="display">{entry.title}</T>
          </View>
        }
        lead={
          <>
            <Byline plan={plan}>
              <AuthorLine userId={entry.authorId} name={entry.authorName} spaceId={entry.spaceId} createdAt={entry.createdAt} extra={format === "blog" && open ? `${parts.minutes} min de lectura` : undefined} size={46} />
            </Byline>
            <EntryState entry={entry} />
          </>
        }
        after={
          <>
            {/* The page opens where this block starts, so a link to a comment lands on it. */}
            {!!pointed && comments}
            {open && format === "quiz" && <QuizResult entry={entry} parts={parts} />}
            {open && entry.kind === "template" && <TemplateAction entry={entry} />}
            {tags.length > 0 && (
              <ScrollRow label="Etiquetas">
                {tags.map((tag) => <Chip key={tag} icon="hash" onPress={() => router.push(routes.search("#" + tag))}>{tag}</Chip>)}
              </ScrollRow>
            )}
            {conversation && <EndActions entry={entry} />}
            {!!channel && (
              <Card padded={false} style={{ padding: 6 }}>
                <Row icon="hash" title={channel.name} subtitle={`Sigue hablando en este Canal de ${space?.name}`} onPress={() => router.push(routes.chat(channel.id))} />
              </Card>
            )}
            {!wide && <AuthorCard entry={entry} />}
            {!pointed && comments}
            {!wide && related.length > 0 && (
              <Section title="Sigue leyendo">
                <ScrollRow label="Entradas relacionadas" gap={12} snap={280}>
                  {related.map((id) => <View key={id} style={{ width: 268 }}><EntryCard entryId={id} layout="cover" /></View>)}
                </ScrollRow>
              </Section>
            )}
          </>
        }
        aside={
          <>
            <AuthorCard entry={entry} />
            {related.length > 0 && (
              <Card style={{ padding: 10, gap: 4 }}>
                <T variant="subheading" style={{ paddingHorizontal: 8, paddingTop: 6 }}>Sigue leyendo</T>
                {related.map((id) => <EntryCard key={id} entryId={id} layout="compact" hideSpace />)}
              </Card>
            )}
          </>
        }
      />
      <ThemeScope spaceId={entry.spaceId}>
        <EntryMenu entry={entry} open={menu} onClose={() => setMenu(false)} onRemoved={() => (router.canGoBack() ? router.back() : router.replace(routes.global()))} />
      </ThemeScope>
    </>
  );
}

/** Who signs the page. The byline of a subscriber keeps the light of their plan. */
function Byline({ plan, children }: { plan: MemberView["plan"]; children: ReactNode }) {
  const theme = useTheme();
  if (plan === "free") return <View style={{ flexDirection: "row" }}>{children}</View>;
  return (
    <View style={{ borderRadius: theme.radius.lg, backgroundColor: theme.raised }}>
      <AuthorWash plan={plan} style={{ flexDirection: "row", padding: 12, borderRadius: theme.radius.lg }}>{children}</AuthorWash>
      <AuthorEdge plan={plan} radius={theme.radius.lg} />
    </View>
  );
}
/** What its author and the team need to know before reading. */
function EntryState({ entry }: { entry: SocialEntry }) {
  const notes: ReactNode[] = [];
  if (entry.reviewStatus === "pending") notes.push(<Notice key="review" tone="warning">Espera la revisión del Entorno. Solo la veis tú y su equipo.</Notice>);
  if (entry.reviewStatus === "hidden") notes.push(<Notice key="hidden" tone="danger">Oculta por moderación{entry.moderation ? `: ${entry.moderation.reason}` : "."}</Notice>);
  if (entry.collaborators?.length) notes.push(
    <View key="people" style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
      <Icon name="users" size={16} />
      <T variant="caption" tone="muted" style={{ flex: 1 }}>Con {entry.collaborators.map((person) => person.name).join(", ")}</T>
    </View>,
  );
  if (entry.editedAt) notes.push(
    <T key="edited" variant="caption" tone="faint">Editada el {new Date(entry.editedAt).toLocaleDateString("es-ES", { day: "numeric", month: "long", year: "numeric" })}</T>,
  );
  return notes.length ? <View style={{ gap: 10 }}>{notes}</View> : null;
}

function ActionBar({ entry, place }: { entry: SocialEntry; place: CommentPlace }) {
  const theme = useTheme(), insets = useSafeAreaInsets();
  const { liked, saved, like, save, share } = useEntryReactions(entry.id);
  return (
    <View pointerEvents="box-none" style={{ alignItems: "center", paddingHorizontal: 16, paddingTop: 8, paddingBottom: insets.bottom + 12 }}>
      <Glass overlay radius={theme.radius.xl} glow={0.25} style={s.bar}>
        <Press label="Escribir un comentario" onPress={() => startWriting(place, { mode: "new" })} style={[s.write, { backgroundColor: theme.fill, borderRadius: theme.radius.lg }]}>
          <T variant="callout" tone="muted" numberOfLines={1} style={{ flexShrink: 1 }}>Comentar</T>
        </Press>
        <LikeButton liked={liked} count={entry.likeCount ?? (liked ? 1 : 0)} what="esta Entrada" onToggle={(on) => void like(on)} />
        <IconButton icon="bookmark" label={saved ? "Quitar de Guardado" : "Guardar"} filled={saved} color={saved ? theme.accentInk : theme.inkMuted} onPress={() => void save()} />
        <IconButton icon="share" label="Compartir" color={theme.inkMuted} onPress={() => void share(entry)} />
        <PinButton pin={{ kind: "entry", id: entry.id }} />
      </Glass>
    </View>
  );
}
/** The same actions inside the page, for the Entries whose footer is the composer. */
function EndActions({ entry }: { entry: SocialEntry }) {
  const theme = useTheme(), { liked, saved, like, save, share } = useEntryReactions(entry.id);
  return (
    <View style={{ flexDirection: "row", alignItems: "center", marginHorizontal: -8 }}>
      <LikeButton liked={liked} count={entry.likeCount ?? (liked ? 1 : 0)} what="esta Entrada" onToggle={(on) => void like(on)} />
      <View style={{ flex: 1 }} />
      <PinButton pin={{ kind: "entry", id: entry.id }} />
      <IconButton icon="share" label="Compartir" color={theme.inkMuted} onPress={() => void share(entry)} />
      <IconButton icon="bookmark" label={saved ? "Quitar de Guardado" : "Guardar"} filled={saved} color={saved ? theme.accentInk : theme.inkMuted} onPress={() => void save()} />
    </View>
  );
}

function AuthorCard({ entry }: { entry: SocialEntry }) {
  const ownerId = useOwnerId(), { mutate } = useSocialActions();
  const member = useMember(entry.authorId, entry.spaceId, entry.authorName);
  const { following, bio, written } = useSocialSelector((s) => ({
    following: !!s.follows?.includes(entry.authorId),
    bio: s.spaceProfiles?.find((item) => item.userId === entry.authorId && item.spaceId === entry.spaceId)?.bio ?? "",
    written: s.entries.filter((item) => item.authorId === entry.authorId && canReadEntry(s, item)).length,
  }));
  const [busy, setBusy] = useState(false);
  async function follow() {
    setBusy(true);
    const result = await mutate({ type: "follow", userId: entry.authorId, on: !following });
    setBusy(false);
    if (!result.ok) toast.error(result.error.message);
  }
  return (
    <Card>
      <Press label={`Ver a ${member.name}`} pressScale={0.985} onPress={() => openMemberSheet(entry.authorId, entry.spaceId)} style={{ flexDirection: "row", alignItems: "center", gap: 13 }}>
        <MemberAvatar userId={entry.authorId} spaceId={entry.spaceId} name={entry.authorName} size={54} />
        <View style={{ flex: 1, gap: 2 }}>
          <T variant="caption" tone="muted">Escrita por</T>
          <RoleName name={member.name} role={topRole(member)} look={member.cosmetics?.name} variant="subheading" />
          <T variant="caption" tone="muted">{written === 1 ? "1 Entrada" : `${written.toLocaleString("es-ES")} Entradas`}</T>
        </View>
      </Press>
      {!!bio && <T variant="callout" tone="muted" numberOfLines={3}>{bio}</T>}
      {entry.authorId !== ownerId && (
        <Button full size="sm" variant={following ? "glass" : "primary"} icon={following ? "userCheck" : "userPlus"} loading={busy} onPress={() => void follow()}>{following ? "Siguiendo" : "Seguir"}</Button>
      )}
    </Card>
  );
}

const verdicts = [
  [1, "Pleno. No se te escapa nada."],
  [0.7, "Muy bien. Te sabes esto de sobra."],
  [0.4, "Buen intento. Repasa las explicaciones."],
  [0, "Hoy tocaba aprender algo nuevo."],
] as const;
function QuizResult({ entry, parts }: { entry: SocialEntry; parts: EntryParts }) {
  const { total, answered, right } = useSocialSelector((s) =>
    quizScore(parts.blocks, (s.votes ?? []).filter((vote) => vote.entryId === entry.id && vote.userId === s.ownerId)));
  const finished = total > 0 && answered === total, perfect = finished && right === total;
  const wasFinished = useRef(finished);
  useEffect(() => {
    if (perfect && !wasFinished.current) celebrate();
    wasFinished.current = finished;
  }, [finished, perfect]);
  if (!total) return null;
  return (
    <Card glow={finished ? 0.4 : 0} style={{ alignItems: "center", paddingVertical: 24 }}>
      {finished && <Halo size={260} strength={0.7} />}
      <Icon name={finished ? "trophy" : "quiz"} size={30} />
      <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
        <AnimatedNumber value={finished ? right : answered} variant="display" />
        <T variant="heading" tone="muted" accessibilityRole="none">de {total}</T>
      </View>
      <T variant="callout" tone="muted" align="center" accessibilityLiveRegion="polite">
        {finished ? verdicts.find(([minimum]) => right / total >= minimum)![1] : answered ? "Responde a todas para ver tu puntuación." : "Tu puntuación aparecerá aquí."}
      </T>
      <View style={{ width: "100%", maxWidth: 320 }}><Progress ratio={(finished ? right : answered) / total} label={finished ? "Aciertos" : "Preguntas respondidas"} /></View>
    </Card>
  );
}

function UnlockPanel({ entry }: { entry: SocialEntry }) {
  const { demo } = useSocialStatus(), { update } = useSocialActions();
  const balance = useSocialSelector((s) => lxBalance(s)), price = entry.unlockPrice ?? 0;
  const [busy, setBusy] = useState(false);
  async function unlock() {
    setBusy(true);
    const result = await update((s) => {
      const next = unlockEntry(s, entry.id, randomUUID(), new Date().toISOString());
      if (!next.ok) throw next.error;
      return next.value;
    });
    setBusy(false);
    if (result.ok) toast.success("Entrada desbloqueada.");
    else toast.error(result.error.message);
  }
  return (
    <Card glow={0.3} style={{ alignItems: "center", paddingVertical: 28 }}>
      <Icon name="lock" size={32} />
      <T variant="heading" align="center">Contenido desbloqueable</T>
      <T variant="callout" tone="muted" align="center">
        {demo ? `Cuesta ${price} LX de prueba. Tienes ${balance}.` : "Las compras con LX todavía no están disponibles."}
      </T>
      <Button icon="unlock" loading={busy} disabled={!demo || balance < price} onPress={() => void unlock()} style={{ alignSelf: "center" }}>{`Desbloquear por ${price} LX`}</Button>
    </Card>
  );
}
/** Copies the structure into a new draft. Paid parts are not copied by people who have not made them. */
function TemplateAction({ entry }: { entry: SocialEntry }) {
  const router = useRouter(), ownerId = useOwnerId(), { update } = useSocialActions();
  const [busy, setBusy] = useState(false);
  if (entry.authorId !== ownerId && /"type"\s*:\s*"locked"/.test(entry.body)) return null;
  async function use() {
    const id = randomUUID();
    setBusy(true);
    const result = await update((s) => ({
      ...s,
      drafts: [...s.drafts, {
        id,
        title: entry.title,
        body: entry.body,
        art: entry.art,
        spaceId: entry.spaceId && s.memberships.includes(entry.spaceId) ? entry.spaceId : null,
        channelId: null,
        updatedAt: new Date().toISOString(),
      }],
    }));
    setBusy(false);
    if (result.ok) router.push({ pathname: "/compose", params: { draft: id } });
    else toast.error(result.error.message);
  }
  return (
    <Card>
      <T variant="subheading">Esta Entrada es una plantilla</T>
      <T variant="callout" tone="muted">Ábrela en el editor y cámbiala a tu gusto. La original no se toca.</T>
      <Button icon="template" loading={busy} onPress={() => void use()}>Usar plantilla</Button>
    </Card>
  );
}
const s = StyleSheet.create({
  bar: { width: "100%", maxWidth: 480, flexDirection: "row", alignItems: "center", padding: 6 },
  write: { flex: 1, minHeight: 44, justifyContent: "center", paddingHorizontal: 15 },
});
