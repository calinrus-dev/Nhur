import { useState } from "react";
import { useWindowDimensions, View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { languageName, visibleSpace, type SocialSpace } from "@nhur/domain";
import { useMySpaces } from "@/data/social/selectors";
import { PendingTransfer } from "@/features/portability";
import { FirstMap } from "@/features/shell/app-map";
import { MainHeader } from "@/features/shell/headers";
import { useSocialSelector } from "@/features/social/social-context";
import { ActionSheet, Button, Chip, Empty, IconButton, PageTabs, Reveal, routes, Screen, ScrollRow, SearchField, Section, useWide, WIDE } from "@/ui";
import { RedeemSheet } from "./invitations";
import { MySpacesList } from "./my-spaces";
import { countLabel, plain } from "./space-bits";
import { SpaceCard } from "./space-card";

const views = [{ value: "mine", label: "Los tuyos", icon: "spaces" }, { value: "discover", label: "Descubrir", icon: "compass" }] as const;
type SpacesView = (typeof views)[number]["value"];
const PAGE = 20;
/** With fewer, looking is faster than writing. */
const SEARCH_FROM = 7;

export function SpacesScreen() {
  const router = useRouter(), wide = useWide(), mine = useMySpaces();
  const params = useLocalSearchParams<{ view?: SpacesView }>();
  const [redeeming, setRedeeming] = useState(false), [query, setQuery] = useState("");
  const view = params.view ?? (mine.length ? "mine" : "discover"), wanted = plain(query);
  return (
    <Screen
      title="Entornos"
      dock
      maxWidth={1120}
      header={<MainHeader title="Entornos" right={wide && <IconButton icon="plus" label="Crear un Entorno" onPress={() => router.push(routes.newSpace())} />} />}
      sticky={<PageTabs label="Qué Entornos ver" options={views} value={view} onChange={(next) => router.setParams({ view: next })} />}
    >
      <FirstMap />
      <PendingTransfer />
      {view === "discover" ? <Discover onRedeem={() => setRedeeming(true)} /> : mine.length ? (
        <>
          {mine.length >= SEARCH_FROM && <SearchField value={query} onChangeText={setQuery} placeholder="Buscar entre los tuyos" />}
          <MySpacesList filter={(space) => plain(space.name).includes(wanted)} />
        </>
      ) : (
        <Empty icon="spaces" title="Aún no estás en ningún Entorno" body="Cada uno es una comunidad con sus Canales, su wiki y su gente." action={{ children: "Descubrir Entornos", icon: "compass", onPress: () => router.setParams({ view: "discover" }) }} />
      )}
      <RedeemSheet open={redeeming} onClose={() => setRedeeming(false)} />
    </Screen>
  );
}

const byPeople = (a: SocialSpace, b: SocialSpace) => (b.memberCount ?? 0) - (a.memberCount ?? 0);
function Discover({ onRedeem }: { onRedeem: () => void }) {
  const wide = useWide(), { width } = useWindowDimensions();
  const spaces = useSocialSelector((s) => s.spaces.filter((space) => space.visibility === "public" && visibleSpace(s, space)));
  const joined = useSocialSelector((s) => s.memberships);
  const [query, setQuery] = useState(""), [category, setCategory] = useState<string | null>(null);
  const [language, setLanguage] = useState<string | null>(null), [tag, setTag] = useState<string | null>(null);
  const [choosing, setChoosing] = useState(false), [shown, setShown] = useState(PAGE);
  const categories = [...new Set(spaces.map((space) => space.category))].sort((a, b) => a.localeCompare(b, "es"));
  const languages = [...new Set(spaces.flatMap((space) => space.presentation?.language || []))];
  const uses = new Map<string, number>();
  for (const space of spaces) for (const item of space.presentation?.tags ?? []) uses.set(item, (uses.get(item) ?? 0) + 1);
  const tags = [...uses].sort((a, b) => b[1] - a[1]).slice(0, 14).map(([name]) => name);
  const wanted = plain(query);
  const filtering = !!(wanted || category || language || tag);
  const results = spaces
    .filter(
      (space) =>
        (!category || space.category === category) &&
        (!language || space.presentation?.language === language) &&
        (!tag || space.presentation?.tags?.includes(tag)) &&
        (!wanted || plain([space.name, space.description, space.category, space.presentation?.tagline, ...(space.presentation?.tags ?? [])].join(" ")).includes(wanted)),
    )
    .sort(byPeople);
  const featured = results.filter((space) => !joined.includes(space.id)).slice(0, 4);
  const heroWidth = Math.min(420, (width >= WIDE ? 420 : width) - 48);
  const clear = () => {
    setQuery("");
    setCategory(null);
    setLanguage(null);
    setTag(null);
  };
  return (
    <>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
        <View style={{ flex: 1, minWidth: 0 }}><SearchField value={query} onChangeText={setQuery} placeholder="Nombre, tema o etiqueta" /></View>
        <IconButton icon="key" label="Entrar con un código de invitación" variant="glass" onPress={onRedeem} />
      </View>
      <View style={{ gap: 10 }}>
        <ScrollRow label="Idioma y categorías">
          <Chip icon="global" selected={!!language} onPress={() => setChoosing(true)}>{languageName(language ?? undefined) ?? "Idioma"}</Chip>
          {categories.map((item) => (
            <Chip key={item} selected={item === category} onPress={() => setCategory(item === category ? null : item)}>{item}</Chip>
          ))}
        </ScrollRow>
        {tags.length > 0 && (
          <ScrollRow label="Etiquetas">
            {tags.map((item) => (
              <Chip key={item} icon="hash" selected={item === tag} onPress={() => setTag(item === tag ? null : item)}>{item}</Chip>
            ))}
          </ScrollRow>
        )}
      </View>
      {!filtering && featured.length > 0 && (
        <Section title="Para ti hoy" subtitle="Sitios con vida en los que todavía no has entrado">
          <ScrollRow label="Entornos destacados" gap={12} snap={heroWidth + 12}>
            {featured.map((space) => (
              <View key={space.id} style={{ width: heroWidth }}>
                <SpaceCard spaceId={space.id} layout="hero" />
              </View>
            ))}
          </ScrollRow>
        </Section>
      )}
      <Section
        title={filtering ? "Resultados" : "Todos los Entornos"}
        subtitle={countLabel(results.length, "Entorno", "Entornos")}
        action={filtering ? <Button variant="ghost" size="sm" icon="close" onPress={clear}>Quitar filtros</Button> : undefined}
      >
        {results.length ? (
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 12 }}>
            {results.slice(0, shown).map((space, index) => (
              <Reveal key={space.id} index={index} style={{ width: wide ? "23.8%" : "48%", flexGrow: 1, maxWidth: wide ? "32%" : "100%" }}>
                <SpaceCard spaceId={space.id} />
              </Reveal>
            ))}
          </View>
        ) : filtering ? (
          <Empty icon="search" title="Nada por aquí" body="Prueba con menos filtros o crea tú el Entorno que buscas." action={{ children: "Crear Entorno", icon: "plus", href: routes.newSpace() }} />
        ) : (
          <Empty icon="compass" title="Todavía no hay Entornos públicos" body="El primero puede ser el tuyo." action={{ children: "Crear Entorno", icon: "plus", href: routes.newSpace() }} />
        )}
        {results.length > shown && <Button variant="glass" full onPress={() => setShown(shown + PAGE)}>Ver más</Button>}
      </Section>
      <ActionSheet
        open={choosing}
        onClose={() => setChoosing(false)}
        title="Idioma"
        actions={[
          { label: "Cualquier idioma", icon: language ? "circle" : "circleCheck", onPress: () => setLanguage(null) },
          ...languages.map((code) => ({ label: languageName(code) ?? code, icon: code === language ? ("circleCheck" as const) : ("circle" as const), onPress: () => setLanguage(code) })),
        ]}
      />
    </>
  );
}
