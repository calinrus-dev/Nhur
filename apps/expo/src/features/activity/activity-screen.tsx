import { useState } from "react";
import { View } from "react-native";
import Animated, { LinearTransition } from "react-native-reanimated";
import { useRouter } from "@/hooks/use-router";
import { relativeTime } from "@nhur/domain";
import { useSpace } from "@/data/social/selectors";
import { openMeasure } from "@/features/governance";
import { counted } from "@/features/content/formats";
import { MainHeader } from "@/features/shell/headers";
import { useSocialSelector } from "@/features/social/social-context";
import { useText } from "@/i18n";
import { Button, Card, Empty, Icon, IconButton, MemberAvatar, PageTabs, Press, Row, Screen, Section, Sheet, SpaceIcon, SwipeRow, T, ThemeScope, toast, useTheme, type IconName } from "@/ui";
import { readAllNotices, readNotices, unreadNotices, useNoticeEvents, useNotices, type ActivityNotice, type NoticeKind } from "./notices";
import { Outbox } from "./outbox";
import { QuickReply } from "./quick-reply";

export const noticeIcons: Record<NoticeKind, IconName> = { reply: "reply", mention: "at", reaction: "heart", comment: "chat", moderation: "gavel", wiki: "book", direct: "chats" };
type Filter = "all" | "replies" | "comments" | "reactions" | "team";
const filters: { value: Filter; label: string; icon?: IconName; kinds: NoticeKind[] }[] = [
  { value: "all", label: "Todo", kinds: [] },
  { value: "replies", label: "Para ti", icon: "reply", kinds: ["reply", "mention"] },
  { value: "comments", label: "Comentarios", icon: "chat", kinds: ["comment"] },
  { value: "reactions", label: "Reacciones", icon: "heart", kinds: ["reaction"] },
  { value: "team", label: "Del equipo", icon: "shield", kinds: ["moderation", "wiki"] },
];
const shows = (filter: Filter, { kind }: ActivityNotice) => filter === "all" || !!filters.find((item) => item.value === filter)?.kinds.includes(kind);

export function ActivityScreen() {
  const [filter, setFilter] = useState<Filter>("all"), [replying, setReplying] = useState<string | null>(null);
  const notices = useNotices(), events = useNoticeEvents();
  const shown = notices.filter((notice) => shows(filter, notice));
  const fresh = shown.filter((notice) => notice.unread), seen = shown.filter((notice) => !notice.unread);
  const unread = notices.some((notice) => notice.unread), { nav: t } = useText();
  const list = (items: ActivityNotice[]) => <Places notices={items} replying={replying} onReply={setReplying} />;
  return (
    <Screen
      title={t.places.notifications}
      dock
      header={<MainHeader title={t.places.notifications} right={unread && <Button size="sm" variant="ghost" icon="checkAll" onPress={() => readAllNotices(events)}>Marcar todo</Button>} />}
      sticky={
        <PageTabs
          label="Qué avisos ver"
          value={filter}
          onChange={setFilter}
          options={filters.map(({ value, label, icon }) => ({ value, label, icon, badge: notices.filter((notice) => notice.unread && shows(value, notice)).length }))}
        />
      }
    >
      <Waiting />
      {fresh.length > 0 && <Section title="Nuevo">{list(fresh)}</Section>}
      {seen.length > 0 && <Section title={fresh.length ? "Antes" : "Ya visto"}>{list(seen)}</Section>}
      {!shown.length && (
        <Empty icon="bell" title={filter === "all" ? "Todo al día" : "Nada por aquí"} body={filter === "all" ? "Aquí verás respuestas, menciones, reacciones y lo que pase en tus Entornos." : "Prueba con otro filtro."} />
      )}
    </Screen>
  );
}

/** Only appears while something has not reached the server. */
function Waiting() {
  const [open, setOpen] = useState(false);
  const waiting = useSocialSelector((s) => s.outbox.length), failed = useSocialSelector((s) => s.outbox.filter((item) => item.status === "failed").length);
  return (
    <>
      {waiting > 0 && (
        <Card style={{ padding: 6 }}>
          <Row icon={failed ? "alert" : "upload"} danger={failed > 0} title={failed ? counted(failed, "envío necesita que lo revises", "envíos necesitan que los revises") : counted(waiting, "cambio por enviar", "cambios por enviar")} onPress={() => setOpen(true)} />
        </Card>
      )}
      <Sheet open={open} onClose={() => setOpen(false)} title="Pendientes de enviar"><Outbox onLeave={() => setOpen(false)} /></Sheet>
    </>
  );
}

