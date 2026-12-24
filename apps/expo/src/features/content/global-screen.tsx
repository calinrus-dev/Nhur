import { useRef, useState } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import { useRouter } from "expo-router";
import { LegendList, type LegendListRef } from "@legendapp/list/react-native";
import Animated, { FadeInUp, FadeOutUp } from "react-native-reanimated";
import {
  activeSpaces,
  entryFormatOf,
  feedEntries,
  followedEntries,
  popularTags,
  rankForYou,
  recentEntries,
  spotlightSpace,
  type EntryFormat,
  type SocialState,
} from "@nhur/domain";
import { FirstMap } from "@/features/shell/app-map";
import { MainHeader } from "@/features/shell/headers";
import { SpaceCard } from "@/features/spaces/space-card";
import { useSocialActions, useSocialSelector, useSocialStatus, useSocialStore } from "@/features/social/social-context";
import {
  ActionSheet,
  Button,
  Card,
  Chip,
  Empty,
  IconButton,
  PageTabs,
  routes,
  Screen,
  Skeleton,
  T,
  useScreen,
  useScreenScroll,
  useTheme,
  useWide,
} from "@/ui";
import { useContentQuery } from "./derived";
import { EntryCard, entryCover } from "./entry-card";
import { counted, formatInfo, formatOrder } from "./formats";
import { Pulse } from "./global-pulse";

type FeedMode = "forYou" | "following" | "recent";
const modes = [
  { value: "forYou", label: "Para ti" },
  { value: "following", label: "Siguiendo" },
  { value: "recent", label: "Recientes" },
] as const satisfies { value: FeedMode; label: string }[];

export function GlobalScreen() {
  const wide = useWide();
  const [mode, setMode] = useState<FeedMode>("forYou"), [format, setFormat] = useState<EntryFormat | null>(null);
  const [filtering, setFiltering] = useState(false);
  const feed = <Feed mode={mode} format={format} onReset={() => { setMode("recent"); setFormat(null); }} />;
  return (
    <Screen
      title="Global"
      scroll={false}
      dock
      header={
        <MainHeader
          title="Global"
          right={<IconButton icon={format ? formatInfo[format].icon : "filter"} label={format ? `Solo ${formatInfo[format].plural.toLocaleLowerCase("es")}. Cambiar` : "Filtrar por formato"} selected={!!format} onPress={() => setFiltering(true)} />}
        />
      }
      sticky={<PageTabs label="Qué Entradas ver" options={modes} value={mode} onChange={setMode} />}
    >
      {wide ? (
        <View style={s.columns}>
          <View style={s.feed}>{feed}</View>
          <Discover />
        </View>
      ) : feed}
      <ActionSheet
        open={filtering}
        onClose={() => setFiltering(false)}
        title="Qué quieres ver"
        actions={[
          { label: "Todo", icon: "layers", onPress: () => setFormat(null) },
          ...formatOrder.map((option) => ({ label: formatInfo[option].plural, icon: formatInfo[option].icon, onPress: () => setFormat(option) })),
        ]}
      />
    </Screen>
  );
}

const sources: Record<FeedMode, (state: SocialState, now: number) => ReturnType<typeof recentEntries>> = {
  forYou: (state, now) => rankForYou(state, now).map((item) => item.entry),
  following: followedEntries,
  recent: recentEntries,
};
interface Built { mode: FeedMode; format: EntryFormat | null; now: number; ids: string[]; seen: Set<string> }
const build = (state: SocialState, mode: FeedMode, format: EntryFormat | null, now: number): Built => ({
  mode,
  format,
  now,
  ids: sources[mode](state, now).filter((entry) => !format || entryFormatOf(entry) === format).map((entry) => entry.id),
  seen: new Set(feedEntries(state).map((entry) => entry.id)),
});
/**
 * The order is fixed when the feed opens, so nothing moves while someone reads or gives a like.
 * What arrives later waits behind a button, except what this account has just published.
 */
function useFeed(mode: FeedMode, format: EntryFormat | null) {
  const store = useSocialStore();
  const [feed, setFeed] = useState(() => build(store.getState(), mode, format, Date.now()));
  const readable = useContentQuery(
    "feed-ids",
    (s) => [s.entries, s.spaces, s.channels, s.memberships, s.blocked, s.moderationActions],
    (s) => feedEntries(s).map((entry) => (entry.authorId === s.ownerId ? "*" : "") + entry.id).join("\n"),
  );
  const rows = readable ? readable.split("\n") : [];
  const fresh = rows.filter((row) => !feed.seen.has(row.replace(/^\*/, "")));
  if (feed.mode !== mode || feed.format !== format || (fresh.length > 0 && (!feed.seen.size || fresh.some((row) => row.startsWith("*")))))
    setFeed(build(store.getState(), mode, format, feed.now));
  const available = new Set(rows.map((row) => row.replace(/^\*/, "")));
  return {
    ids: feed.ids.filter((id) => available.has(id)),
    fresh: fresh.length,
    refresh: () => setFeed(build(store.getState(), mode, format, Date.now())),
  };
}

