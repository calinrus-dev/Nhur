import { useState } from "react";
import { View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import {
  canEditWikiPage,
  canReadWikiPage,
  canRemoveWikiPage,
  canReviewWiki,
  isPlainRating,
  opensWiki,
  placedRating,
  ratingRole,
  relatedWikiPages,
  wikiCategoryPath,
  type PictureRef,
  type WikiPage,
} from "@nhur/domain";
import { useIsMember, useOwnerId, useSpace } from "@/data/social/selectors";
import { openCopySheet } from "@/features/packs";
import { RateSheet, ReportSheet, Unavailable, useRating } from "@/features/safety";
import { SpaceDock } from "@/features/shell/space-dock";
import { useAreaReady } from "@/features/social/areas";
import { useSocialActions, useSocialSelector, useSocialStatus } from "@/features/social/social-context";
import { ActionSheet, Button, Card, Chip, confirm, Empty, Glass, IconButton, Notice, Picture, routes, Screen, ScreenHeader, ScrollRow, Section, Skeleton, T, ThemeScope, toast, useTheme, useWide } from "@/ui";
import { AuthorLine } from "./author-line";
import { startWriting } from "./comment-composer";
import { CommentThread } from "./comments";
import { entryParts } from "./entry-parts";
import { PinButton } from "./pin-button";
import { Reader } from "./reader";
import { ReasonSheet } from "./reason-sheet";
import { shareLink } from "./share";
import { PageTile, wikiCover, WikiStatusBadge } from "./wiki-parts";
import { Crumb, useWikiCategories, useWikiPages } from "./wiki-screen";

export function WikiPageScreen() {
  const { id } = useLocalSearchParams<{ id: string }>(), { ready } = useSocialStatus();
  const page = useSocialSelector((s) => s.wikiPages?.find((item) => item.id === id && canReadWikiPage(s, item) && opensWiki(s, item.spaceId, item)));
  if (page) return <PageView key={page.id} page={page} />;
  return (
    <Screen title="Página de la wiki" header={<ScreenHeader title="Wiki" />}>
      {ready ? (
        <Unavailable target={{ kind: "wiki", id }}>
          <Empty icon="book" title="Esta página no está disponible" body="Puede que se haya eliminado o que todavía sea un borrador." action={{ children: "Ir a Entornos", href: routes.spaces() }} />
        </Unavailable>
      ) : (
        <View style={{ gap: 16 }}><Skeleton height={240} radius={24} /><Skeleton width="60%" height={30} /><Skeleton /><Skeleton /></View>
      )}
    </Screen>
  );
}

function PageView({ page }: { page: WikiPage }) {
  const router = useRouter(), wide = useWide(), ownerId = useOwnerId(), space = useSpace(page.spaceId), member = useIsMember(page.spaceId), { mutate } = useSocialActions();
  const categories = useWikiCategories(page.spaceId), pages = useWikiPages(page.spaceId);
  const can = useSocialSelector((s) => ({ edit: canEditWikiPage(s, page), remove: canRemoveWikiPage(s, page), review: page.status === "submitted" && canReviewWiki(s, page.spaceId), rate: !!ratingRole(s, { kind: "wiki", id: page.id }) }));
  const rating = useRating((s) => placedRating(s, page)), canRate = useAreaReady("age") && can.rate, own = page.authorId === ownerId;
  const [menu, setMenu] = useState(false), [panel, setPanel] = useState<"report" | "rate" | null>(null);
  const path = wikiCategoryPath(categories, page.categoryId), related = relatedWikiPages(pages, page);
  // Here the veil decides, so the page keeps its own picture.
  const cover = page.cover ?? wikiCover(page, categories, space), parts = entryParts(page.body);
  async function remove() {
    if (!(await confirm({ title: `¿Eliminar ${page.title}?`, body: "Se borrará con sus comentarios. No se puede deshacer.", action: "Eliminar", danger: true }))) return;
    const result = await mutate({ type: "wiki_page_remove", pageId: page.id });
    if (!result.ok) return toast.error(result.error.message);
    toast.success("Página eliminada.");
    if (router.canGoBack()) router.back();
    else router.replace(routes.wiki(page.spaceId));
  }
  const infobox = page.infobox.length > 0 && <Infobox page={page} />;
  return (
    <>
      <Reader
        title={page.title}
        spaceId={page.spaceId}
        picture={cover}
        blocks={parts.blocks}
        veil={{ id: `wiki:${page.id}`, rating: isPlainRating(page.rating) ? undefined : rating, own: own || space?.ownerId === ownerId }}
        dock={<SpaceDock spaceId={page.spaceId} active="wiki" />}
        actions={
          <>
            {can.edit && <IconButton icon="edit" label="Editar página" onPress={() => router.push(routes.editWikiPage(page.spaceId, page.id))} />}
            <IconButton icon="more" label="Opciones" onPress={() => setMenu(true)} />
          </>
        }
        hero={
          <View style={{ gap: 8 }}>
            <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 5 }}>
              <Crumb label="Wiki" onPress={() => router.push(routes.wiki(page.spaceId))} />
              {path.map((item) => <Crumb key={item.id} label={item.name} onPress={() => router.push(routes.wiki(page.spaceId, item.id))} />)}
            </View>
            <T variant="display">{page.title}</T>
          </View>
        }
        lead={
          <>
            {page.status !== "approved" && (
              <View style={{ gap: 10 }}>
                <WikiStatusBadge status={page.status} />
                {!!page.reviewNote && page.authorId === ownerId && <Notice tone="warning">{page.reviewNote}</Notice>}
              </View>
            )}
            {can.review && <ReviewPanel page={page} />}
            {!!page.summary && <T variant="heading" weight="regular" tone="muted" accessibilityRole="none" style={{ lineHeight: 29 }}>{page.summary}</T>}
            {page.status === "approved" && (
              <ScrollRow label="Acciones de la página">
                {member && <Chip icon="chat" onPress={() => startWriting({ target: "wiki", targetId: page.id, spaceId: page.spaceId }, { mode: "new" })}>Comentar</Chip>}
                <PinButton pin={{ kind: "wiki", id: page.id }} chip />
                <Chip icon="share" onPress={() => void shareLink(page.title, routes.wikiPage(page.id))}>Compartir</Chip>
              </ScrollRow>
            )}
            {!wide && infobox}
          </>
        }
        after={
          <>
            {page.tags.length > 0 && (
              <ScrollRow label="Etiquetas">
                {page.tags.map((tag) => <Chip key={tag} icon="hash" onPress={() => router.push(routes.search(tag))}>{tag}</Chip>)}
              </ScrollRow>
            )}
            <View style={{ gap: 9 }}>
              <T variant="caption" tone="faint">Última edición</T>
              <View style={{ flexDirection: "row" }}><AuthorLine userId={page.authorId} name={page.authorName} spaceId={page.spaceId} createdAt={page.updatedAt} hideSpace /></View>
            </View>
            {related.length > 0 && (
              <Section title="Páginas relacionadas">
                <ScrollRow label="Páginas relacionadas" gap={12} snap={180}>
                  {related.map((item) => <View key={item.id} style={{ width: 168 }}><PageTile page={item} cover={wikiCover(item, categories, space)} /></View>)}
                </ScrollRow>
              </Section>
            )}
            {page.status === "approved" && <CommentThread target="wiki" targetId={page.id} spaceId={page.spaceId} authorId={page.authorId} />}
          </>
        }
        aside={infobox}
      />
      <ThemeScope spaceId={page.spaceId}>
        <ActionSheet
          open={menu}
          onClose={() => setMenu(false)}
          title={page.title}
          actions={[
            can.edit && { label: "Editar", icon: "edit", onPress: () => router.push(routes.editWikiPage(page.spaceId, page.id)) },
            { label: "Copiar", hint: "Para otra wiki o como plantilla", icon: "copy", onPress: () => openCopySheet({ kind: "wiki", spaceId: page.spaceId, pageId: page.id }) },
            { label: "Ver toda la wiki", icon: "books", onPress: () => router.push(routes.wiki(page.spaceId)) },
            canRate && { label: page.rating ? "Cambiar el aviso" : "Poner un aviso", icon: "shield", onPress: () => setPanel("rate") },
            !own && { label: "Denunciar", icon: "flag", danger: true, onPress: () => setPanel("report") },
            can.remove && { label: "Eliminar", icon: "trash", danger: true, onPress: () => void remove() },
          ]}
        />
        <RateSheet target={{ kind: "wiki", id: page.id }} open={panel === "rate"} onClose={() => setPanel(null)} />
        <ReportSheet target={{ kind: "wiki", id: page.id }} open={panel === "report"} onClose={() => setPanel(null)} />
      </ThemeScope>
    </>
  );
}

