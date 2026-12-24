import { useEffect, useEffectEvent, useState } from "react";
import { AppState, Keyboard, Platform, StyleSheet, View } from "react-native";
import * as Clipboard from "expo-clipboard";
import { useIsFocused, useLocalSearchParams, useNavigation } from "expo-router";
import { useRouter } from "@/hooks/use-router";
import { randomUUID } from "expo-crypto";
import { canEditEntry, ENTRY_BODY_LIMIT, rememberCopy, type EntryDraft, type EntryFormat, type SocialState } from "@nhur/domain";
import { blocksToText, entryPlainText } from "@nhur/blocks";
import { formatInfo } from "@/features/content/formats";
import { openCopySheet } from "@/features/packs";
import { blocksSource, pasteHere } from "@/features/packs/own-blocks";
import { entryLayouts } from "@/features/social/entry-layouts";
import { useChannel, useSpace } from "@/data/social/selectors";
import { useSocialActions, useSocialStatus, useSocialStore } from "@/features/social/social-context";
import { ActionSheet, Button, confirm, Empty, Icon, IconButton, Press, routes, Screen, ScreenHeader, Skeleton, T, toast, useTheme } from "@/ui";
import { AddSheet, BlockMenu, LinkSheet, PickedSheet } from "./block-sheets";
import { Canvas } from "./canvas";
import { ComposerProvider, createComposer, listenCopies, pageBlocks, sameAsEntry, useCompose, useComposer } from "./composer";
import { chooseCover } from "./cover";
import { freshCopy, fromLoose, isUntouched, starterBlocks, withExtras } from "./document";
import { readPasted, useEditorKeys } from "./keys";
import { LookSheet } from "./look-sheet";
import { Preview } from "./preview";
import { checkPage, knowsPlace, usePublish } from "./publish";
import { PublishSheet } from "./publish-sheet";
import { FloatingSuggestions, useMenuBesideText } from "./suggest";
import { DesignSheet, ImportSheet, useSaveTemplate } from "./templates";
import { Toolbar } from "./toolbar";
import { NoticeSheet } from "./widget-blocks";

type Params = { draft?: string; entry?: string; space?: string; channel?: string; format?: string; layout?: string; newTemplate?: string; templatePicker?: string };
const formatOf = (value: string | undefined): EntryFormat => (value && Object.hasOwn(formatInfo, value) ? (value as EntryFormat) : "blog");

/** The stored draft, a copy of the Entry to edit, or a new one for the Space and format of the link. */
function openDraft(state: SocialState, params: Params): EntryDraft | null {
  if (params.draft) return state.drafts.find((draft) => draft.id === params.draft) ?? null;
  if (params.entry) {
    const entry = state.entries.find((item) => item.id === params.entry);
    if (!entry || !canEditEntry(state, entry)) return null;
    const sourceRevision = entry.revision ?? 1;
    // Going back to a half-finished edit is better than starting a second one over the same text.
    return state.drafts.find((draft) => draft.editingEntryId === entry.id && draft.sourceRevision === sourceRevision)
      ?? { ...entry, id: randomUUID(), editingEntryId: entry.id, sourceRevision, updatedAt: new Date().toISOString() };
  }
  const layout = entryLayouts.find((item) => item.id === params.layout), format = layout ? "blog" : formatOf(params.format);
  return {
    id: randomUUID(),
    // Kept even before the Space has loaded: falling back to Global would show the Entry to everyone.
    spaceId: params.space ?? null,
    channelId: (params.space && params.channel) || null,
    title: "",
    body: blocksToText(layout ? layout.blocks.map(freshCopy) : format === "blog" ? [] : starterBlocks(format)),
    format,
    art: null,
    ...(params.newTemplate === "1" ? { kind: "template", editingTemplateId: randomUUID() } : {}),
    updatedAt: new Date().toISOString(),
  };
}

