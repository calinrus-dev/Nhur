import { useEffect, useRef, useState, type ReactNode } from "react";
import { Pressable, View } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { LegendList, type LegendListRef } from "@legendapp/list/react-native";
import { create } from "zustand";
import { foldText, stickerIds, stickerNames, type StickerId } from "@nhur/domain";
import { StickerArt } from "@/components/sticker-art";
import { useSocialSelector } from "@/features/social/social-context";
import { emotePacks, productDetails } from "@/features/store/catalog";
import { Empty, haptics, IconButton, Press, ScrollRow, SearchField, T, useTheme } from "@/ui";
import { emojiGroups, type Emoji } from "./emoji-data";

const recentLimit = 24;
const storageKey = "nhur.emoji";
interface Taste { recent: string[]; tone: string; read: boolean }
/** Last emojis used and skin tone, on this device. Read the first time the picker opens. */
const useTaste = create<Taste>(() => ({ recent: [], tone: "", read: false }));
async function readTaste() {
  const saved = await AsyncStorage.getItem(storageKey).then((text) => JSON.parse(text ?? "{}") as Partial<Taste>).catch(() => ({}) as Partial<Taste>);
  useTaste.setState({ recent: Array.isArray(saved.recent) ? saved.recent.slice(0, recentLimit) : [], tone: tones.some((item) => item.mark === saved.tone) ? saved.tone! : "", read: true });
}
function keepTaste(change: Partial<Pick<Taste, "recent" | "tone">>) {
  useTaste.setState(change);
  const { recent, tone } = useTaste.getState();
  void AsyncStorage.setItem(storageKey, JSON.stringify({ recent, tone })).catch(() => {});
}
const remember = (emoji: string) => keepTaste({ recent: [emoji, ...useTaste.getState().recent.filter((item) => item !== emoji)].slice(0, recentLimit) });

const tones = [
  { mark: "", name: "Sin tono" },
  { mark: "\u{1F3FB}", name: "Tono claro" },
  { mark: "\u{1F3FC}", name: "Tono claro medio" },
  { mark: "\u{1F3FD}", name: "Tono medio" },
  { mark: "\u{1F3FE}", name: "Tono oscuro medio" },
  { mark: "\u{1F3FF}", name: "Tono oscuro" },
];
/** The tone goes after the first symbol, in the place of the mark that asks for colour. */
const withTone = ({ emoji, toned }: Emoji, tone: string) => {
  if (!tone || !toned) return emoji;
  const [first] = emoji;
  return first + tone + emoji.slice(first.length).replace(/^\uFE0F/, "");
};
const everything = emojiGroups.flatMap((group) => group.emojis);
let index: { emoji: Emoji; name: string; text: string }[] | null = null;
/** Words can be written halfway and without accents. What starts like the search goes first. */
function searchEmojis(query: string): Emoji[] {
  index ??= everything.map((emoji) => ({ emoji, name: foldText(emoji.name), text: ` ${foldText(`${emoji.name} ${emoji.words}`)}` }));
  const words = foldText(query).split(/\s+/).filter(Boolean);
  const found = index.filter(({ text }) => words.every((word) => text.includes(` ${word}`)));
  const rank = (name: string) => (name === words[0] ? 0 : name.startsWith(words[0]) ? 1 : 2);
  return found.sort((a, b) => rank(a.name) - rank(b.name)).slice(0, 160).map(({ emoji }) => emoji);
}

interface Cell { key: string; emoji: string; name: string }
type Line = { id: string; title: string } | { id: string; cells: Cell[] };
const cell = 46;
/**
 * In the panel of the keyboard there is no room to search, because the keyboard would cover it:
 * `onSearch` opens the whole picker somewhere else and everything else fits in one line.
 */
