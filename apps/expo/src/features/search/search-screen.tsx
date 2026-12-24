import { useDeferredValue, useState } from "react";
import { View } from "react-native";
import { useLocalSearchParams } from "expo-router";
import { useRouter } from "@/hooks/use-router";
import { canReadChannel, canReadEntry, canReadWikiPage, popularTags, visibleSpace } from "@nhur/domain";
import { useSpace } from "@/data/social/selectors";
import { channelIcon } from "@/features/channels/channel-kinds";
import { useContentQuery } from "@/features/content/derived";
import { EntryCard } from "@/features/content/entry-card";
import { visibleMask } from "@/features/profile/mask-parts";
import { openMemberSheet } from "@/features/profile/member-sheet";
import { entrySearchFor, profileHandle } from "@/features/social/search-content";
import { useSocialSelector } from "@/features/social/social-context";
import { SpaceCard } from "@/features/spaces/space-card";
import { Avatar, Button, Card, Chip, Empty, MemberAvatar, PageTabs, Reveal, routes, Row, Screen, ScreenHeader, ScrollRow, SearchField, Section } from "@/ui";

type Tab = "all" | "entries" | "wiki" | "masks" | "channels" | "people" | "spaces";
const everywhere: { value: Tab; label: string }[] = [
  { value: "all", label: "Todo" }, { value: "spaces", label: "Entornos" }, { value: "people", label: "Gente" },
  { value: "entries", label: "Entradas" }, { value: "channels", label: "Canales" }, { value: "wiki", label: "Wiki" }, { value: "masks", label: "Máscaras" },
];
const insideOne = everywhere.filter((tab) => tab.value !== "spaces");

