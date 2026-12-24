import { useState, type ReactNode } from "react";
import { View } from "react-native";
import { useLocalSearchParams } from "expo-router";
import { useRouter } from "@/hooks/use-router";
import { AnimatedLegendList } from "@legendapp/list/reanimated";
import { entryPlainText } from "@nhur/blocks";
import {
  canManageWikiCategories,
  canReadWiki,
  canReadWikiPage,
  canReviewWiki,
  wikiBranch,
  wikiCategoryPath,
  type SocialSpace,
  type SocialState,
  type WikiCategory,
  type WikiPage,
} from "@nhur/domain";
import { useIsMember, useOwnerId, useSpace } from "@/data/social/selectors";
import { SpaceMasks } from "@/features/profile/masks-screen";
import { useSocialSelector, useSocialStatus } from "@/features/social/social-context";
import { Button, CoverHeader, CoverTitle, Empty, Icon, IconButton, inRows, Press, routes, Screen, ScreenHeader, SearchField, Section, Segmented, Skeleton, spaceCover, usePane, T, TileRow, useScreen, useTheme, useWide } from "@/ui";
import { useContentQuery } from "./derived";
import { counted } from "./formats";
import { WikiCategorySheet, type CategoryDraft } from "./wiki-category-sheet";
import { CategoryTile, PageRow, PageTile, wikiCover } from "./wiki-parts";

type WikiView = "pages" | "mine" | "review";
const wikiInputs = (s: SocialState) => [s.wikiPages, s.wikiCategories, s.spaces, s.memberships, s.blocked, s.moderationActions];
const byPosition = (a: WikiCategory, b: WikiCategory) => a.position - b.position || a.name.localeCompare(b.name, "es");
export const useWikiCategories = (spaceId: string) =>
  useContentQuery("wiki-categories:" + spaceId, (s) => [s.wikiCategories], (s) => (s.wikiCategories ?? []).filter((item) => item.spaceId === spaceId).sort(byPosition));
export const useWikiPages = (spaceId: string) =>
  useContentQuery("wiki-pages:" + spaceId, wikiInputs, (s) =>
    (s.wikiPages ?? []).filter((page) => page.spaceId === spaceId && canReadWikiPage(s, page)).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)));
const plain = (text: string) => text.normalize("NFD").replace(/\p{M}/gu, "").toLocaleLowerCase("es");

/** A category of the wiki. The whole wiki is a part of its Space. */
export function WikiCategoryScreen() {
  const { space: spaceId = "", category: categoryId = "" } = useLocalSearchParams<{ space: string; category?: string }>();
  const space = useSpace(spaceId), { ready } = useSocialStatus();
  const readable = useSocialSelector((s) => canReadWiki(s, spaceId));
  if (!space || !readable)
    return (
      <Screen title="Wiki" header={<ScreenHeader title="Wiki" />}>
        {ready ? (
          <Empty icon="books" title="Esta wiki no está disponible" body="Puede que el Entorno sea privado o que el enlace ya no exista." action={{ children: "Explorar Entornos", href: routes.explore() }} />
        ) : (
          <View style={{ gap: 14 }}><Skeleton height={200} radius={24} /><Skeleton height={110} radius={24} /><Skeleton height={110} radius={24} /></View>
        )}
      </Screen>
    );
  return <Category key={categoryId} space={space} categoryId={categoryId} />;
}
type CategorySheet = { open: boolean; draft: CategoryDraft };
const closed: CategorySheet = { open: false, draft: { id: null, parentId: null } };
function Category({ space, categoryId }: { space: SocialSpace; categoryId: string }) {
  const router = useRouter(), wide = useWide(), member = useIsMember(space.id), categories = useWikiCategories(space.id);
  const manages = useSocialSelector((s) => canManageWikiCategories(s, space.id));
  const [sheet, setSheet] = useState(closed), category = categories.find((item) => item.id === categoryId);
  return (
    <Screen
      title={`${category?.name ?? "Wiki"} · ${space.name}`}
      spaceId={space.id}
      scroll={false}
      maxWidth={1080}
      header={
        <ScreenHeader
          fallback={routes.wiki(space.id)}
          right={
            <>
              {member && wide && <IconButton icon="plus" label="Escribir una página" variant="glass" onPress={() => router.push(routes.editWikiPage(space.id))} />}
              {manages && category && <IconButton icon="edit" label="Editar categoría" variant="glass" onPress={() => setSheet({ open: true, draft: { id: category.id, parentId: category.parentId } })} />}
              {manages && <IconButton icon="folderPlus" label="Nueva categoría" variant="glass" onPress={() => setSheet({ open: true, draft: { id: null, parentId: categoryId } })} />}
            </>
          }
        >
          <CoverTitle from={110}>{category?.name ?? "Wiki"}</CoverTitle>
        </ScreenHeader>
      }
    >
      <WikiList space={space} category={category} categories={categories} member={member} onEditCategory={manages ? (id, parentId) => setSheet({ open: true, draft: { id, parentId } }) : undefined} />
      {manages && <CategorySheetOf space={space} categories={categories} sheet={sheet} onChange={setSheet} onRemoved={(id) => id === categoryId && router.replace(routes.wiki(space.id, category?.parentId))} />}
    </Screen>
  );
}
function CategorySheetOf({ space, categories, sheet, onChange, onRemoved }: { space: SocialSpace; categories: WikiCategory[]; sheet: CategorySheet; onChange: (sheet: CategorySheet) => void; onRemoved?: (id: string | null) => void }) {
  return <WikiCategorySheet open={sheet.open} onClose={() => onChange({ ...sheet, open: false })} draft={sheet.draft} spaceId={space.id} categories={categories} onRemoved={() => onRemoved?.(sheet.draft.id)} />;
}

