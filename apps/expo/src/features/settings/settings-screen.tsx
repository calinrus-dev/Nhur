import { useState, type ComponentType } from "react";
import { View } from "react-native";
import { useLocalSearchParams, type Href } from "expo-router";
import { useRouter } from "@/hooks/use-router";
import { foldText } from "@nhur/domain";
import { useMember, useOwnerId } from "@/data/social/selectors";
import { CareSettings } from "@/features/safety";
import { useSocialSelector } from "@/features/social/social-context";
import { useText, type Catalog } from "@/i18n";
import { Badge, Card, Empty, MemberAvatar, MemberName, Press, routes, Row, Screen, ScreenHeader, SearchField, T, useWide, type IconName } from "@/ui";
import { Look } from "./look";
import { Accessibility, Account, Alerts, Blocked, Help, LanguageChoice, Pending, Privacy } from "./sections";

const places = {
  look: { icon: "palette", body: Look },
  accessibility: { icon: "eye", body: Accessibility },
  language: { icon: "global", body: LanguageChoice },
  alerts: { icon: "bell", body: Alerts },
  privacy: { icon: "lock", body: Privacy },
  care: { icon: "shieldCheck", body: CareSettings },
  blocked: { icon: "ban", body: Blocked },
  pending: { icon: "upload", body: Pending },
  account: { icon: "user", body: Account },
  help: { icon: "question", body: Help },
} satisfies Record<keyof Catalog["settings"]["places"], { icon: IconName; body: ComponentType }>;
type Key = keyof typeof places;
const keys = Object.keys(places) as Key[];
const isPlace = (value: string | undefined): value is Key => !!value && Object.hasOwn(places, value);
const hrefOf = (section: Key): Href => ({ pathname: "/settings", params: { section } });

export function SettingsScreen() {
  const params = useLocalSearchParams<{ section?: string }>(), wide = useWide(), router = useRouter(), { settings: t } = useText();
  const section = isPlace(params.section) ? params.section : null;
  if (wide) {
    const shown = section ?? "look";
    return (
      <Screen title={t.title} maxWidth={1040} header={<ScreenHeader title={t.title} />}>
        <View style={{ flexDirection: "row", gap: 20 }}>
          <View style={{ width: 320, gap: 14 }}><Index active={shown} onOpen={(next) => router.setParams({ section: next })} /></View>
          <View style={{ flex: 1, minWidth: 0, gap: 14 }}><Body section={shown} /></View>
        </View>
      </Screen>
    );
  }
  return section ? (
    <Screen title={t.places[section].title} header={<ScreenHeader title={t.places[section].title} fallback={routes.settings()} />} contentStyle={{ gap: 14 }}>
      <Body section={section} />
    </Screen>
  ) : (
    <Screen title={t.title} header={<ScreenHeader title={t.title} />} contentStyle={{ gap: 14 }}>
      <Index active={null} onOpen={(next) => router.push(hrefOf(next))} />
    </Screen>
  );
}
function Body({ section }: { section: Key }) {
  const { title, detail } = useText().settings.places[section], Content = places[section].body, wide = useWide();
  return (
    <>
      {wide && (
        <View style={{ gap: 2 }}>
          <T variant="title">{title}</T>
          <T variant="callout" tone="muted">{detail}</T>
        </View>
      )}
      <Content />
    </>
  );
}

function Index({ active, onOpen }: { active: Key | null; onOpen: (section: Key) => void }) {
  const [query, setQuery] = useState(""), { settings: t } = useText();
  const words = foldText(query.trim());
  return (
    <>
      <SearchField value={query} onChangeText={setQuery} placeholder={t.search} />
      {words ? <Found words={words} onOpen={onOpen} /> : <All active={active} onOpen={onOpen} />}
    </>
  );
}
function Found({ words, onOpen }: { words: string; onOpen: (section: Key) => void }) {
  const { settings: t } = useText();
  const found = keys.flatMap((key) => {
    const { title, detail, holds } = t.places[key];
    const inside = holds.filter((item) => foldText(item).includes(words));
    return inside.length ? inside.map((item) => ({ key, item, where: title })) : foldText(`${title} ${detail}`).includes(words) ? [{ key, item: title, where: detail }] : [];
  });
  if (!found.length) return <Empty icon="search" {...t.nothing} />;
  return (
    <Card style={{ padding: 8 }}>
      {found.map(({ key, item, where }) => <Row key={key + item} icon={places[key].icon} title={item} subtitle={where} onPress={() => onOpen(key)} />)}
    </Card>
  );
}
function All({ active, onOpen }: { active: Key | null; onOpen: (section: Key) => void }) {
  const ownerId = useOwnerId(), me = useMember(ownerId), { settings: t } = useText();
  const waiting = useSocialSelector((s) => s.outbox.length), blocked = useSocialSelector((s) => s.blocked.length);
  const badges: Partial<Record<Key, number>> = { pending: waiting, blocked };
  return (
    <>
      <Card style={{ padding: 10 }}>
        <Press label={t.editProfile} href={routes.editProfile()} pressScale={0.98} style={{ flexDirection: "row", alignItems: "center", gap: 14, padding: 4 }}>
          <MemberAvatar userId={ownerId} size={54} />
          <View style={{ flex: 1, minWidth: 0, gap: 1 }}>
            <MemberName name={me.name} look={me.cosmetics?.name} variant="heading" />
            <T variant="caption" tone="muted">{t.editProfile}</T>
          </View>
        </Press>
      </Card>
      <Card style={{ padding: 8, gap: 2 }}>
        {keys.map((key) => (
          <Row key={key} icon={places[key].icon} title={t.places[key].title} subtitle={t.places[key].detail} selected={active === key} right={badges[key] ? <Badge>{badges[key]}</Badge> : undefined} onPress={() => onOpen(key)} />
        ))}
      </Card>
    </>
  );
}