export function ComposeScreen() {
  const params = useLocalSearchParams<Params>(), { ready } = useSocialStatus();
  if (ready) return <Session params={params} />;
  return (
    <Screen title="Escribir" header={<ScreenHeader title="" />}>
      <Skeleton width="70%" height={36} />
      <Skeleton /><Skeleton /><Skeleton width="55%" />
    </Screen>
  );
}
const requestOf = ({ draft, entry, space, channel, format, layout, newTemplate }: Params) => draft ?? [entry, space, channel, format, layout, newTemplate].join("|");
/** Keeps the same page while its address gains the draft it was saved in, and opens another when the link changes. */
function Session({ params }: { params: Params }) {
  const store = useSocialStore();
  const open = () => ({ request: requestOf(params), draft: openDraft(store.getState(), params) });
  const [session, setSession] = useState(open);
  if (session.request !== requestOf(params) && (!params.draft || session.draft?.id !== params.draft)) setSession(open());
  if (!session.draft)
    return (
      <Screen title="Borrador" header={<ScreenHeader title="Borrador" />}>
        <Empty icon="feather" title="Este borrador ya no está" body="Puede que lo publicaras o que esté en otro dispositivo." action={{ children: "Escribir algo nuevo", href: routes.compose() }} />
      </Screen>
    );
  return <Page key={session.draft.id} draft={session.draft} designs={params.templatePicker === "1"} />;
}

function Page({ draft, designs }: { draft: EntryDraft; designs: boolean }) {
  const { update } = useSocialActions(), router = useRouter(), store = useSocialStore(), navigation = useNavigation();
  // Reloading the page has to open the same draft.
  const [composer] = useState(() => createComposer(draft, { update, onStored: (id) => navigation.isFocused() && router.setParams({ draft: id }) }));
  const template = draft.kind === "template" && !!draft.editingTemplateId;
  const leave = useEffectEvent(() => {
    const now = composer.currentDraft(), entry = store.getState().entries.find((item) => item.id === now.editingEntryId);
    const useless = entry ? sameAsEntry(now, entry) : !now.title.trim() && isUntouched(pageBlocks(composer.getState())) && !now.cover;
    if (!useless) return void composer.save();
    if (!store.getState().drafts.some((item) => item.id === now.id)) return composer.finish();
    composer.finish();
    void update((s) => ({ ...s, drafts: s.drafts.filter((item) => item.id !== now.id) }));
  });
  useEffect(() => {
    // Going to the background can be the last thing that happens to the app.
    const state = AppState.addEventListener("change", (next) => {
      if (next !== "active") void composer.save();
    });
    composer.resume();
    return () => {
      state.remove();
      leave();
    };
  }, [composer]);
  useEffect(() => listenCopies((blocks) => {
    const { name, body, spaceId } = blocksSource(blocks, composer.getState().draft.spaceId);
    void update((s) => rememberCopy(s, { id: randomUUID(), piece: { kind: "blocks", name, content: { body } }, spaceId: spaceId ?? null, at: new Date().toISOString() }));
  }), [composer, update]);
  return (
    <ComposerProvider value={composer}>
      <Editor template={template} designs={designs} />
    </ComposerProvider>
  );
}

