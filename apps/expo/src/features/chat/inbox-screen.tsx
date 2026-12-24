import { useEffect, useState } from "react";
import { View } from "react-native";
import { useLocalSearchParams } from "expo-router";
import { LegendList } from "@legendapp/list/react-native";
import { changeConversationFolders, conversationKey, foldText, hasConversationMark, markConversation, messageLine, messageSpeaker, personalFolders, type ConversationMark, type SocialState } from "@nhur/domain";
import { useConversationList, type ConversationSummary } from "@/data/social/selectors";
import { MainHeader } from "@/features/shell/headers";
import { useSignals } from "@/features/shell/unread";
import { useSocialActions, useSocialSelector, useSocialStatus } from "@/features/social/social-context";
import { ActionSheet, Button, Empty, IconButton, PageTabs, Screen, SearchField, Skeleton, T, useScreen, useScreenScroll, useTheme, useWide, type IconName } from "@/ui";
import { Conversation } from "./conversation";
import { InboxRow } from "./inbox-row";
import { FolderSheet, useLocalChange } from "./inbox-sheets";
import { openNewMessage, useOpenChat } from "./new-chat";

type Filter = "all" | "unread" | "groups" | `folder:${string}`;

export function InboxScreen() {
  const wide = useWide(), theme = useTheme(), openChat = useOpenChat();
  const { open } = useLocalSearchParams<{ open?: string }>();
  const selected = wide ? open : undefined;
  const [wantedFilter, setFilter] = useState<Filter>("all");
  const everything = useConversationList(), folders = useSocialSelector(personalFolders);
  // Channels live in their Space. Here there are only people.
  const chats = everything.filter((item) => item.kind !== "channel");
  const tabs: { value: Filter; label: string; icon?: IconName; badge?: number }[] = [
    { value: "all", label: "Todo" },
    { value: "unread", label: "Sin leer", badge: useSignals().chats },
    ...(chats.some((item) => item.kind === "conversation") ? [{ value: "groups" as const, label: "Grupos" }] : []),
    ...folders.map((item) => ({ value: `folder:${item.id}` as const, label: item.name, icon: "folder" as const })),
  ];
  // A folder can disappear, or the last group be left, while it is chosen.
  const filter = tabs.some((tab) => tab.value === wantedFilter) ? wantedFilter : "all";
  const inbox = (
    <Screen
      title="Chats"
      scroll={false}
      dock
      header={<MainHeader title="Chats" right={wide && <IconButton icon="edit" label="Nuevo mensaje" onPress={openNewMessage} />} />}
      sticky={<PageTabs label="Filtrar chats" options={tabs} value={filter} onChange={setFilter} />}
    >
      <InboxList filter={filter} everything={everything} chats={chats} selected={selected} onOpen={openChat} />
    </Screen>
  );
  if (!wide) return inbox;
  return (
    <View style={{ flex: 1, flexDirection: "row", backgroundColor: theme.canvas }}>
      <View style={{ width: 384, borderRightWidth: 1, borderRightColor: theme.line }}>{inbox}</View>
      <View style={{ flex: 1, minWidth: 0 }}>
        {selected ? <Conversation id={selected} embedded /> : (
          <Screen title="Chats" contentStyle={{ flexGrow: 1, justifyContent: "center" }}>
            <Empty icon="chats" title="Elige una conversación" body="Se abre aquí, al lado de la lista." action={{ children: "Nuevo mensaje", icon: "edit", onPress: openNewMessage }} />
          </Screen>
        )}
      </View>
    </View>
  );
}

