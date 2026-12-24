import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { Platform, ScrollView, View, type ViewProps } from "react-native";
import Animated, { FadeInDown } from "react-native-reanimated";
import { useOwnBlocks } from "@/features/packs/own-blocks";
import { Avatar, Glass, haptics, Icon, Picture, Press, T, useTheme, useWide, type IconName } from "@/ui";
import { useKindsHere } from "./block-body";
import { kindGroups, kindInfo, plain, searchKinds } from "./block-kinds";
import { dismissMenu, mention, openMenu, targetKey, useCompose, useComposer, type OpenMenu } from "./composer";
import { useReferences } from "./find-references";
import { useMenuKeys } from "./keys";

const web = Platform.OS === "web", ROW = 46, TALL = 292;
/** Pressing it in a browser would take the cursor out of the text. */
export const keepCursor = (web ? { onMouseDown: (event: MouseEvent) => event.preventDefault() } : {}) as ViewProps;

interface Option { key: string; title: string; detail: string; icon: IconName; /** Starts a group. */ group?: string; keys?: string; left?: ReactNode; take: () => void }
export function Suggestions() {
  const menu = useCompose(openMenu);
  if (!menu) return null;
  return menu.kind === "blocks" ? <BlockOptionsList query={menu.query} /> : <MentionList menu={menu} />;
}
function BlockOptionsList({ query }: { query: string }) {
  const composer = useComposer(), allowed = useKindsHere(), words = plain(query.trim());
  const own = useOwnBlocks().filter((item) => plain(item.title).includes(words)).slice(-12).reverse();
  const option = (group?: string) => (kind: Parameters<typeof allowed>[0], index: number): Option => ({ key: kind, title: kindInfo[kind].label, detail: kindInfo[kind].hint, icon: kindInfo[kind].icon, keys: kindInfo[kind].keys, group: index ? undefined : group, take: () => composer.addKind(kind) });
  const kinds = words ? searchKinds(query, allowed).map(option()) : kindGroups.flatMap((group) => group.kinds.filter((kind) => allowed(kind)).map(option(group.label)));
  const kept = own.map(({ id, title, detail, icon, blocks }, index): Option => ({ key: id, title, detail, icon, group: index ? undefined : "Guardados por ti", take: () => composer.addBlocks(blocks()) }));
  return <OptionList options={[...kinds, ...kept]} />;
}
function MentionList({ menu }: { menu: OpenMenu }) {
  const theme = useTheme(), composer = useComposer(), spaceId = useCompose((s) => s.draft.spaceId);
  const found = useReferences(menu.query, ["member", "mask", "wiki", "entry"], spaceId, 12);
  return (
    <OptionList
      options={found.map((item) => ({
        key: item.ref,
        title: item.title,
        detail: item.detail,
        icon: item.icon,
        left: item.person ? <Avatar name={item.title} picture={item.picture} color={item.color} size={28} /> : item.picture ? <Picture source={item.picture} style={{ width: 28, height: 28, borderRadius: theme.radius.xs }} /> : undefined,
        take: () => mention(composer, menu, item.person ? `@${item.title}` : item.title, item.ref),
      }))}
    />
  );
}
/** The arrows move along it and Enter takes the marked one, without the cursor leaving the text. */
function OptionList({ options }: { options: Option[] }) {
  const theme = useTheme(), composer = useComposer(), list = useRef<ScrollView>(null);
  const choice = useCompose((s) => s.choice), at = Math.min(choice, options.length - 1);
  const move = (next: number) => {
    composer.setState({ choice: next });
    list.current?.scrollTo({ y: Math.max(0, next * ROW - ROW * 2), animated: false });
  };
  useMenuKeys((key) => {
    if (!options.length) return false;
    if (key === "ArrowDown") move((at + 1) % options.length);
    else if (key === "ArrowUp") move((at || options.length) - 1);
    else if (key === "Escape") dismissMenu(composer);
    else options[at].take();
    return true;
  });
  if (!options.length) return null;
  return (
    <Animated.View {...keepCursor} entering={theme.motion ? FadeInDown.duration(140) : undefined} style={{ width: "100%", maxWidth: 620 }}>
      <Glass overlay radius={theme.radius.lg}>
        <ScrollView ref={list} style={{ maxHeight: TALL }} contentContainerStyle={{ padding: 6 }} keyboardShouldPersistTaps="always" showsVerticalScrollIndicator={false}>
          {options.map((option, index) => (
            <View key={option.key}>
              {!!option.group && <T variant="micro" tone="faint" style={{ paddingHorizontal: 10, paddingTop: index ? 10 : 4, paddingBottom: 4 }}>{option.group}</T>}
              <Press
                label={`${option.title}. ${option.detail}`}
                focusable={false}
                pressScale={0.985}
                hoverStyle={{ backgroundColor: theme.fill }}
                onPress={() => { haptics.select(); option.take(); }}
                style={{ minHeight: ROW, flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 10, borderRadius: theme.radius.sm, backgroundColor: index === at ? theme.wash : "transparent" }}
              >
                {option.left ?? <View style={{ width: 28, alignItems: "center" }}><Icon name={option.icon} size={19} color={theme.accentInk} /></View>}
                <View style={{ flex: 1, minWidth: 0 }}>
                  <T variant="label" numberOfLines={1}>{option.title}</T>
                  <T variant="caption" tone="muted" numberOfLines={1}>{option.detail}</T>
                </View>
                {web && !!option.keys && <T variant="caption" tone="faint">{option.keys}</T>}
              </Press>
            </View>
          ))}
        </ScrollView>
      </Glass>
    </Animated.View>
  );
}

/** On a computer the menu opens beside the text. On a phone it goes over the bar, where the thumb is. */
export const useMenuBesideText = () => useWide() && web;
export function FloatingSuggestions() {
  const composer = useComposer(), key = useCompose((s) => (openMenu(s) && s.target ? targetKey(s.target) : null));
  const box = useRef<View>(null), [place, setPlace] = useState<{ left: number; top?: number; bottom?: number } | null>(null);
  useLayoutEffect(() => {
    const field = key && (composer.fieldNode(key) as HTMLElement | undefined), frame = box.current as unknown as HTMLElement | null;
    if (!field || !frame) return;
    const text = field.getBoundingClientRect(), page = frame.getBoundingClientRect();
    const below = page.bottom - text.bottom > TALL + 90;
    setPlace({ left: Math.min(text.left - page.left, page.width - 380), ...(below ? { top: text.bottom - page.top + 6 } : { bottom: page.bottom - text.top + 6 }) });
  }, [composer, key]);
  useEffect(() => composer.setState({ choice: 0 }), [composer, key]);
  return (
    <View ref={box} pointerEvents="box-none" style={{ position: "absolute", inset: 0 }}>
      {!!key && !!place && <View style={[{ position: "absolute", width: 360 }, place]}><Suggestions /></View>}
    </View>
  );
}