const halves = [{ value: "pages", label: "Páginas", icon: "books" }, { value: "masks", label: "Máscaras", icon: "mask" }] as const;
type Half = (typeof halves)[number]["value"];
/** The wiki inside its Space, with its characters where they are used. */
export function WikiPart({ space, masks, usesMasks, onHalf }: { space: SocialSpace; masks: boolean; usesMasks: boolean; onHalf: (half: Half) => void }) {
  const router = useRouter(), member = useIsMember(space.id), categories = useWikiCategories(space.id);
  const manages = useSocialSelector((s) => canManageWikiCategories(s, space.id)), [sheet, setSheet] = useState(closed);
  const choice = usesMasks && <Segmented label="El mundo de este Entorno" options={halves} value={masks ? "masks" : "pages"} onChange={onHalf} />;
  if (masks) return <>{choice}<SpaceMasks spaceId={space.id} /></>;
  return (
    <>
      <WikiList
        space={space}
        categories={categories}
        member={member}
        onEditCategory={manages ? (id, parentId) => setSheet({ open: true, draft: { id, parentId } }) : undefined}
        lead={
          <>
            {choice}
            {(member || manages) && (
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
                {member && <Button icon="feather" onPress={() => router.push(routes.editWikiPage(space.id))}>Escribir una página</Button>}
                {manages && <Button variant="glass" icon="folderPlus" onPress={() => setSheet({ open: true, draft: { id: null, parentId: null } })}>Nueva categoría</Button>}
              </View>
            )}
          </>
        }
      />
      {manages && <CategorySheetOf space={space} categories={categories} sheet={sheet} onChange={setSheet} />}
    </>
  );
}