/** The hour of each row turns into "Ayer" by itself. */
function useMinute() {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(timer);
  }, []);
  return now;
}
type Item = { kind: "title"; id: string; title: string } | { kind: "chat"; id: string; chat: ConversationSummary };
/** With fewer, looking is faster than writing. */
const SEARCH_FROM = 8;
function InboxList({ filter, everything, chats, selected, onOpen }: { filter: Filter; everything: ConversationSummary[]; chats: ConversationSummary[]; selected?: string; onOpen: (id: string) => void }) {
  const theme = useTheme(), { top, bottom } = useScreen(), onScroll = useScreenScroll();
  const { ready } = useSocialStatus(), { markConversationRead } = useSocialActions(), change = useLocalChange();
  const folders = useSocialSelector(personalFolders), signals = useSignals();
  const [query, setQuery] = useState("");
  const [menu, setMenu] = useState<ConversationSummary | null>(null), [menuOpen, setMenuOpen] = useState(false);
  const [folderSheet, setFolderSheet] = useState<{ open: boolean; id: string | null; seed: string | null }>({ open: false, id: null, seed: null });
  const now = useMinute();
  const marked = (mark: ConversationMark) => (s: SocialState) => everything.filter((item) => hasConversationMark(s, item.id, mark)).map((item) => item.id);
  const pinned = useSocialSelector(marked("pinned")), muted = useSocialSelector(marked("muted"));
  const folder = folders.find((item) => filter === `folder:${item.id}`);
  const wanted = foldText(query.trim());
  const shown = useSocialSelector((s) =>
    // A folder is a choice of each person, so it may also hold Channels.
    (folder ? everything : chats).filter((item) => {
      if (wanted && !foldText(`${item.name} ${item.last ? `${messageSpeaker(item.last)} ${messageLine(s, item.last)}` : ""}`).includes(wanted)) return false;
      if (folder) return folder.members.includes(conversationKey(s, item.id));
      if (filter === "unread") return item.unread > 0 && !muted.includes(item.id);
      return filter !== "groups" || item.kind === "conversation";
    }),
  );
  const menuKey = useSocialSelector((s) => (menu ? conversationKey(s, menu.id) : null));
  const inFolder = (id: string) => !!menuKey && !!folders.find((item) => item.id === id)?.members.includes(menuKey);
  const chat = (item: ConversationSummary): Item => ({ kind: "chat", id: item.id, chat: item });
  const above = shown.filter((item) => pinned.includes(item.id)), below = shown.filter((item) => !pinned.includes(item.id));
  const rows: Item[] = above.length && below.length && !wanted
    ? [{ kind: "title", id: "title:pinned", title: "Fijados" }, ...above.map(chat), { kind: "title", id: "title:recent", title: "Recientes" }, ...below.map(chat)]
    : [...above, ...below].map(chat);
  const toggle = (item: ConversationSummary, mark: "pinned" | "muted", on: boolean) => void change((s) => markConversation(s, item.id, mark, on));
  if (!ready)
    return (
      <View style={{ paddingTop: top + 20, paddingHorizontal: 16, gap: 20 }}>
        {[0, 1, 2, 3, 4].map((item) => (
          <View key={item} style={{ flexDirection: "row", gap: 12, alignItems: "center" }}>
            <Skeleton width={52} height={52} radius={17} />
            <View style={{ flex: 1, gap: 8 }}>
              <Skeleton width="55%" />
              <Skeleton width="85%" height={12} />
            </View>
          </View>
        ))}
      </View>
    );
  const empty = wanted ? <Empty icon="search" title="Sin resultados" body="Prueba con el nombre de la persona o del grupo." />
    : filter === "unread" ? <Empty icon="checkAll" title="Todo al día" body="No te queda nada por leer." />
    : folder ? <Empty icon="folder" title="Esta carpeta está vacía" body="Mete aquí los chats y Canales que quieras tener juntos." action={{ children: "Elegir", icon: "plus", onPress: () => setFolderSheet({ open: true, id: folder.id, seed: null }) }} />
    : <Empty icon="chats" title="Aquí hablas con quien tú eliges" body="Mensajes privados y grupos. Para hablar con todo un Entorno están sus Canales." action={{ children: "Escribir a alguien", icon: "edit", onPress: openNewMessage }} />;
  return (
    <>
      <LegendList
        data={rows}
        extraData={[selected, pinned, muted, signals, now]}
        getItemType={(item) => item.kind}
        keyExtractor={(item) => item.id}
        estimatedItemSize={84}
        onScroll={(event) => onScroll(event as Parameters<typeof onScroll>[0])}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        showsVerticalScrollIndicator={false}
        ListHeaderComponent={
          <View style={{ paddingTop: top + 6, gap: 10, paddingBottom: 8 }}>
            {(chats.length >= SEARCH_FROM || !!query) && <View style={{ paddingHorizontal: 14 }}><SearchField placeholder="Buscar en tus chats" value={query} onChangeText={setQuery} /></View>}
            {folder && !wanted && (
              <View style={{ flexDirection: "row", alignItems: "center", paddingLeft: 20, paddingRight: 10 }}>
                <T variant="caption" tone="muted" style={{ flex: 1 }}>{folder.members.length === 1 ? "1 conversación" : `${folder.members.length} conversaciones`}</T>
                <Button size="sm" variant="ghost" icon="edit" onPress={() => setFolderSheet({ open: true, id: folder.id, seed: null })}>Editar carpeta</Button>
              </View>
            )}
          </View>
        }
        ListEmptyComponent={empty}
        ListFooterComponent={
          <View style={{ alignItems: "center", paddingTop: 12, paddingBottom: bottom + 20 }}>
            {!wanted && chats.length > 0 && <Button size="sm" variant="ghost" icon="folderPlus" style={{ alignSelf: "center" }} onPress={() => setFolderSheet({ open: true, id: null, seed: null })}>Nueva carpeta</Button>}
          </View>
        }
        renderItem={({ item: row, index }) => {
          if (row.kind === "title")
            return <T variant="caption" weight="semibold" tone="muted" style={{ paddingHorizontal: 20, paddingTop: 12, paddingBottom: 4 }}>{row.title}</T>;
          const item = row.chat;
          return (
            <View style={{ paddingHorizontal: 6, paddingBottom: 3 }}>
              <InboxRow
                item={item}
                now={now}
                pinned={pinned.includes(item.id)}
                muted={muted.includes(item.id)}
                calls={item.kind !== "channel" || !!signals.channels[item.id]?.calls}
                selected={selected === item.id}
                live={index < 10}
                onOpen={() => onOpen(item.id)}
                onMore={() => { setMenu(item); setMenuOpen(true); }}
                onRead={() => void markConversationRead(item.id)}
                onPin={() => toggle(item, "pinned", !pinned.includes(item.id))}
                onMute={() => toggle(item, "muted", !muted.includes(item.id))}
              />
            </View>
          );
        }}
        contentContainerStyle={{ width: "100%", maxWidth: 760, alignSelf: "center" }}
        style={{ flex: 1, backgroundColor: theme.light === "reduced" ? theme.canvas : undefined }}
      />
      {menu && (
        <ActionSheet
          open={menuOpen}
          onClose={() => setMenuOpen(false)}
          title={menu.name}
          actions={[
            menu.unread > 0 && { label: "Marcar como leído", icon: "checkAll", onPress: () => void markConversationRead(menu.id) },
            { label: pinned.includes(menu.id) ? "Soltar de arriba" : "Fijar arriba", icon: pinned.includes(menu.id) ? "pinOff" : "pin", onPress: () => toggle(menu, "pinned", !pinned.includes(menu.id)) },
            { label: muted.includes(menu.id) ? "Activar avisos" : "Silenciar", icon: muted.includes(menu.id) ? "bell" : "bellOff", onPress: () => toggle(menu, "muted", !muted.includes(menu.id)) },
            ...folders.map((item) => {
              const inside = inFolder(item.id);
              return {
                label: inside ? `Sacar de «${item.name}»` : `Añadir a «${item.name}»`,
                icon: "folder" as const,
                onPress: () => void change((s) => changeConversationFolders(s, { kind: inside ? "remove" : "add", id: item.id, members: new Set([conversationKey(s, menu.id)]) })),
              };
            }),
            { label: "Nueva carpeta con este chat", icon: "folderPlus", onPress: () => setFolderSheet({ open: true, id: null, seed: menu.id }) },
          ]}
        />
      )}
      <FolderSheet open={folderSheet.open} folder={folders.find((item) => item.id === folderSheet.id) ?? null} seed={folderSheet.seed} conversations={everything} onClose={() => setFolderSheet({ ...folderSheet, open: false })} />
    </>
  );
}