export function SearchScreen({ saved = false }: { saved?: boolean }) {
  const params = useLocalSearchParams<{ q?: string; space?: string }>(), space = useSpace(params.space);
  const [query, setQuery] = useState(params.q ?? ""), [wantedTab, setTab] = useState<Tab>(saved ? "entries" : "all"), [wider, setWider] = useState(false);
  const scope = space && !wider ? space : undefined, tabs = scope ? insideOne : everywhere;
  const tab = tabs.some((item) => item.value === wantedTab) ? wantedTab : "all";
  const term = useDeferredValue(query.trim()), title = saved ? "Guardadas" : "Buscar";
  return (
    <Screen
      title={title}
      spaceId={scope?.id}
      header={<ScreenHeader title={title} />}
      sticky={saved ? undefined : <PageTabs label="Qué buscar" options={tabs} value={tab} onChange={setTab} />}
    >
      <SearchField value={query} onChangeText={setQuery} placeholder={saved ? "Buscar en lo guardado" : scope ? `Buscar en ${scope.name}` : "Palabras, @persona o #etiqueta"} autoFocus={!saved && !params.q} />
      {!saved && space && (
        <ScrollRow label="Dónde buscar">
          <Chip selected={!wider} onPress={() => setWider(false)}>{space.name}</Chip>
          <Chip icon="global" selected={wider} onPress={() => setWider(true)}>En todo Nhur</Chip>
        </ScrollRow>
      )}
      {!saved && !term ? (
        <Start onPick={setQuery} />
      ) : (
        <Results term={term} tab={tab} saved={saved} scope={scope?.id} onTab={setTab} />
      )}
    </Screen>
  );
}
/** Before writing: what people are talking about. */
function Start({ onPick }: { onPick: (query: string) => void }) {
  const tags = useContentQuery("popular-tags", (s) => [s.entries, s.spaces, s.memberships, s.blocked], (s) => popularTags(s));
  if (!tags.length) return null;
  return (
    <Section title="De qué se habla">
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        {tags.map(({ tag }) => <Chip key={tag} onPress={() => onPick("#" + tag)}>{`#${tag}`}</Chip>)}
      </View>
    </Section>
  );
}
function Results({ term, tab, saved, scope, onTab }: { term: string; tab: Tab; saved: boolean; /** Space to stay in. */ scope?: string; onTab: (tab: Tab) => void }) {
  const router = useRouter();
  const plain = term.replace(/^[@#]+/, "").toLocaleLowerCase("es");
  const here = (spaceId: string | null) => !scope || spaceId === scope;
  const says = (...texts: (string | undefined)[]) => texts.some((text) => text?.toLocaleLowerCase("es").includes(plain));
  const entries = useSocialSelector((s) => {
    const matches = entrySearchFor(s)(term);
    return s.entries
      .filter((entry) => here(entry.spaceId) && canReadEntry(s, entry) && (!saved || s.bookmarks.includes(entry.id)) && matches(entry))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map((entry) => entry.id);
  });
  const spaces = useSocialSelector((s) =>
    s.spaces.filter((space) => visibleSpace(s, space) && says(space.name, space.category, space.description, ...(space.presentation?.tags ?? []))).map((space) => space.id),
  );
  const channels = useSocialSelector((s) =>
    s.channels.filter((channel) => here(channel.spaceId) && s.memberships.includes(channel.spaceId) && canReadChannel(s, channel) && says(channel.name, channel.topic)));
  const places = useSocialSelector((s) => channels.map((channel) => s.spaces.find((space) => space.id === channel.spaceId)?.name ?? ""));
  const people = useSocialSelector((s) => {
    const found = new Map<string, string>();
    if (scope) for (const profile of s.spaceProfiles ?? []) { if (profile.spaceId === scope) found.set(profile.userId, profile.name); }
    else for (const { authorId, authorName } of [...s.entries, ...s.messages]) found.set(authorId, authorName);
    for (const id of s.blocked) found.delete(id);
    return [...found].filter(([, name]) => name.toLocaleLowerCase("es").includes(plain) || profileHandle(name).includes(profileHandle(plain) || plain)).map(([id, name]) => `${id}\n${name}`);
  });
  const pages = useSocialSelector((s) => (s.wikiPages ?? []).filter((page) => here(page.spaceId) && page.status === "approved" && canReadWikiPage(s, page) && says(page.title, page.summary, ...page.tags)));
  const masks = useSocialSelector((s) => (s.masks ?? []).filter((mask) => here(mask.spaceId) && visibleMask(s, mask) && says(mask.name, mask.tagline)));
  const shows = (name: Tab) => (tab === "all" || tab === name) && (!saved || name === "entries");
  const limit = tab === "all" ? 4 : 60;
  const found = { entries: entries.length, wiki: pages.length, masks: masks.length, channels: channels.length, people: people.length, spaces: scope ? 0 : spaces.length };
  if (!(Object.keys(found) as (keyof typeof found)[]).some((name) => shows(name) && found[name]))
    return saved && !term ? (
      <Empty icon="bookmark" title="Nada guardado aún" body="Guarda las Entradas que quieras releer y las tendrás siempre a mano." action={{ children: "Ir a Inicio", onPress: () => router.push(routes.global()) }} />
    ) : (
      <Empty icon="search" title="Sin resultados" body="Prueba con menos palabras o busca por #etiqueta." />
    );
  const more = (name: Tab, count: number) => (tab === "all" && count > limit ? <Button size="sm" variant="ghost" onPress={() => onTab(name)}>{`Ver ${count}`}</Button> : undefined);
  return (
    <>
      {shows("spaces") && found.spaces > 0 && (
        <Section title="Entornos" action={more("spaces", spaces.length)}>
          <View style={{ gap: 10 }}>{spaces.slice(0, limit).map((id, index) => <Reveal key={id} index={index}><SpaceCard spaceId={id} layout="row" /></Reveal>)}</View>
        </Section>
      )}
      {shows("channels") && channels.length > 0 && (
        <Section title="Canales" action={more("channels", channels.length)}>
          <Card style={{ padding: 8, gap: 2 }}>
            {channels.slice(0, limit).map((channel, index) => <Row key={channel.id} icon={channelIcon(channel)} title={channel.name} subtitle={places[index]} onPress={() => router.push(routes.chat(channel.id))} />)}
          </Card>
        </Section>
      )}
      {shows("people") && people.length > 0 && (
        <Section title="Gente" action={more("people", people.length)}>
          <Card style={{ padding: 8, gap: 2 }}>
            {people.slice(0, limit).map((person) => {
              const [id, name] = person.split("\n");
              return <Row key={id} left={<MemberAvatar userId={id} name={name} size={40} />} title={name} subtitle={`@${profileHandle(name)}`} onPress={() => openMemberSheet(id)} />;
            })}
          </Card>
        </Section>
      )}
      {shows("masks") && masks.length > 0 && (
        <Section title="Máscaras" action={more("masks", masks.length)}>
          <Card style={{ padding: 8, gap: 2 }}>
            {masks.slice(0, limit).map((mask) => <Row key={mask.id} left={<Avatar name={mask.name} picture={mask.avatar} color={mask.color} size={40} />} title={mask.name} subtitle={mask.tagline} onPress={() => router.push(routes.mask(mask.id))} />)}
          </Card>
        </Section>
      )}
      {shows("wiki") && pages.length > 0 && (
        <Section title="Wiki" action={more("wiki", pages.length)}>
          <Card style={{ padding: 8, gap: 2 }}>
            {pages.slice(0, limit).map((page) => <Row key={page.id} icon="books" title={page.title} subtitle={page.summary} onPress={() => router.push(routes.wikiPage(page.id))} />)}
          </Card>
        </Section>
      )}
      {shows("entries") && entries.length > 0 && (
        <Section title={saved ? `${entries.length} ${entries.length === 1 ? "Entrada" : "Entradas"}` : "Entradas"} action={more("entries", entries.length)}>
          <View style={{ gap: 14 }}>{entries.slice(0, tab === "all" ? 6 : 40).map((id, index) => <Reveal key={id} index={index}><EntryCard entryId={id} layout="compact" /></Reveal>)}</View>
        </Section>
      )}
    </>
  );
}
