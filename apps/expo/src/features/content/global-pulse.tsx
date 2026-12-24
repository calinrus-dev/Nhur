import { useState, type ReactNode } from "react";
import { View } from "react-native";
import { useRouter, type Href } from "expo-router";
import { feedEntries, hasConversationMark, messageLine, messageSpeaker, relativeTime } from "@nhur/domain";
import { useSpacePresence } from "@/data/realtime";
import { useConversationList, useMySpaces, useOwnerId, type ConversationSummary } from "@/data/social/selectors";
import { readNotices, useNotices } from "@/features/activity/notices";
import { openMemberSheet } from "@/features/profile/member-sheet";
import { StreakFlame } from "@/features/rewards/flame";
import { daysText } from "@/features/rewards/streaks";
import { useVisits } from "@/features/rewards/use-visits";
import { useSignals } from "@/features/shell/unread";
import { useSocialSelector } from "@/features/social/social-context";
import { useDevicePrefs } from "@/hooks/use-device-prefs";
import { Button, Card, Counter, Icon, MemberAvatar, Press, routes, ScrollRow, SpaceIcon, T, ThemeScope } from "@/ui";
import { useContentQuery } from "./derived";
import { counted } from "./formats";

const CHATS = 5, FACES = 4, DRAFT_DAYS = 14;

