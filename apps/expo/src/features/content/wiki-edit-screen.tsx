import { useEffect, useState } from "react";
import { View } from "react-native";
import { useLocalSearchParams, useNavigation, type Href } from "expo-router";
import { useRouter } from "@/hooks/use-router";
import { usePreventRemove } from "expo-router/react-navigation";
import { KeyboardStickyView } from "react-native-keyboard-controller";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { randomUUID } from "expo-crypto";
import { blocksToText } from "@nhur/blocks";
import { canEditWikiPage, canReviewWiki, opensWiki, placedRating, wikiCategoryPath, wikiLimits, type Block, type ContentRating, type PictureRef, type SocialSpace, type WikiPage } from "@nhur/domain";
import { BlockRenderer } from "@/blocks/renderer/block-renderer";
import { pickPicture } from "@/data/media/pick-picture";
import { useIsMember, useMember, useOwnerId, useSpace } from "@/data/social/selectors";
import { RatingField, Unavailable, useRating } from "@/features/safety";
import { useSocialActions, useSocialSelector, useSocialStatus } from "@/features/social/social-context";
import { Button, Card, Chip, confirm, Empty, Field, Glass, Icon, IconButton, Notice, Picture, Press, Reveal, routes, Screen, ScreenHeader, Section, Sheet, Skeleton, T, toast, useTheme, useWide } from "@/ui";
import { BlockEditor, createBlock, finishBlocks, FormatBar, useBlockEditor } from "./block-editor";
import { entryParts } from "./entry-parts";
import { Infobox } from "./wiki-page-screen";
import { wikiIcon } from "./wiki-parts";
import { useWikiCategories } from "./wiki-screen";
import { wikiTemplates, type WikiTemplate } from "./wiki-templates";

export function WikiEditScreen() {
  const { space: spaceId = "", id } = useLocalSearchParams<{ space: string; id?: string }>();
  const { ready } = useSocialStatus(), space = useSpace(spaceId), member = useIsMember(spaceId);
  const page = useSocialSelector((s) => s.wikiPages?.find((item) => item.id === id && item.spaceId === spaceId && canEditWikiPage(s, item) && opensWiki(s, spaceId, item)));
  const allowed = useSocialSelector((s) => opensWiki(s, spaceId));
  // Copied once: what arrives while someone writes does not touch their text.
  const [start, setStart] = useState<{ page: WikiPage | null; template: WikiTemplate } | null>(null);
  if (!start && id && page) setStart({ page, template: wikiTemplates.at(-1)! });
  if (space && member && allowed && start) return <PageEditor space={space} page={start.page} template={start.template} />;
  return (
    <Screen title="Escribir en la wiki" spaceId={space?.id} header={<ScreenHeader title={id ? "Editar página" : "Nueva página"} subtitle={space?.name} fallback={space ? routes.wiki(space.id) : routes.spaces()} />}>
      {!ready ? (
        <View style={{ gap: 14 }}><Skeleton height={90} radius={20} /><Skeleton height={90} radius={20} /><Skeleton height={90} radius={20} /></View>
      ) : space && !allowed ? (
        <Unavailable target={{ kind: "space", id: spaceId }}>{null}</Unavailable>
      ) : !space || (id && !page) ? (
        <Empty icon="book" title="No puedes editar esta página" body="Solo su autor y quienes revisan la wiki pueden cambiarla." action={{ children: "Volver a la wiki", href: space ? routes.wiki(space.id) : routes.spaces() }} />
      ) : !member ? (
        <Empty icon="books" title="Únete para escribir" body={`Las páginas de la wiki las escriben los miembros de ${space.name}.`} action={{ children: "Ver el Entorno", href: routes.space(space.id) }} />
      ) : (
        <>
          <T variant="title">¿Qué vas a contar?</T>
          <TemplateGrid onPick={(template) => setStart({ page: null, template })} />
        </>
      )}
    </Screen>
  );
}
function TemplateGrid({ onPick }: { onPick: (template: WikiTemplate) => void }) {
  const theme = useTheme();
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 12 }}>
      {wikiTemplates.map((template, index) => (
        <Reveal key={template.id} index={index} style={{ flexBasis: 150, flexGrow: 1 }}>
          <Press label={`${template.name}. ${template.detail}`} onPress={() => onPick(template)}>
            <Card style={{ height: 138, justifyContent: "space-between" }}>
              <View style={{ width: 44, height: 44, borderRadius: theme.radius.sm, alignItems: "center", justifyContent: "center", backgroundColor: theme.wash }}><Icon name={template.icon} size={22} color={theme.accentInk} /></View>
              <View style={{ gap: 2 }}>
                <T variant="subheading">{template.name}</T>
                <T variant="caption" tone="muted" numberOfLines={2}>{template.detail}</T>
              </View>
            </Card>
          </Press>
        </Reveal>
      ))}
    </View>
  );
}