type SheetName = "add" | "designs" | "import" | "publish" | "options" | "look" | "link" | "paint" | null;
function Editor({ template, designs }: { template: boolean; designs: boolean }) {
  const composer = useComposer(), store = useSocialStore(), publishing = usePublish(), beside = useMenuBesideText(), focused = useIsFocused();
  const place = useCompose((s) => ({ spaceId: s.draft.spaceId, channelId: s.draft.channelId }));
  const notice = useCompose((s) => (s.panel?.kind === "notice" ? s.panel.id : null));
  const [reading, setReading] = useState(false), [sheet, setSheet] = useState<SheetName>(designs ? "designs" : null);
  const saveTemplate = useSaveTemplate();
  const show = (name: SheetName) => {
    Keyboard.dismiss();
    setSheet(name);
  };
  const close = () => setSheet(null);
  const link = () => show("link");
  useEditorKeys(composer, focused && !reading, (id) => composer.openPanel("menu", id), link);
  const publish = async () => {
    Keyboard.dismiss();
    if (template) return void saveTemplate(composer, true);
    if (!checkPage(composer)) return setReading(false);
    if (!knowsPlace(store.getState(), composer.getState().draft)) return setSheet("publish");
    // The place is known, so there is nothing to ask. If something fails, it is explained where it can be fixed.
    if (!(await publishing.publish())) {
      if (Object.keys(composer.getState().problems).length) setReading(false);
      else setSheet("publish");
    }
  };
  return (
    <Screen
      title={template ? "Plantilla" : "Escribir"}
      {...place}
      scroll={false}
      header={
        <EditorHeader
          reading={reading}
          template={template}
          busy={publishing.busy}
          stage={publishing.stage}
          onRead={() => {
            Keyboard.dismiss();
            composer.pick([]);
            setReading(!reading);
          }}
          onPlace={() => show("publish")}
          onOptions={() => show("options")}
          onPublish={() => void publish()}
        />
      }
      footer={reading ? <View /> : <Toolbar onAdd={() => show("add")} onLink={link} onPaint={() => show("paint")} />}
    >
      {/* The page stays mounted under the preview, so coming back finds it exactly as it was. */}
      <View style={[StyleSheet.absoluteFill, reading && { display: "none" }]}>
        <Canvas onLook={() => show("look")} onDesigns={() => show("designs")} template={template} />
        {beside && <FloatingSuggestions />}
      </View>
      {reading && <Preview />}
      <AddSheet open={sheet === "add"} onClose={close} />
      <BlockMenu onLink={link} />
      <NoticeSheet id={notice} onClose={() => composer.setState({ panel: null })} />
      <PickedSheet open={sheet === "paint"} onClose={close} />
      <LinkSheet open={sheet === "link"} onClose={close} />
      <LookSheet open={sheet === "look"} onClose={close} />
      <DesignSheet open={sheet === "designs"} onClose={close} />
      <ImportSheet open={sheet === "import"} onClose={close} />
      <PublishSheet open={sheet === "publish"} onClose={close} publishing={publishing} />
      <OptionsSheet open={sheet === "options"} onClose={close} template={template} onShow={show} onSaveTemplate={() => void saveTemplate(composer, false)} />
    </Screen>
  );
}

function EditorHeader({ reading, template, busy, stage, onRead, onPlace, onOptions, onPublish }: { reading: boolean; template: boolean; busy: boolean; stage: string; onRead: () => void; onPlace: () => void; onOptions: () => void; onPublish: () => void }) {
  const router = useRouter();
  const editing = useCompose((s) => !!s.draft.editingEntryId);
  return (
    <ScreenHeader
      back={false}
      left={<IconButton icon="close" label="Cerrar" onPress={() => (router.canGoBack() ? router.back() : router.replace(routes.global()))} />}
      right={
        <View style={{ flexDirection: "row", alignItems: "center" }}>
          <IconButton icon="more" label="Más opciones" onPress={onOptions} />
          <IconButton icon={reading ? "edit" : "eye"} label={reading ? "Seguir escribiendo" : "Vista previa"} selected={reading} onPress={onRead} />
          <Button size="sm" loading={busy} onPress={onPublish} style={{ marginLeft: 6, minHeight: 40, alignSelf: "center" }}>{template || editing ? "Guardar" : "Publicar"}</Button>
        </View>
      }
    >
      {!template && <Destination onPress={onPlace} />}
      {stage ? <T variant="caption" tone="muted" numberOfLines={1} accessibilityLiveRegion="polite">{stage}</T> : <SaveState />}
    </ScreenHeader>
  );
}
/** Where it will go. Touching it changes the place and everything else about the publication. */
function Destination({ onPress }: { onPress: () => void }) {
  const theme = useTheme(), draft = useCompose((s) => s.draft), space = useSpace(draft.spaceId), channel = useChannel(draft.channelId);
  const name = [space?.name ?? "Global", channel && `#${channel.name}`].filter(Boolean).join(" · ");
  return (
    <Press label={`Se publicará en ${name}`} hint="Cambia el lugar, quién la ve y las etiquetas" hitSlop={8} onPress={onPress} style={{ flexDirection: "row", alignItems: "center", gap: 3, alignSelf: "flex-start", maxWidth: "100%" }}>
      <T variant="label" weight="semibold" numberOfLines={1} style={{ flexShrink: 1 }}>{name}</T>
      <Icon name="chevronDown" size={14} color={theme.inkMuted} />
    </Press>
  );
}
function SaveState() {
  const composer = useComposer(), theme = useTheme();
  const { saved, failure } = useCompose((s) => ({ saved: s.saved, failure: s.failure }));
  if (saved === "clean") return null;
  if (saved === "failed")
    return (
      <Press label={`Sin guardar. ${failure} Reintentar`} hitSlop={10} onPress={() => void composer.save().then((done) => !done && toast.error(composer.getState().failure))}>
        <T variant="caption" weight="semibold" tone="danger" numberOfLines={1}>Sin guardar · Reintentar</T>
      </Press>
    );
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }} accessibilityLiveRegion="none">
      <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: saved === "saved" ? theme.success : theme.inkFaint }} />
      <T variant="caption" tone="faint" numberOfLines={1}>{saved === "saved" ? "Guardado" : "Guardando…"}</T>
    </View>
  );
}