export function EmojiGrid({ onPick, onSearch, autoFocus = false, extra }: { onPick: (emoji: string) => void; onSearch?: () => void; autoFocus?: boolean; /** Buttons at the end of the line of categories. */ extra?: ReactNode }) {
  const theme = useTheme();
  const tone = useTaste((taste) => taste.tone);
  // The row does not shuffle under the finger: what is used now moves to the front next time.
  const [last, setLast] = useState(() => useTaste.getState().recent);
  useEffect(() => {
    if (!useTaste.getState().read) void readTaste().then(() => setLast(useTaste.getState().recent));
  }, []);
  const [width, setWidth] = useState(0), [current, setCurrent] = useState<string>(emojiGroups[0].id);
  const [query, setQuery] = useState(""), [choosing, setChoosing] = useState(false);
  const list = useRef<LegendListRef>(null);
  const columns = Math.max(6, Math.floor((width - 16) / cell));
  const searching = !!query.trim();
  const cellsOf = (emojis: readonly Emoji[]): Cell[] => emojis.map((item) => ({ key: item.emoji, emoji: withTone(item, tone), name: item.name }));
  const groups = [
    ...(last.length ? [{ id: "recent", name: "Recientes", icon: "history" as const, cells: () => last.map((emoji): Cell => ({ key: emoji, emoji, name: emoji })) }] : []),
    ...emojiGroups.map((group) => ({ ...group, cells: () => cellsOf(group.emojis) })),
  ];
  const linesOf = (id: string, cells: Cell[]): Line[] =>
    Array.from({ length: Math.ceil(cells.length / columns) }, (_, row) => ({ id: `${id}:${row}`, cells: cells.slice(row * columns, (row + 1) * columns) }));
  const lines: Line[] = searching
    ? linesOf("search", cellsOf(searchEmojis(query)))
    : groups.flatMap((group): Line[] => [{ id: group.id, title: group.name }, ...linesOf(group.id, group.cells())]);
  const pick = (emoji: string) => {
    haptics.select();
    remember(emoji);
    onPick(emoji);
  };
  const toneButton = (
    <Press label={`Tono de piel: ${tones.find((item) => item.mark === tone)?.name}`} expanded={choosing} onPress={() => setChoosing(!choosing)} style={{ width: 42, height: 42, alignItems: "center", justifyContent: "center", borderRadius: theme.radius.sm, backgroundColor: choosing ? theme.wash : "transparent" }}>
      <T allowFontScaling={false} style={{ fontSize: 22, lineHeight: 30 }}>{`✋${tone}`}</T>
    </Press>
  );
  return (
    <View style={{ flex: 1, minHeight: 0 }} onLayout={(event) => setWidth(event.nativeEvent.layout.width)}>
      {!onSearch && (
        <View style={{ flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 12, paddingBottom: 6 }}>
          <View style={{ flex: 1 }}><SearchField autoFocus={autoFocus} placeholder="Buscar emoji" value={query} onChangeText={setQuery} /></View>
          {toneButton}
        </View>
      )}
      {choosing && (
        <View accessibilityRole="radiogroup" accessibilityLabel="Tono de piel" style={{ flexDirection: "row", justifyContent: "space-around", paddingHorizontal: 10, paddingBottom: 6 }}>
          {tones.map(({ mark, name }) => (
            <Press
              key={name}
              label={name}
              role="radio"
              selected={mark === tone}
              haptic="select"
              onPress={() => {
                keepTaste({ tone: mark });
                setChoosing(false);
              }}
              style={{ width: 46, height: 46, alignItems: "center", justifyContent: "center", borderRadius: 23, backgroundColor: mark === tone ? theme.washStrong : "transparent" }}
            >
              <T allowFontScaling={false} style={{ fontSize: 26, lineHeight: 34 }}>{`✋${mark}`}</T>
            </Press>
          ))}
        </View>
      )}
      {!searching && (
        <View style={{ flexDirection: "row", alignItems: "center", paddingHorizontal: 6, borderBottomWidth: 1, borderBottomColor: theme.line }}>
          {onSearch && <IconButton icon="search" label="Buscar emoji" onPress={onSearch} />}
          <View accessibilityRole="tablist" style={{ flex: 1, minWidth: 0 }}>
            <ScrollRow label="Categorías de emojis" gap={2} bleed={0}>
              {groups.map((group) => (
                <IconButton
                  key={group.id}
                  icon={group.icon}
                  label={group.name}
                  role="tab"
                  size="sm"
                  selected={group.id === current}
                  haptic="select"
                  onPress={() => {
                    setCurrent(group.id);
                    void list.current?.scrollToIndex({ index: lines.findIndex((line) => line.id === group.id), animated: false });
                  }}
                  style={{ width: 36, height: 42 }}
                />
              ))}
            </ScrollRow>
          </View>
          {onSearch && toneButton}
          {extra}
        </View>
      )}
      {width > 0 && (
        <LegendList
          key={searching ? "search" : "all"}
          ref={list}
          data={lines}
          extraData={tone}
          keyExtractor={(line) => line.id}
          getItemType={(line) => ("title" in line ? "title" : "row")}
          estimatedItemSize={cell}
          recycleItems
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          onFirstVisibleItemChanged={({ key }) => setCurrent(key.split(":")[0])}
          ListEmptyComponent={<Empty icon="search" title="Ningún emoji así" body="Prueba con otra palabra: risa, fuego, gato…" />}
          renderItem={({ item }) =>
            "title" in item ? (
              <T variant="caption" weight="semibold" tone="muted" style={{ paddingHorizontal: 14, paddingTop: 12, paddingBottom: 4 }}>{item.title}</T>
            ) : (
              <View style={{ flexDirection: "row", paddingHorizontal: 8 }}>
                {item.cells.map(({ key, emoji, name }) => (
                  // Hundreds of these pass in one swipe, so they do without the spring of the other buttons.
                  <Pressable
                    key={key}
                    accessibilityRole="button"
                    accessibilityLabel={name}
                    onPress={() => pick(emoji)}
                    style={({ pressed }) => ({ width: (width - 16) / columns, height: cell, alignItems: "center", justifyContent: "center", borderRadius: 12, backgroundColor: pressed ? theme.washStrong : "transparent", transform: [{ scale: pressed ? 1.18 : 1 }] })}
                  >
                    <T allowFontScaling={false} style={{ fontSize: 29, lineHeight: 38 }}>{emoji}</T>
                  </Pressable>
                ))}
              </View>
            )
          }
          style={{ flex: 1 }}
        />
      )}
    </View>
  );
}
const packs = Object.keys(emotePacks) as (keyof typeof emotePacks)[];
export function StickerGrid({ onPick, onPickEmote }: { onPick: (id: StickerId) => void; onPickEmote: (emote: string) => void }) {
  const theme = useTheme();
  const owned = useSocialSelector((s) => packs.filter((id) => s.economy?.owned.includes(id)));
  const tile = { width: 104, height: 104, alignItems: "center", justifyContent: "center", borderRadius: theme.radius.md, backgroundColor: theme.glassFill } as const;
  const grid = { flexDirection: "row", flexWrap: "wrap", justifyContent: "center", gap: 10, paddingHorizontal: 14 } as const;
  return (
    <View style={{ gap: 14, paddingVertical: 14 }}>
      {owned.map((pack) => (
        <View key={pack} style={{ gap: 8 }}>
          <T variant="caption" weight="semibold" tone="muted" style={{ paddingHorizontal: 18 }}>{productDetails[pack].name}</T>
          <View style={grid}>
            {emotePacks[pack].map((emote) => (
              <Press key={emote} label={`Enviar ${emote}`} pressScale={0.88} onPress={() => onPickEmote(emote)} style={tile}>
                <T allowFontScaling={false} style={{ fontSize: 56, lineHeight: 70 }}>{emote}</T>
              </Press>
            ))}
          </View>
        </View>
      ))}
      <View style={grid}>
        {stickerIds.map((id) => (
          <Press key={id} label={`Enviar sticker ${stickerNames[id]}`} pressScale={0.88} onPress={() => onPick(id)} style={tile}>
            <StickerArt id={id} size={82} />
          </Press>
        ))}
      </View>
    </View>
  );
}