interface Form { title: string; summary: string; cover: PictureRef | null; categoryId: string | null; infobox: WikiPage["infobox"]; tags: string; rating: ContentRating | undefined; blocks: Block[] }
const readTags = (value: string) => [...new Set(value.split(/[,\n]/).map((tag) => tag.trim().replace(/^#/, "")).filter(Boolean))];

function PageEditor({ space, page, template }: { space: SocialSpace; page: WikiPage | null; template: WikiTemplate }) {
  const router = useRouter(), navigation = useNavigation(), theme = useTheme(), wide = useWide(), insets = useSafeAreaInsets();
  const ownerId = useOwnerId(), author = useMember(ownerId, space.id), { mutate } = useSocialActions();
  const reviewer = useSocialSelector((s) => canReviewWiki(s, space.id)), floor = useRating((s) => placedRating(s, { spaceId: space.id }));
  const [pageId] = useState(() => page?.id ?? randomUUID());
  const [form, setForm] = useState<Form>(() => ({
    title: page?.title ?? "",
    summary: page?.summary ?? "",
    cover: page?.cover ?? null,
    categoryId: page?.categoryId ?? null,
    infobox: page?.infobox ?? template.infobox,
    tags: page?.tags.join(", ") ?? "",
    rating: page?.rating,
    blocks: page ? entryParts(page.body).blocks : template.blocks.map(createBlock),
  }));
  const [dirty, setDirty] = useState(false), [busy, setBusy] = useState<"draft" | "send" | null>(null), [error, setError] = useState("");
  const [preview, setPreview] = useState(false), [leaving, setLeaving] = useState<Href | null>(null);
  const patch = (change: Partial<Form>) => {
    setForm((current) => ({ ...current, ...change }));
    setDirty(true);
    setError("");
  };
  const editor = useBlockEditor(form.blocks, (blocks) => patch({ blocks }));
  usePreventRemove(dirty && !leaving, ({ data }) => {
    void confirm({ title: "¿Salir sin guardar?", body: "Perderás los cambios de esta página. Puedes guardarla como borrador.", action: "Salir sin guardar", danger: true }).then((accepted) => accepted && navigation.dispatch(data.action));
  });
  useEffect(() => {
    if (!leaving) return;
    // The page is already behind when it was opened from there.
    if (page && router.canGoBack()) router.back();
    else router.replace(leaving);
  }, [leaving, page, router]);

  const finished = finishBlocks(form.blocks), body = blocksToText(finished.blocks);
  const infobox = form.infobox.filter((row) => row.label.trim() && row.value.trim());
  const published = page?.status === "approved", direct = reviewer;
  async function choose() {
    try {
      const cover = await pickPicture(ownerId, [16, 9]);
      if (cover) patch({ cover });
    } catch {
      toast.error("No se ha podido abrir la imagen.");
    }
  }
  async function save(kind: "draft" | "send") {
    if (kind === "send" && !form.title.trim()) return setError("Ponle un título para enviarla.");
    if (kind === "send" && !body.trim()) return setError("Escribe algo en Contenido para enviarla.");
    if (finished.error) return setError(finished.error);
    if (kind === "send" && published && !direct && !(await confirm({ title: "¿Enviar los cambios?", body: "La página saldrá de la wiki hasta que alguien la revise.", action: "Enviar a revisión" }))) return;
    const now = new Date().toISOString();
    setBusy(kind);
    const result = await mutate({
      type: "wiki_page_save",
      page: {
        id: pageId,
        spaceId: space.id,
        categoryId: form.categoryId,
        title: form.title,
        summary: form.summary,
        cover: form.cover,
        body,
        infobox: infobox.map((row) => ({ label: row.label.trim(), value: row.value.trim() })),
        tags: readTags(form.tags),
        ...(form.rating ? { rating: form.rating } : {}),
        authorId: page?.authorId ?? ownerId,
        authorName: page?.authorName ?? author.name.slice(0, 40),
        status: kind === "draft" ? "draft" : direct ? "approved" : "submitted",
        createdAt: page?.createdAt ?? now,
        updatedAt: now,
      },
    });
    setBusy(null);
    if (!result.ok) return setError(result.error.message);
    setDirty(false);
    if (kind === "draft") return toast.success("Borrador guardado.");
    toast.success(direct ? "Página publicada." : "Enviada a revisión.");
    setLeaving(routes.wikiPage(pageId));
  }
  const used = body.length / wikiLimits.body;
  return (
    <>
      <Screen
        title={page ? `Editar ${page.title}` : "Nueva página"}
        spaceId={space.id}
        header={<ScreenHeader title={page ? "Editar página" : `Nueva: ${template.name.toLocaleLowerCase("es")}`} subtitle={space.name} fallback={routes.wiki(space.id)} right={<IconButton icon="eye" label="Vista previa" onPress={() => setPreview(true)} />} />}
        footer={
          <KeyboardStickyView offset={{ closed: 0, opened: insets.bottom }}>
            <Glass overlay radius={0} border={false} style={{ paddingHorizontal: 16, paddingTop: 8, paddingBottom: insets.bottom + 10, gap: 8 }}>
              <View style={{ width: "100%", maxWidth: 760, alignSelf: "center", gap: 8 }}>
                <FormatBar editor={editor} />
                {!!error && <T variant="caption" tone="danger" accessibilityLiveRegion="polite">{error}</T>}
                {used > 0.8 && !error && <T variant="caption" tone={used > 1 ? "danger" : "warning"}>{Math.round(used * 100)} % del espacio de la página</T>}
                {!editor.activeId && (
                  <View style={{ flexDirection: "row", justifyContent: "flex-end", gap: 10 }}>
                    {!published && (!page || page.authorId === ownerId) && <Button variant="glass" loading={busy === "draft"} disabled={!form.title.trim() || busy !== null || !dirty} onPress={() => void save("draft")}>Guardar borrador</Button>}
                    <Button icon={direct ? "check" : "send"} loading={busy === "send"} disabled={used > 1 || busy !== null} onPress={() => void save("send")}>{direct ? "Publicar" : "Enviar"}</Button>
                  </View>
                )}
              </View>
            </Glass>
          </KeyboardStickyView>
        }
      >
        {page?.status === "rejected" && !!page.reviewNote && <Notice tone="warning">{page.reviewNote}</Notice>}
        <Press label={form.cover ? "Cambiar portada" : "Elegir portada"} pressScale={0.99} onPress={() => void choose()} style={{ height: wide ? 260 : 180, borderRadius: theme.radius.lg, borderCurve: "continuous", overflow: "hidden" }}>
          <Picture source={form.cover} style={{ flex: 1 }} />
          <View pointerEvents="none" style={{ position: "absolute", right: 12, bottom: 12 }}><Chip icon="camera" color="#FFFFFF" style={{ backgroundColor: "rgba(0, 0, 0, 0.5)" }}>{form.cover ? "Cambiar portada" : "Elegir portada"}</Chip></View>
        </Press>
        {!!form.cover && <Button size="sm" variant="ghost" icon="close" onPress={() => patch({ cover: null })}>Quitar portada</Button>}
        <Field label="Título" value={form.title} onChangeText={(title) => patch({ title })} onFocus={() => editor.activate(null)} maxLength={wikiLimits.title} placeholder="Cómo se llama" />
        <Field label="Resumen" value={form.summary} onChangeText={(summary) => patch({ summary })} onFocus={() => editor.activate(null)} maxLength={wikiLimits.summary} counter multiline placeholder="Una o dos frases para la portada de la wiki" />
        <CategoryPicker spaceId={space.id} value={form.categoryId} onChange={(categoryId) => patch({ categoryId })} />
        <InfoboxFields rows={form.infobox} onChange={(rows) => patch({ infobox: rows })} onFocus={() => editor.activate(null)} />
        <Section title="Contenido" subtitle="Una línea en blanco empieza un bloque nuevo.">
          <Card style={{ paddingRight: 10 }}><BlockEditor editor={editor} /></Card>
        </Section>
        <Field label="Etiquetas" value={form.tags} onChangeText={(tags) => patch({ tags })} onFocus={() => editor.activate(null)} autoCapitalize="none" placeholder="héroe, norte, magia" hint="Separadas por comas, hasta 12" />
        <RatingField value={form.rating} floor={floor} onChange={(rating) => patch({ rating })} />
      </Screen>
      <Sheet open={preview} onClose={() => setPreview(false)} title="Vista previa" size="tall">
        <T variant="display">{form.title.trim() || "Sin título"}</T>
        {!!form.summary.trim() && <T variant="heading" weight="regular" tone="muted" accessibilityRole="none">{form.summary.trim()}</T>}
        {infobox.length > 0 && <Infobox page={{ title: form.title, cover: form.cover, infobox }} />}
        {finished.error ? <Notice tone="warning">{finished.error}</Notice> : finished.blocks.length ? <BlockRenderer blocks={finished.blocks} /> : <T tone="muted">Todavía no has escrito nada.</T>}
      </Sheet>
    </>
  );
}
function CategoryPicker({ spaceId, value, onChange }: { spaceId: string; value: string | null; onChange: (id: string | null) => void }) {
  const categories = useWikiCategories(spaceId);
  if (!categories.length) return null;
  const ordered = categories
    .map((category) => ({ category, path: wikiCategoryPath(categories, category.id).map((item) => item.name).join(" › ") }))
    .sort((a, b) => a.path.localeCompare(b.path, "es"));
  return (
    <View style={{ gap: 9 }}>
      <T variant="label" tone="muted">Categoría</T>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        <Chip selected={!value} onPress={() => onChange(null)}>Sin categoría</Chip>
        {ordered.map(({ category, path }) => <Chip key={category.id} icon={wikiIcon(category.icon)} selected={value === category.id} onPress={() => onChange(category.id)}>{path}</Chip>)}
      </View>
    </View>
  );
}
function InfoboxFields({ rows, onChange, onFocus }: { rows: WikiPage["infobox"]; onChange: (rows: WikiPage["infobox"]) => void; onFocus: () => void }) {
  const theme = useTheme();
  const change = (index: number, value: Partial<WikiPage["infobox"][number]>) => onChange(rows.map((row, i) => (i === index ? { ...row, ...value } : row)));
  return (
    <Section title="Ficha" subtitle="Los datos que se ven de un vistazo. Lo que dejes vacío no aparece.">
      <View style={{ gap: 8 }}>
        {rows.map((row, index) => (
          <View key={index} style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <Field accessibilityLabel={`Nombre del dato ${index + 1}`} value={row.label} maxLength={wikiLimits.label} placeholder="Dato" onFocus={onFocus} onChangeText={(label) => change(index, { label })} style={{ width: "36%" }} />
            <Field accessibilityLabel={row.label || `Valor del dato ${index + 1}`} value={row.value} maxLength={wikiLimits.value} placeholder="Valor" onFocus={onFocus} onChangeText={(value) => change(index, { value })} style={{ flex: 1 }} />
            <IconButton icon="close" label={`Quitar ${row.label || "dato"}`} size="sm" color={theme.inkMuted} onPress={() => onChange(rows.filter((_, i) => i !== index))} />
          </View>
        ))}
        {rows.length < wikiLimits.infobox && <Button size="sm" variant="glass" icon="plus" onPress={() => onChange([...rows, { label: "", value: "" }])}>Añadir dato</Button>}
      </View>
    </Section>
  );
}