function OptionsSheet({ open, onClose, template, onShow, onSaveTemplate }: { open: boolean; onClose: () => void; template: boolean; onShow: (name: SheetName) => void; onSaveTemplate: () => void }) {
  const composer = useComposer(), router = useRouter(), { update } = useSocialActions();
  const { body, editing } = useCompose((s) => ({ body: open ? blocksToText(withExtras(pageBlocks(s), s)) : "", editing: !!s.draft.editingEntryId }));
  const words = open ? entryPlainText(body).split(/\s+/).filter(Boolean).length : 0;
  const discard = async () => {
    if (!(await confirm({ title: editing ? "¿Descartar los cambios?" : "¿Descartar el borrador?", body: editing ? "La Entrada publicada se queda como estaba." : "Se borrará de este dispositivo y no se puede recuperar.", action: "Descartar", danger: true }))) return;
    composer.finish();
    const { id } = composer.getState().draft;
    const result = await update((s) => ({ ...s, drafts: s.drafts.filter((item) => item.id !== id) }));
    if (!result.ok) {
      composer.resume();
      return void toast.error(result.error.message);
    }
    if (router.canGoBack()) router.back();
    else router.replace(routes.global());
  };
  const paste = async () => {
    try {
      const text = await Clipboard.getStringAsync(), html = await Clipboard.getStringAsync({ preferredFormat: Clipboard.StringFormat.HTML });
      const blocks = readPasted(text, html === text ? "" : html);
      if (!blocks.length) return void toast.info("No hay texto copiado.");
      composer.addBlocks(blocks.map((block) => ("id" in block ? freshCopy(block) : fromLoose(block))));
    } catch {
      toast.error("No se ha podido leer lo copiado.");
    }
  };
  const collect = () => {
    const title = composer.getState().title.trim();
    openCopySheet({ kind: "piece", piece: { kind: "entry", name: title || "Página sin título", content: { title, body } } });
  };
  return (
    <ActionSheet
      open={open}
      onClose={onClose}
      title="Opciones"
      subtitle={`${words.toLocaleString("es-ES")} palabras · ${body.length.toLocaleString("es-ES")} de ${ENTRY_BODY_LIMIT.toLocaleString("es-ES")} caracteres con su formato`}
      actions={[
        { label: "Aspecto de la página", icon: "palette", hint: "Papel, letra, tamaño, ancho e icono", onPress: () => onShow("look") },
        !template && { label: "Portada", icon: "image", onPress: chooseCover },
        { label: "Usar una plantilla", icon: "template", onPress: () => onShow("designs") },
        !template && { label: "Guardar como plantilla", icon: "bookmark", hint: "Para empezar otras Entradas igual", onPress: onSaveTemplate },
        { label: "Copiar o añadir a un pack", icon: "gift", hint: "La página entera", onPress: collect },
        { label: "Pegar de lo que has copiado", icon: "copy", hint: "Bloques y páginas de cualquier parte de Nhur", onPress: () => pasteHere(composer) },
        // Browsers already hear the paste of the keyboard.
        Platform.OS !== "web" && { label: "Pegar con formato", icon: "download", hint: "Convierte títulos, listas y tablas en bloques", onPress: () => void paste() },
        { label: "Pegar texto de Amino", icon: "download", hint: "Conserva negritas, cursivas y centrados", onPress: () => onShow("import") },
        { label: "Elegir varios bloques", icon: "listChecks", onPress: () => composer.pick([composer.getState().order[0]]) },
        { label: editing ? "Descartar los cambios" : "Descartar el borrador", icon: "trash", danger: true, onPress: () => void discard() },
      ]}
    />
  );
}