/** Facts at a glance, with the picture of the page when it has its own. */
export function Infobox({ page }: { page: { title: string; cover: PictureRef | null; infobox: WikiPage["infobox"] } }) {
  const theme = useTheme();
  return (
    <Glass solid style={{ overflow: "hidden" }}>
      {!!page.cover && <Picture source={page.cover} label={page.title} style={{ width: "100%", aspectRatio: 1.25 }} />}
      <View style={{ paddingVertical: 11, paddingHorizontal: 16, backgroundColor: theme.fill }}><T variant="subheading" align="center">{page.title}</T></View>
      {page.infobox.map((row, index) => (
        <View key={index} style={{ flexDirection: "row", gap: 14, paddingHorizontal: 16, paddingVertical: 10, borderTopWidth: 1, borderTopColor: theme.line }}>
          <T variant="caption" weight="semibold" tone="muted" style={{ width: 92, lineHeight: 20 }}>{row.label}</T>
          <T selectable variant="callout" style={{ flex: 1 }}>{row.value}</T>
        </View>
      ))}
    </Glass>
  );
}
function ReviewPanel({ page }: { page: WikiPage }) {
  const { mutate } = useSocialActions();
  const [busy, setBusy] = useState(false), [rejecting, setRejecting] = useState(false);
  const review = async (approve: boolean, note: string) => {
    const result = await mutate({ type: "wiki_page_review", pageId: page.id, approve, note, at: new Date().toISOString() });
    if (result.ok) toast.success(approve ? "Página publicada en la wiki." : "Devuelta a su autor con tu nota.");
    return result.ok ? null : result.error.message;
  };
  async function approve() {
    setBusy(true);
    const problem = await review(true, "");
    setBusy(false);
    if (problem) toast.error(problem);
  }
  return (
    <Card>
      <T variant="subheading">{page.authorName} propone esta página</T>
      <T variant="callout" tone="muted">Léela y decide si entra en la wiki.</T>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
        <Button icon="check" loading={busy} onPress={() => void approve()}>Publicar</Button>
        <Button variant="glass" icon="undo" onPress={() => setRejecting(true)}>Pedir cambios</Button>
      </View>
      <ReasonSheet
        open={rejecting}
        onClose={() => setRejecting(false)}
        title="Pedir cambios"
        body="Quien la escribió verá tu nota y podrá enviarla otra vez."
        reasons={["Falta información", "Contradice otra página", "Ya existe una página igual", "Revisa la ortografía"]}
        action="Devolver"
        onSend={(note) => review(false, note)}
      />
    </Card>
  );
}