/** What has happened since the last visit and where to go on. One short row, gone when there is nothing. */
export function Pulse() {
  const since = useDevicePrefs((prefs) => prefs.since);
  const [now] = useState(() => Date.now());
  const added = useContentQuery(
    "since:" + since,
    (s) => [s.entries, s.spaces, s.memberships, s.blocked],
    (s) => (since ? feedEntries(s).filter((entry) => entry.authorId !== s.ownerId && Date.parse(entry.createdAt) > since).length : 0),
  );
  const visits = useVisits(), notices = useNotices().filter((notice) => notice.unread);
  const conversations = useConversationList();
  const { channels } = useSignals();
  const news = notices[0];
  // What the first tile already tells does not need another one.
  const told = news?.reply?.to === "message" ? news.reply.conversationId : null;
  const waiting = useSocialSelector((s) =>
    conversations.filter((item) => item.id !== told && (item.kind === "channel" ? !!channels[item.id]?.calls : item.unread > 0 && !hasConversationMark(s, item.id, "muted")))).slice(0, CHATS);
  const draft = useSocialSelector((s) => s.drafts.filter((item) => !item.archived && now - Date.parse(item.updatedAt) < DRAFT_DAYS * 86_400_000).reduce<(typeof s.drafts)[number] | null>((last, item) => (!last || item.updatedAt > last.updatedAt ? item : last), null));
  const online = useOnline();
  const pending = visits.pending.length > 0;
  if (!news && !waiting.length && !draft && !online.length && !pending) return null;
  return (
    <View style={{ gap: 10 }}>
      <View style={{ flexDirection: "row", alignItems: "baseline", gap: 8 }}>
        <T variant="subheading">{since ? "Desde tu última visita" : "Por dónde seguir"}</T>
        {!!since && <T variant="caption" tone="muted" numberOfLines={1} style={{ flexShrink: 1 }}>{[relativeTime(new Date(since).toISOString(), now).toLowerCase(), added > 0 && counted(added, "Entrada nueva", "Entradas nuevas")].filter(Boolean).join(" · ")}</T>}
      </View>
      <ScrollRow label="Por dónde seguir" gap={10}>
        {news && (
          <Tile
            label={`${counted(notices.length, "aviso nuevo", "avisos nuevos")}. ${news.text}`}
            href={notices.length === 1 ? news.href : routes.notifications()}
            onOpen={notices.length === 1 ? () => readNotices(news.events) : undefined}
            left={news.people[0] ? <MemberAvatar userId={news.people[0].id} name={news.people[0].name} spaceId={news.spaceId} size={42} /> : <Icon name="bell" size={24} />}
            title={news.text}
            detail={notices.length > 1 ? `y ${counted(notices.length - 1, "aviso más", "avisos más")}` : (news.preview ?? "Ábrelo para verlo")}
          />
        )}
        {waiting.map((item) => <ThemeScope key={item.id} spaceId={item.spaceId}><ChatTile chat={item} /></ThemeScope>)}
        {pending && (
          <Card style={{ width: TILE, height: HEIGHT, flexDirection: "row", alignItems: "center", gap: 10, padding: 10 }}>
            <StreakFlame days={visits.streak} size={42} lit={false} />
            <View style={{ flex: 1, minWidth: 0 }}>
              <T variant="label" weight="semibold" numberOfLines={1}>{visits.streak ? daysText(visits.streak) : "Tu racha"}</T>
              <T variant="caption" tone="muted" numberOfLines={1}>{visits.rescued ? "Protegida" : visits.streak ? "Sigue hoy" : "Empieza hoy"}</T>
            </View>
            <Button size="sm" loading={visits.busy} onPress={() => void visits.checkIn()}>Fichar</Button>
          </Card>
        )}
        {online.length > 0 && (
          <Card style={{ height: HEIGHT, justifyContent: "center", gap: 6, paddingVertical: 8, paddingHorizontal: 12 }}>
            <T variant="caption" tone="muted">{counted(online.length, "persona conectada", "personas conectadas")}</T>
            <View style={{ flexDirection: "row", gap: 8 }}>
              {online.slice(0, FACES).map(({ userId, spaceId }) => <Face key={userId} userId={userId} spaceId={spaceId} />)}
            </View>
          </Card>
        )}
        {draft && (
          <Tile
            label={`Seguir con el borrador ${draft.title || "sin título"}`}
            href={{ pathname: "/compose", params: { draft: draft.id } }}
            left={<Icon name="feather" size={24} />}
            title={draft.title || "Sin título"}
            detail="Sigue con tu borrador"
          />
        )}
      </ScrollRow>
    </View>
  );
}
const TILE = 236, HEIGHT = 76;
function Tile({ label, href, onOpen, left, title, detail, right }: { label: string; href: Href; onOpen?: () => void; left: ReactNode; title: string; detail: string; right?: ReactNode }) {
  const router = useRouter();
  return (
    <Press label={label} role="link" onPress={() => { onOpen?.(); router.push(href); }} style={{ width: TILE }}>
      <Card style={{ height: HEIGHT, flexDirection: "row", alignItems: "center", gap: 11, padding: 11 }}>
        {left}
        <View style={{ flex: 1, minWidth: 0 }}>
          <T variant="label" weight="semibold" numberOfLines={1}>{title}</T>
          <T variant="caption" tone="muted" numberOfLines={1}>{detail}</T>
        </View>
        {right}
      </Card>
    </Press>
  );
}
function ChatTile({ chat }: { chat: ConversationSummary }) {
  const space = useMySpaces().find((item) => item.id === chat.spaceId);
  const line = useSocialSelector((s) => (chat.last ? `${chat.kind === "direct" ? "" : `${messageSpeaker(chat.last)}: `}${messageLine(s, chat.last)}` : ""));
  return (
    <Tile
      label={`${chat.name}${space ? `, ${space.name}` : ""}. ${counted(chat.unread, "mensaje nuevo", "mensajes nuevos")}`}
      href={routes.chat(chat.id)}
      left={space ? <SpaceIcon space={space} size={42} /> : <MemberAvatar userId={chat.id.replace(/^dm:/, "")} name={chat.name} size={42} />}
      title={chat.name}
      detail={line}
      right={<Counter value={chat.unread} />}
    />
  );
}
function Face({ userId, spaceId }: { userId: string; spaceId: string }) {
  return (
    <Press label="Ver a esta persona, conectada ahora" hitSlop={6} pressScale={0.9} onPress={() => openMemberSheet(userId, spaceId)}>
      <MemberAvatar userId={userId} spaceId={spaceId} size={32} presence="online" />
    </Press>
  );
}
/** People connected in the first three Spaces, once each. */
function useOnline() {
  const [first, second, third] = useMySpaces(), ownerId = useOwnerId();
  const blocked = useSocialSelector((s) => s.blocked);
  const rooms = [[first, useSpacePresence(first?.id)], [second, useSpacePresence(second?.id)], [third, useSpacePresence(third?.id)]] as const;
  const found = new Map<string, string>();
  for (const [space, people] of rooms)
    if (space) for (const [userId, status] of Object.entries(people)) if (status === "online" && userId !== ownerId && !blocked.includes(userId) && !found.has(userId)) found.set(userId, space.id);
  return [...found].map(([userId, spaceId]) => ({ userId, spaceId }));
}