function WikiList({ space, category, categories, member, onEditCategory, lead }: {
  space: SocialSpace;
  /** Goes before everything, where the Space already has its own cover. */
  lead?: ReactNode;
  category?: WikiCategory;
  categories: WikiCategory[];
  member: boolean;
  onEditCategory?: (id: string, parentId: string | null) => void;
}) {
  const router = useRouter(), ownerId = useOwnerId(), { width } = usePane();
  const { top, bottom, width: room, scrollY } = useScreen();
  const reviewer = useSocialSelector((s) => canReviewWiki(s, space.id));
  const pages = useWikiPages(space.id);
  const [view, setView] = useState<WikiView>("pages"), [search, setSearch] = useState("");
  const published = pages.filter((page) => page.status === "approved");
  const mine = pages.filter((page) => page.authorId === ownerId && page.status !== "approved");
  const queue = pages.filter((page) => page.status === "submitted");
  const branch = category && wikiBranch(categories, category.id);
  const inside = branch ? published.filter((page) => page.categoryId && branch.has(page.categoryId)) : published;
  const words = plain(search).split(/\s+/).filter(Boolean);
  const matches = (page: WikiPage) => {
    const text = plain([page.title, page.summary, ...page.tags, ...page.infobox.map((row) => row.value), entryPlainText(page.body)].join(" "));
    return words.every((word) => text.includes(word));
  };
  const found = words.length ? inside.filter(matches).sort((a, b) => Number(plain(b.title).includes(words[0])) - Number(plain(a.title).includes(words[0]))) : inside;
  // A queue that has just been emptied goes back to the pages.
  const current: WikiView = (view === "mine" && !mine.length) || (view === "review" && !queue.length) ? "pages" : view;
  const data = current === "mine" ? mine : current === "review" ? queue : found;
  const columns = current !== "pages" ? 1 : width >= 1180 ? 4 : width >= 640 ? 3 : 2;
  const children = categories.filter((item) => item.parentId === (category?.id ?? null));
  const path = category ? wikiCategoryPath(categories, category.id) : [];
  const count = (id: string) => {
    const ids = wikiBranch(categories, id);
    return published.filter((page) => page.categoryId && ids.has(page.categoryId)).length;
  };
  const tabs: { value: WikiView; label: string }[] = [
    { value: "pages", label: "Páginas" },
    ...(mine.length ? [{ value: "mine", label: `Tuyas (${mine.length})` } as const] : []),
    ...(reviewer && queue.length ? [{ value: "review", label: `Revisión (${queue.length})` } as const] : []),
  ];
  const edge = 16 + Math.max(0, (room - 1080) / 2);
  const perRow = width >= 900 ? 4 : width >= 640 ? 3 : 2;
  const rows = Array.from({ length: Math.ceil(children.length / perRow) }, (_, row) => children.slice(row * perRow, (row + 1) * perRow));
  return (
    <View style={{ flex: 1 }}>
      <AnimatedLegendList
        key={`${current}:${columns}`}
        data={inRows(data, columns)}
        keyExtractor={([first]) => first.id}
        renderItem={({ item: row }) => (
          <TileRow
            row={row}
            columns={columns}
            width={1080}
            render={(page) => current === "pages"
              ? <PageTile page={page} cover={wikiCover(page, categories, space)} />
              : <PageRow page={page} cover={wikiCover(page, categories, space)} byline={current === "review"} />}
          />
        )}
        recycleItems
        estimatedItemSize={current === "pages" ? 216 : 110}
        sharedValues={{ scrollOffset: scrollY }}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingTop: top + 12, paddingBottom: bottom + 28 }}
        ListHeaderComponent={
          <View style={{ gap: 20, paddingBottom: 14, paddingHorizontal: edge }}>
            {lead}
            {category && (
              <CoverHeader picture={category.cover ?? path.at(-2)?.cover ?? spaceCover(space)} height={270}>
                <View style={{ gap: 7 }}>
                  <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 5 }}>
                    <Crumb label="Wiki" onPress={() => router.replace(routes.wiki(space.id))} />
                    {path.slice(0, -1).map((item) => <Crumb key={item.id} label={item.name} onPress={() => router.replace(routes.wiki(space.id, item.id))} />)}
                  </View>
                  <T variant="display">{category.name}</T>
                  <T variant="callout" tone="muted" numberOfLines={3}>
                    {category.description || `${counted(published.length, "página escrita", "páginas escritas")} entre quienes forman parte de este mundo.`}
                  </T>
                </View>
              </CoverHeader>
            )}
            {tabs.length > 1 && <Segmented label="Qué páginas ver" options={tabs} value={current} onChange={setView} />}
            {current === "pages" && (
              <>
                {(published.length > 0 || !!search) && <SearchField value={search} onChangeText={setSearch} placeholder={category ? `Buscar en ${category.name}` : "Buscar en la wiki"} />}
                {!words.length && children.length > 0 && (
                  <Section title={category ? "Subcategorías" : "Categorías"}>
                    <View style={{ gap: 12 }}>
                      {rows.map((row, index) => (
                        <View key={index} style={{ flexDirection: "row", gap: 12 }}>
                          {row.map((item) => <CategoryTile key={item.id} category={item} pages={count(item.id)} onPress={() => router.push(routes.wiki(space.id, item.id))} onLongPress={onEditCategory && (() => onEditCategory(item.id, item.parentId))} />)}
                          {Array.from({ length: children.length > 1 ? perRow - row.length : 0 }, (_, blank) => <View key={blank} style={{ flex: 1 }} />)}
                        </View>
                      ))}
                    </View>
                  </Section>
                )}
                {found.length > 0 && <T variant="heading">{words.length ? counted(found.length, "resultado", "resultados") : category ? "Páginas" : "Últimas páginas"}</T>}
              </>
            )}
            {current === "review" && <T variant="callout" tone="muted">Lee cada propuesta y publícala o explica qué le falta.</T>}
          </View>
        }
        ListEmptyComponent={
          words.length ? (
            <Empty icon="search" title="Sin resultados" body={`No hay páginas que hablen de «${search.trim()}».`} action={{ children: "Borrar búsqueda", onPress: () => setSearch("") }} />
          ) : (
            <Empty
              icon="books"
              title={category ? "Esta categoría está vacía" : "La wiki está por escribir"}
              body={member ? "Escribe la primera página. Hay plantillas para personajes, lugares, objetos y más." : "Únete al Entorno para escribir la primera página."}
              action={member ? { children: "Escribir página", icon: "feather", href: routes.editWikiPage(space.id) } : { children: "Ver el Entorno", href: routes.space(space.id) }}
            />
          )
        }
        style={{ flex: 1 }}
      />
    </View>
  );
}
export function Crumb({ label, onPress }: { label: string; onPress: () => void }) {
  const theme = useTheme();
  return (
    <Press role="link" label={label} hitSlop={10} onPress={onPress} style={{ flexDirection: "row", alignItems: "center", gap: 5 }}>
      <T variant="label" tone="accent">{label}</T>
      <Icon name="chevronRight" size={14} color={theme.inkMuted} />
    </Press>
  );
}
