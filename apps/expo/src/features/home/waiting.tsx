import { useState, type ReactNode } from "react";
import { View } from "react-native";
import type { Href } from "expo-router";
import { hasConversationMark, messageLine, messageSpeaker } from "@nhur/domain";
import { useSpacePresence } from "@/data/realtime";
import { useConversationList, useMySpaces, useOwnerId, type ConversationSummary } from "@/data/social/selectors";
import { readNotices, useNotices } from "@/features/activity/notices";
import { useWaitingCases } from "@/features/governance";
import { openMemberSheet } from "@/features/profile/member-sheet";
import { StreakFlame } from "@/features/rewards/flame";
import { useVisits } from "@/features/rewards/use-visits";
import { useSignals } from "@/features/shell/unread";
import { useSocialSelector } from "@/features/social/social-context";
import { useSpacePowers } from "@/features/spaces/space-bits";
import { useRouter } from "@/hooks/use-router";
import { useText } from "@/i18n";
import { Button, Counter, Icon, MemberAvatar, Press, routes, SpaceIcon, T, ThemeScope, useTheme } from "@/ui";

const CHATS = 4, FACES = 6, DRAFT_DAYS = 14;
/** What speaks to this person, whoever is around and where they left off. Each line leads to its place, and nothing shows when nothing waits. */
export function Waiting() {
  const [now] = useState(() => Date.now()), { nav: t } = useText();
  const visits = useVisits(), notices = useNotices().filter((notice) => notice.unread), conversations = useConversationList(), { channels } = useSignals();
  const spaces = useMySpaces(), news = notices[0];
  // What the first line already tells does not need another one.
  const told = news?.reply?.to === "message" ? news.reply.conversationId : null;
  const waiting = useSocialSelector((s) =>
    conversations.filter((item) => item.id !== told && (item.kind === "channel" ? !!channels[item.id]?.calls : item.unread > 0 && !hasConversationMark(s, item.id, "muted")))).slice(0, CHATS);
  const draft = useSocialSelector((s) => s.drafts.filter((item) => !item.archived && now - Date.parse(item.updatedAt) < DRAFT_DAYS * 86_400_000).reduce<(typeof s.drafts)[number] | null>((last, item) => (!last || item.updatedAt > last.updatedAt ? item : last), null));
  const online = useOnline(), pending = visits.pending.length > 0;
  return (
    <View style={{ gap: 4 }}>
      <T variant="heading" style={{ marginBottom: 4 }}>{t.waiting}</T>
      {news && (
        <Line
          href={notices.length === 1 ? news.href : routes.notifications()}
          onOpen={notices.length === 1 ? () => readNotices(news.events) : undefined}
          left={news.people[0] ? <MemberAvatar userId={news.people[0].id} name={news.people[0].name} spaceId={news.spaceId} size={46} /> : <Mark icon="bell" />}
          title={news.text}
          detail={notices.length > 1 ? t.moreNotices(notices.length - 1) : (news.preview ?? "")}
          count={notices.length}
        />
      )}
      {waiting.map((item) => <ThemeScope key={item.id} spaceId={item.spaceId}><Chat chat={item} /></ThemeScope>)}
      {spaces.map((space) => <Team key={space.id} space={space} />)}
      {draft && <Line href={{ pathname: "/compose", params: { draft: draft.id } }} left={<Mark icon="feather" />} title={draft.title || t.untitled} detail={t.goOnDraft} />}
      {pending && (
        <View style={{ flexDirection: "row", alignItems: "center", gap: 13, minHeight: 58, paddingVertical: 6 }}>
          <View style={{ width: 46, alignItems: "center" }}><StreakFlame days={visits.streak} size={42} lit={false} /></View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <T variant="label" weight="semibold">{visits.streak ? t.days(visits.streak) : t.streak}</T>
            <T variant="caption" tone="muted">{visits.rescued ? t.streakSafe : visits.streak ? t.streakToday : t.streakStart}</T>
          </View>
          <Button size="sm" haptic="press" loading={visits.busy} onPress={() => void visits.checkIn()}>{t.checkIn}</Button>
        </View>
      )}
      {online.length > 0 && (
        <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 10, minHeight: 58, paddingTop: 8 }}>
          {online.slice(0, FACES).map(({ userId, spaceId }) => (
            <Press key={userId} label={t.seeOnline} hitSlop={6} pressScale={0.9} onPress={() => openMemberSheet(userId, spaceId)}>
              <MemberAvatar userId={userId} spaceId={spaceId} size={36} presence="online" />
            </Press>
          ))}
          <T variant="caption" tone="muted">{t.onlineNow(online.length)}</T>
        </View>
      )}
      {!news && !waiting.length && !draft && !pending && !online.length && <T variant="callout" tone="muted">{t.nothingWaits}</T>}
    </View>
  );
}
function Mark({ icon }: { icon: Parameters<typeof Icon>[0]["name"] }) {
  const theme = useTheme();
  return <View style={{ width: 46, height: 46, borderRadius: theme.radius.sm, alignItems: "center", justifyContent: "center", backgroundColor: theme.wash }}><Icon name={icon} size={21} color={theme.accentInk} /></View>;
}
function Line({ href, onOpen, left, title, detail, count = 0 }: { href: Href; onOpen?: () => void; left: ReactNode; title: string; detail: string; count?: number }) {
  const theme = useTheme(), router = useRouter();
  return (
    <Press
      label={[title, detail].filter(Boolean).join(". ")}
      role="link"
      pressScale={0.985}
      hoverStyle={{ backgroundColor: theme.fill }}
      onPress={() => { onOpen?.(); router.push(href); }}
      style={{ minHeight: 58, flexDirection: "row", alignItems: "center", gap: 13, paddingVertical: 6, borderRadius: theme.radius.md }}
    >
      {left}
      <View style={{ flex: 1, minWidth: 0 }}>
        <T variant="label" weight="semibold" numberOfLines={2}>{title}</T>
        {!!detail && <T variant="caption" tone="muted" numberOfLines={1}>{detail}</T>}
      </View>
      {count > 0 && <Counter value={count} />}
    </Press>
  );
}
function Chat({ chat }: { chat: ConversationSummary }) {
  const space = useMySpaces().find((item) => item.id === chat.spaceId);
  const line = useSocialSelector((s) => (chat.last ? `${chat.kind === "direct" ? "" : `${messageSpeaker(chat.last)}: `}${messageLine(s, chat.last)}` : ""));
  return (
    <Line
      href={routes.chat(chat.id)}
      left={space ? <SpaceIcon space={space} size={46} /> : <MemberAvatar userId={chat.id.replace(/^dm:/, "")} name={chat.name} size={46} />}
      title={space ? `${chat.name} · ${space.name}` : chat.name}
      detail={line}
      count={chat.unread}
    />
  );
}
/** Cases of a Space that this person looks after. */
function Team({ space }: { space: Parameters<typeof useWaitingCases>[0] }) {
  const { moderate } = useSpacePowers(space), cases = useWaitingCases(space), { nav: t } = useText();
  if (!moderate || !cases) return null;
  return <Line href={routes.spaceModeration(space.id)} left={<Mark icon="shield" />} title={t.casesWaiting(cases)} detail={t.teamOf(space.name)} count={cases} />;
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