interface ListProps { notices: ActivityNotice[]; replying: string | null; onReply: (id: string | null) => void }
/** One card for each Space, in the order of its latest notice. */
function Places({ notices, ...list }: ListProps) {
  const places = new Map<string | null, ActivityNotice[]>();
  for (const notice of notices) places.set(notice.spaceId, [...(places.get(notice.spaceId) ?? []), notice]);
  return (
    <View style={{ gap: 14 }}>
      {[...places].map(([spaceId, items]) => (
        <ThemeScope key={spaceId ?? "global"} spaceId={spaceId}><Place spaceId={spaceId} notices={items} {...list} /></ThemeScope>
      ))}
    </View>
  );
}
const SHOWN = 6;
function Place({ spaceId, notices, replying, onReply }: ListProps & { spaceId: string | null }) {
  const theme = useTheme(), space = useSpace(spaceId);
  const [all, setAll] = useState(false);
  return (
    <Card style={{ padding: 8, gap: 2 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 9, paddingHorizontal: 8, paddingVertical: 6 }}>
        {space ? <SpaceIcon space={space} size={24} /> : <Icon name="global" size={18} />}
        <T variant="label" weight="semibold" tone="muted" numberOfLines={1} style={{ flex: 1 }}>{space?.name ?? "Global y directos"}</T>
      </View>
      {(all ? notices : notices.slice(0, SHOWN)).map((notice) => (
        <Animated.View key={notice.id} layout={theme.motion ? LinearTransition.duration(180) : undefined}>
          <NoticeRow notice={notice} replying={replying === notice.id} onReply={(on) => onReply(on ? notice.id : null)} />
        </Animated.View>
      ))}
      {notices.length > SHOWN && !all && <Button full size="sm" variant="ghost" onPress={() => setAll(true)}>{`Ver ${notices.length - SHOWN} más`}</Button>}
    </Card>
  );
}
function NoticeRow({ notice, replying, onReply }: { notice: ActivityNotice; replying: boolean; onReply: (on: boolean) => void }) {
  const theme = useTheme(), router = useRouter();
  const [person, second] = notice.people, { notices: t } = useText();
  const read = () => {
    readNotices(notice.events);
    toast.info(t.markedRead, { label: t.undo, run: () => unreadNotices(notice.events) });
  };
  const open = () => {
    if (notice.unread) readNotices(notice.events);
    if (notice.measureId) openMeasure(notice.measureId);
    else router.push(notice.href);
  };
  return (
    <SwipeRow onRight={notice.unread ? { icon: "checkAll", label: t.read, onPress: read } : undefined}>
      <View style={{ borderRadius: theme.radius.md, backgroundColor: notice.unread ? theme.wash : undefined }}>
        <View style={{ flexDirection: "row", alignItems: "center" }}>
          <Press label={`${notice.unread ? "Nuevo. " : ""}${notice.text}${notice.preview ? `: ${notice.preview}` : ""}`} role="link" onPress={open} pressScale={0.985} style={{ flex: 1, minWidth: 0, flexDirection: "row", gap: 13, padding: 10 }}>
            <View style={{ width: 44, height: 44 }}>
              {person ? (
                <>
                  {second && <MemberAvatar userId={second.id} spaceId={notice.spaceId} name={second.name} size={32} style={{ position: "absolute", right: 0, top: 0, opacity: 0.75 }} />}
                  <MemberAvatar userId={person.id} spaceId={notice.spaceId} name={person.name} size={second ? 34 : 42} style={second ? { position: "absolute", left: 0, bottom: 0 } : undefined} />
                </>
              ) : (
                <View style={{ width: 42, height: 42, borderRadius: theme.radius.sm, backgroundColor: theme.fill }} />
              )}
              <View style={{ position: "absolute", ...(person ? { right: -4, bottom: -4 } : { left: 10, top: 10 }), width: 22, height: 22, borderRadius: 11, alignItems: "center", justifyContent: "center", backgroundColor: theme.raised, borderWidth: person ? 1 : 0, borderColor: theme.lineStrong }}>
                <Icon name={noticeIcons[notice.kind]} size={12} color={theme.accentInk} strokeWidth={2.4} />
              </View>
            </View>
            <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
              <T variant="callout" weight={notice.unread ? "medium" : "regular"} numberOfLines={3}>{notice.text}</T>
              {!!notice.preview && <T variant="caption" tone="muted" numberOfLines={2}>{notice.preview}</T>}
              {notice.at && <T variant="caption" tone="faint">{relativeTime(notice.at)}</T>}
            </View>
          </Press>
          {notice.unread && <IconButton icon="check" label={t.markRead} color={theme.inkMuted} onPress={read} />}
          {notice.reply && <IconButton icon={replying ? "close" : "reply"} label={replying ? "Cerrar la respuesta" : `Responder a ${person.name}`} color={theme.inkMuted} onPress={() => onReply(!replying)} />}
        </View>
        {replying && notice.reply && (
          <View style={{ paddingHorizontal: 10, paddingBottom: 10 }}>
            <QuickReply target={notice.reply} name={person.name} onSent={() => { onReply(false); readNotices(notice.events); }} />
          </View>
        )}
      </View>
    </SwipeRow>
  );
}