function Feed({ mode, format, onReset }: { mode: FeedMode; format: EntryFormat | null; onReset: () => void }) {
  const { top, bottom } = useScreen(), onScroll = useScreenScroll(), theme = useTheme();
  const { ready } = useSocialStatus(), { sync } = useSocialActions();
  const [refreshing, setRefreshing] = useState(false);
  const compact = useSocialSelector((s) => s.appearance?.density === "compact"), joined = useSocialSelector((s) => s.memberships.length > 0);
  const { ids, fresh, refresh } = useFeed(mode, format);
  const list = useRef<LegendListRef>(null);
  const kinds = useSocialSelector((s) =>
    Object.fromEntries(s.entries.map((entry) => [entry.id, entryFormatOf(entry) + (entryCover(entry) ? "-cover" : "")])));
  async function reload() {
    setRefreshing(true);
    await sync();
    refresh();
    setRefreshing(false);
  }
  return (
    <>
      <LegendList
        ref={list}
        data={ids}
        keyExtractor={(id) => id}
        getItemType={(id) => (compact ? "compact" : kinds[id])}
        renderItem={({ item }) => <View style={{ paddingHorizontal: 16, paddingBottom: 14 }}><EntryCard entryId={item} layout={compact ? "compact" : "card"} /></View>}
        extraData={compact}
        recycleItems
        estimatedItemSize={compact ? 150 : 380}
        drawDistance={600}
        onScroll={onScroll}
        scrollEventThrottle={16}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        refreshing={refreshing}
        onRefresh={() => void reload()}
        progressViewOffset={top}
        contentContainerStyle={{ paddingTop: top + 8, paddingBottom: bottom + 24 }}
        ListHeaderComponent={
          <View style={{ gap: 20, paddingHorizontal: 16, paddingBottom: 16 }}>
            <FirstMap />
            <Pulse />
            {/* Whoever is in a Space finds it in the next tab. */}
            {!joined && <Spotlight />}
          </View>
        }
        ListEmptyComponent={<View style={{ paddingHorizontal: 16 }}>{ready ? <NothingHere mode={mode} format={format} onReset={onReset} /> : <Loading />}</View>}
      />
      {fresh > 0 && (
        <Animated.View entering={FadeInUp.springify().damping(20)} exiting={FadeOutUp.duration(160)} pointerEvents="box-none" style={{ position: "absolute", top: top + 8, left: 0, right: 0, alignItems: "center" }}>
          <Button
            size="sm"
            icon="up"
            onPress={() => {
              refresh();
              void list.current?.scrollToOffset({ offset: 0, animated: theme.motion });
            }}
          >
            {counted(fresh, "Entrada nueva", "Entradas nuevas")}
          </Button>
        </Animated.View>
      )}
    </>
  );
}
function NothingHere({ mode, format, onReset }: { mode: FeedMode; format: EntryFormat | null; onReset: () => void }) {
  const router = useRouter();
  if (mode === "following" && !format)
    return <Empty icon="users" title="Aún no sigues a nadie" body="Sigue a las personas que te gusten y aquí verás todo lo que publiquen." action={{ children: "Ver lo más reciente", onPress: onReset }} />;
  if (format)
    return <Empty icon={formatInfo[format].icon} title={`Sin ${formatInfo[format].plural.toLocaleLowerCase("es")} por ahora`} body="Prueba con otro filtro o publica tú la primera." action={{ children: "Crear", icon: "plus", onPress: () => router.push(routes.compose(null, format)) }} />;
  return <Empty icon="spaces" title="Todo empieza en un Entorno" body="Entra en uno que te guste y su actividad llegará aquí." action={{ children: "Explorar Entornos", onPress: () => router.push(routes.discover()) }} />;
}
function Loading() {
  return (
    <View style={{ gap: 14 }}>
      {[0, 1, 2].map((item) => (
        <Card key={item}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 11 }}>
            <Skeleton width={40} height={40} radius={14} />
            <View style={{ flex: 1, gap: 7 }}><Skeleton width="45%" height={13} /><Skeleton width="30%" height={11} /></View>
          </View>
          <Skeleton height={150} radius={14} />
          <Skeleton width="80%" height={20} />
          <Skeleton height={13} />
        </Card>
      ))}
    </View>
  );
}

function Spotlight() {
  const [now] = useState(() => Date.now());
  const spaceId = useContentQuery("spotlight", (s) => [s.spaces, s.memberships, s.entries.length], (s) => spotlightSpace(s, now)?.id);
  return spaceId ? <SpaceCard spaceId={spaceId} layout="hero" /> : null;
}

/** Side column of wide screens. */
function Discover() {
  const { top, bottom } = useScreen(), router = useRouter();
  const [now] = useState(() => Date.now());
  const inputs = (s: SocialState) => [s.entries, s.spaces, s.memberships, s.blocked];
  const spaces = useContentQuery("active-spaces", inputs, (s) => activeSpaces(s, now, 5).map((space) => space.id));
  const tags = useContentQuery("popular-tags", inputs, (s) => popularTags(s));
  return (
    <ScrollView showsVerticalScrollIndicator={false} style={s.side} contentContainerStyle={{ gap: 18, paddingTop: top + 8, paddingBottom: bottom + 24 }}>
      <Card style={{ padding: 12, gap: 8 }}>
        <T variant="subheading" style={{ paddingHorizontal: 6, paddingTop: 4 }}>Entornos activos</T>
        {spaces.map((id) => <SpaceCard key={id} spaceId={id} layout="row" />)}
        <Button full size="sm" variant="ghost" iconRight="chevronRight" onPress={() => router.push(routes.discover())}>Ver todos</Button>
      </Card>
      {tags.length > 0 && (
        <Card>
          <T variant="subheading">De qué se habla</T>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
            {tags.map(({ tag, count }) => <Chip key={tag} onPress={() => router.push(routes.search("#" + tag))}>{count > 1 ? `#${tag} · ${count}` : `#${tag}`}</Chip>)}
          </View>
        </Card>
      )}
    </ScrollView>
  );
}
const s = StyleSheet.create({
  columns: { flex: 1, flexDirection: "row", justifyContent: "center", gap: 12, paddingHorizontal: 12 },
  feed: { flex: 1, maxWidth: 680, minWidth: 0 },
  side: { flexGrow: 0, flexShrink: 0, width: 320 },
});
