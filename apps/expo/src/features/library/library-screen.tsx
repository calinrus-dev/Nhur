import { useEffect, useState, type ReactNode } from "react";
import { BackHandler, View } from "react-native";
import { useLocalSearchParams } from "expo-router";
import { useRouter } from "@/hooks/use-router";
import { LegendList } from "@legendapp/list/react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { blocksToText, isPageBlock } from "@nhur/blocks";
import { relativeTime, type EntryFolder, type PieceSource } from "@nhur/domain";
import { fileSize } from "@/blocks/renderer/file-card";
import { Tick } from "@/blocks/renderer/marks";
import {
  ActionSheet, Button, Empty, Field, Glass, Icon, IconButton, inRows, ListColumn, PageTabs, Picture, Press, Screen, ScreenHeader, SearchField, Sheet, T, TileRow, useScreen, useScreenScroll, useTheme, useWide, type IconName, type MenuAction,
} from "@/ui";
import { openBringSheet, openCopySheet, PackShelf } from "@/features/packs";
import { DragArea, Draggable, DropTarget } from "./drag";
import { Crumbs, FolderMark, FolderSheet, MoveSheet, newFolder, type FolderDraft } from "./folder-sheets";
import { useUpload } from "./picker";
import { previewOf, selectItems, useFolders, useLibraryActions, useLibraryItems, useLibraryView, useSpaceUsed, type Filter, type LibraryItem, type Sort } from "./use-library";

const filters: { value: Filter; label: string; icon?: IconName }[] = [
  { value: "all", label: "Todo" }, { value: "draft", label: "Borradores" }, { value: "entry", label: "Entradas" }, { value: "file", label: "Archivos" },
  { value: "reuse", label: "Plantillas y packs" }, { value: "trash", label: "Papelera", icon: "trash" },
];
const initial: Record<string, Filter> = { drafts: "draft", entries: "entry", files: "file", templates: "reuse", packs: "reuse", SmartBlocks: "reuse", blocks: "reuse", archive: "trash", trash: "trash" };
const sorts: { value: Sort; label: string; icon: IconName }[] = [
  { value: "recent", label: "Lo último primero", icon: "clock" }, { value: "name", label: "Por nombre", icon: "type" }, { value: "kind", label: "Por tipo", icon: "layers" }, { value: "size", label: "Por tamaño", icon: "download" },
];
const empty: Record<Filter, { icon: IconName; title: string; body: string }> = {
  all: { icon: "books", title: "Tu biblioteca está por estrenar", body: "Aquí se juntan tus borradores, Entradas, plantillas y archivos." },
  draft: { icon: "edit", title: "No hay borradores", body: "El editor guarda tu trabajo mientras escribes." },
  entry: { icon: "feather", title: "Aún no has publicado", body: "Tus Entradas aparecerán aquí." },
  file: { icon: "folder", title: "No hay archivos", body: "Sube imágenes, audios o documentos y úsalos en cualquier Entrada." },
  reuse: { icon: "template", title: "Aún no has guardado nada", body: "Guarda bloques, Entradas, Canales, roles o aspectos y úsalos donde quieras. Arriba tienes packs listos para empezar." },
  trash: { icon: "trash", title: "La papelera está vacía", body: "Lo que quites se queda aquí hasta que lo borres del todo." },
};

export function CreationLibraryScreen() {
  const params = useLocalSearchParams<{ tab?: string }>();
  const all = useLibraryItems(), folders = useFolders(), actions = useLibraryActions(), router = useRouter(), { upload, busy } = useUpload();
  const { sort } = useLibraryView();
  const [filter, setFilter] = useState<Filter>(initial[params.tab ?? ""] ?? "all"), [query, setQuery] = useState(""), [opened, setOpened] = useState<string | null>(null);
  const [chosen, setChosen] = useState<string[]>([]);
  const [menu, setMenu] = useState<LibraryItem | null>(null), [folderMenu, setFolderMenu] = useState<EntryFolder | null>(null), [creating, setCreating] = useState(false), [sorting, setSorting] = useState(false);
  const [editing, setEditing] = useState<FolderDraft | null>(null), [renaming, setRenaming] = useState<LibraryItem | null>(null);
  /** What is being moved: things, or one folder. `after` keeps them while their new folder is created. */
  const [moving, setMoving] = useState<{ items: LibraryItem[]; folder?: EntryFolder; open: boolean } | null>(null);
  const folder = folders.find((item) => item.id === opened) ?? null;
  const { items, folders: inside } = selectItems(all, folders, { folder: folder?.id ?? null, filter, query, sort });
  const picked = all.filter((item) => chosen.includes(item.key)), trash = filter === "trash";
  const toggle = (key: string) => setChosen(chosen.includes(key) ? chosen.filter((item) => item !== key) : [...chosen, key]);
  const openFolder = (id: string | null) => {
    setOpened(id);
    setFilter("all");
    setQuery("");
    setChosen([]);
  };
  // Back leaves the choice, then the folder, and then the screen.
  const parent = folder?.parentId ?? null, nested = !!folder, choosing = chosen.length > 0;
  useEffect(() => {
    if (!nested && !choosing) return;
    const back = BackHandler.addEventListener("hardwareBackPress", () => {
      if (choosing) setChosen([]);
      else setOpened(parent);
      return true;
    });
    return () => back.remove();
  }, [choosing, nested, parent]);

  const place = async (target: string | null, name: string, what = moving) => {
    if (!what) return;
    if (what.folder) await actions.saveFolder({ ...what.folder, parentId: target });
    else await actions.move(what.items, target, name);
    setChosen([]);
    setMoving(null);
  };
  const drop = (key: string, target: string) => {
    const to = target === "root" ? null : target, name = to ? `«${folders.find((item) => item.id === to)?.name}»` : "la biblioteca";
    const carried = folders.find((item) => `folder:${item.id}` === key);
    if (carried) return carried.id !== to && void place(to, name, { items: [], folder: carried, open: false });
    // Carrying one of the chosen things carries them all.
    void place(to, name, { items: chosen.includes(key) ? picked : all.filter((item) => item.key === key), open: false });
  };
  const add = async () => {
    const files = await upload("file", true);
    if (files.length && folder) await actions.move(files.map((file): LibraryItem => ({ key: file.id, kind: "file", id: file.id, title: file.title, detail: "", icon: "file", updatedAt: file.updatedAt, archived: false, size: 0 })), folder.id, `«${folder.name}»`);
    else if (files.length && filter !== "all") setFilter("file");
  };
  const saveFolder = async (draft: FolderDraft) => {
    const id = await actions.saveFolder(draft);
    if (id && moving && !draft.id) await place(id, `«${draft.name.trim()}»`);
    return id;
  };

  return (
    <Screen
      title="Biblioteca"
      scroll={false}
      header={
        <ScreenHeader
          title="Biblioteca"
          fallback="/profile"
          right={
            <>
              <ViewButton />
              <IconButton icon="sort" label="Ordenar" onPress={() => setSorting(true)} />
              <IconButton icon="plus" label="Añadir a la biblioteca" variant="primary" busy={busy} onPress={() => setCreating(true)} />
            </>
          }
        />
      }
      sticky={<PageTabs label="Qué se ve" options={filters} value={filter} onChange={(next) => { setFilter(next); setChosen([]); if (next !== "all") setOpened(null); }} />}
      footer={choosing ? (
        <PickBar
          count={picked.length}
          trash={trash}
          onClose={() => setChosen([])}
          onAll={() => setChosen(items.map((item) => item.key))}
          onMove={() => setMoving({ items: picked, open: true })}
          onCopy={() => { actions.duplicate(picked); setChosen([]); }}
          onTrash={() => { actions.trash(picked, !trash); setChosen([]); }}
          onErase={() => void actions.erase(picked).then((done) => done && setChosen([]))}
        />
      ) : undefined}
    >
      <DragArea
        label={(key) => (chosen.includes(key) && chosen.length > 1 ? `${chosen.length} elementos` : folders.find((item) => `folder:${item.id}` === key)?.name ?? (all.find((item) => item.key === key)?.title || "Sin título"))}
        onDrop={drop}
        onHold={(key) => (key.startsWith("folder:") ? setFolderMenu(folders.find((item) => `folder:${item.id}` === key) ?? null) : toggle(key))}
      >
        <Shelf
          items={items}
          folders={inside}
          all={all}
          filter={filter}
          query={query}
          onQuery={setQuery}
          path={folder && <Crumbs folders={folders} folderId={folder.id} onOpen={openFolder} wrap={(id, step) => <DropTarget key={id} id={id} radius={8}>{step}</DropTarget>} />}
          chosen={chosen}
          onFolder={(item) => openFolder(item.id)}
          onFolderMenu={setFolderMenu}
          onItem={(item) => (choosing ? toggle(item.key) : trash ? setMenu(item) : actions.open(item))}
          onMenu={setMenu}
          onEmptyTrash={() => void actions.erase(items)}
          onNew={() => setCreating(true)}
        />
      </DragArea>

      <ActionSheet
        open={creating}
        onClose={() => setCreating(false)}
        title="Añadir"
        actions={[
          { label: "Entrada", icon: "feather", onPress: () => router.push("/compose") },
          { label: "Subir archivos", icon: "upload", hint: "Imágenes, audios y documentos de hasta 10 MB", onPress: () => void add() },
          { label: "Carpeta", icon: "folderPlus", onPress: () => { setMoving(null); setEditing(newFolder(folder?.id ?? null)); } },
          { label: "Plantilla", icon: "template", hint: "Una página para empezar otras igual", onPress: () => router.push({ pathname: "/compose", params: { newTemplate: "1" } }) },
          { label: "Traer un pack", icon: "gift", hint: "Con un código o un fichero .nhur", onPress: () => openBringSheet() },
        ]}
      />
      <SortSheet open={sorting} onClose={() => setSorting(false)} />
      <ActionSheet open={!!menu} onClose={() => setMenu(null)} title={menu?.title || "Sin título"} subtitle={menu?.detail} actions={menu ? itemActions(menu, actions, { move: () => setMoving({ items: [menu], open: true }), rename: () => setRenaming(menu), choose: () => toggle(menu.key) }) : []} />
      <ActionSheet
        open={!!folderMenu}
        onClose={() => setFolderMenu(null)}
        title={folderMenu?.name}
        actions={folderMenu ? [
          { label: "Abrir", icon: "folder", onPress: () => openFolder(folderMenu.id) },
          { label: "Nombre, color e icono", icon: "edit", onPress: () => setEditing(folderMenu) },
          { label: "Mover", icon: "move", onPress: () => setMoving({ items: [], folder: folderMenu, open: true }) },
          { label: "Quitar carpeta", icon: "trash", danger: true, hint: "Lo que tiene dentro se queda", onPress: () => void actions.removeFolder(folderMenu) },
        ] : []}
      />
      <FolderSheet draft={editing} onClose={() => { setEditing(null); setMoving(null); }} onSave={saveFolder} />
      <MoveSheet
        open={!!moving?.open}
        folders={folders}
        moving={moving?.folder?.id}
        current={moving?.folder ? moving.folder.parentId : (folder?.id ?? null)}
        onClose={() => setMoving(moving && { ...moving, open: false })}
        onPick={(id, name) => void place(id, name)}
        onNew={() => setEditing(newFolder(null))}
      />
      <Sheet open={!!renaming} onClose={() => setRenaming(null)} title="Cambiar el nombre">
        {renaming && <RenameForm key={renaming.key} title={renaming.title} onSave={(title) => { void actions.rename(renaming, title); setRenaming(null); }} />}
      </Sheet>
    </Screen>
  );
}
/** Saved pieces, blocks and templates as something that can be copied or collected. */
function copySource({ title, piece, block, body, kind }: LibraryItem): PieceSource | null {
  if (piece) return { kind: "piece", piece: { ...piece, name: title || piece.name } };
  if (kind === "template") return { kind: "piece", piece: { kind: "entry", name: title || "Plantilla", content: { title, body: body ?? "" } } };
  return block && kind === "block" && !isPageBlock(block) ? { kind: "blocks", name: title || "Bloque", body: blocksToText([block]) } : null;
}
function itemActions(item: LibraryItem, actions: ReturnType<typeof useLibraryActions>, { move, rename, choose }: { move: () => void; rename: () => void; choose: () => void }): (MenuAction | false)[] {
  const { kind } = item, source = copySource(item);
  if (item.archived)
    return [
      { label: "Recuperar", icon: "restore", onPress: () => actions.trash([item], false) },
      { label: "Borrar para siempre", icon: "trash", danger: true, onPress: () => void actions.erase([item]) },
    ];
  return [
    { label: kind === "draft" ? "Seguir escribiendo" : kind === "entry" ? "Leer" : kind === "template" ? "Empezar una Entrada" : kind === "pack" ? "Abrir" : item.piece && item.piece.kind !== "blocks" ? "Usar en un Entorno" : "Usar en una Entrada nueva", icon: kind === "entry" ? "eye" : kind === "pack" ? "gift" : item.piece && item.piece.kind !== "blocks" ? "spaces" : "feather", onPress: () => actions.open(item) },
    kind === "entry" && { label: "Editar", icon: "edit", onPress: () => actions.editEntry(item) },
    kind === "template" && { label: "Editar plantilla", icon: "edit", onPress: () => actions.editTemplate(item) },
    kind !== "entry" && { label: "Cambiar el nombre", icon: "type", onPress: rename },
    kind === "entry" && { label: "Copiar o añadir a un pack", icon: "gift", onPress: () => openCopySheet({ kind: "entry", entryId: item.id }) },
    source !== null && { label: "Copiar o añadir a un pack", icon: "gift", onPress: () => openCopySheet(source) },
    { label: "Mover", icon: "move", onPress: move },
    { label: "Elegir varios", icon: "listChecks", onPress: choose },
    kind !== "entry" && { label: "Duplicar", icon: "copy", onPress: () => actions.duplicate([item]) },
    (kind === "draft" || kind === "entry") && { label: "Guardar como plantilla", icon: "template", onPress: () => void actions.saveAsTemplate(item) },
    kind !== "entry" && { label: "A la papelera", icon: "trash", danger: true, onPress: () => actions.trash([item], true) },
  ];
}
function ViewButton() {
  const grid = useLibraryView((s) => s.grid);
  return <IconButton icon={grid ? "list" : "grid"} label={grid ? "Ver en lista" : "Ver en cuadrícula"} onPress={() => useLibraryView.setState({ grid: !grid })} />;
}
function SortSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const sort = useLibraryView((s) => s.sort);
  return <ActionSheet open={open} onClose={onClose} title="Ordenar" actions={sorts.map((item) => ({ label: item.label, icon: item.icon, hint: item.value === sort ? "Así está ahora" : undefined, onPress: () => useLibraryView.setState({ sort: item.value }) }))} />;
}
function RenameForm({ title, onSave }: { title: string; onSave: (title: string) => void }) {
  const [text, setText] = useState(title), ready = !!text.trim();
  return (
    <>
      <Field autoFocus accessibilityLabel="Nombre" value={text} maxLength={120} onChangeText={setText} onSubmitEditing={() => ready && onSave(text.trim())} />
      <Button full disabled={!ready} onPress={() => onSave(text.trim())}>Guardar</Button>
    </>
  );
}
function PickBar({ count, trash, onClose, onAll, onMove, onCopy, onTrash, onErase }: { count: number; trash: boolean; onClose: () => void; onAll: () => void; onMove: () => void; onCopy: () => void; onTrash: () => void; onErase: () => void }) {
  const theme = useTheme(), insets = useSafeAreaInsets();
  return (
    <View pointerEvents="box-none" style={{ alignItems: "center", paddingHorizontal: 10, paddingBottom: insets.bottom + 8 }}>
      <Glass overlay radius={theme.radius.xl} style={{ width: "100%", maxWidth: 560, flexDirection: "row", alignItems: "center", minHeight: 54, padding: 5 }}>
        <IconButton icon="close" label="Dejar de elegir" onPress={onClose} />
        <T variant="label" weight="semibold" accessibilityLiveRegion="polite" numberOfLines={1} style={{ flex: 1 }}>{count === 1 ? "1 elegido" : `${count} elegidos`}</T>
        <IconButton icon="checkAll" label="Elegir todo" onPress={onAll} />
        {!trash && <IconButton icon="move" label="Mover" onPress={onMove} />}
        {!trash && <IconButton icon="copy" label="Duplicar" onPress={onCopy} />}
        <IconButton icon={trash ? "restore" : "trash"} label={trash ? "Recuperar" : "A la papelera"} onPress={onTrash} />
        {trash && <IconButton icon="trash" label="Borrar para siempre" color={theme.danger} onPress={onErase} />}
      </Glass>
    </View>
  );
}

const inFolder = ({ items }: EntryFolder) => (items.length === 1 ? "1 elemento" : `${items.length} elementos`);
interface ShelfProps {
  items: LibraryItem[];
  folders: EntryFolder[];
  all: LibraryItem[];
  filter: Filter;
  query: string;
  onQuery: (query: string) => void;
  path: ReactNode;
  chosen: string[];
  onFolder: (folder: EntryFolder) => void;
  onFolderMenu: (folder: EntryFolder) => void;
  onItem: (item: LibraryItem) => void;
  onMenu: (item: LibraryItem) => void;
  onEmptyTrash: () => void;
  onNew: () => void;
}
function Shelf({ items, folders, all, filter, query, onQuery, path, chosen, onFolder, onFolderMenu, onItem, onMenu, onEmptyTrash, onNew }: ShelfProps) {
  const { top, bottom } = useScreen(), onScroll = useScreenScroll(), wide = useWide(), theme = useTheme();
  const grid = useLibraryView((s) => s.grid), used = useSpaceUsed(all);
  const columns = grid ? (wide ? 4 : 2) : 1, across = wide ? 3 : 2, width = 1000, term = query.trim();
  const choosing = chosen.length > 0, blank = empty[filter];
  return (
    <LegendList
      key={`${columns}`}
      data={inRows(items, columns)}
      extraData={chosen}
      keyExtractor={([first]) => first.key}
      estimatedItemSize={grid ? 200 : 68}
      onScroll={onScroll}
      scrollEventThrottle={16}
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}
      contentContainerStyle={{ paddingTop: top + 10, paddingBottom: bottom + 24 }}
      ListHeaderComponent={
        <ListColumn width={width}>
          <View style={{ gap: 12, paddingHorizontal: 16, paddingBottom: 12 }}>
            <SearchField value={query} onChangeText={onQuery} placeholder="Buscar en la biblioteca" />
            {!term && path}
            {folders.length > 0 && (
              <View style={{ flexDirection: "row", flexWrap: "wrap", margin: -4 }}>
                {folders.map((folder) => (
                  <View key={folder.id} style={{ width: `${100 / across}%`, padding: 4 }}>
                    <DropTarget id={folder.id} radius={theme.radius.md}>
                      <Draggable id={`folder:${folder.id}`}>
                        <Press label={`Carpeta ${folder.name}, ${inFolder(folder)}`} pressScale={0.98} onPress={() => onFolder(folder)} style={{ minHeight: 60, flexDirection: "row", alignItems: "center", gap: 10, paddingLeft: 10, borderRadius: theme.radius.md, borderCurve: "continuous", borderWidth: 1, borderColor: theme.line, backgroundColor: theme.glassFill }}>
                          <FolderMark folder={folder} size={38} />
                          <View style={{ flex: 1, minWidth: 0 }}>
                            <T variant="label" weight="semibold" numberOfLines={1}>{folder.name}</T>
                            <T variant="caption" tone="faint">{inFolder(folder)}</T>
                          </View>
                          <IconButton icon="moreVertical" size="sm" label={`Opciones de ${folder.name}`} color={theme.inkFaint} onPress={() => onFolderMenu(folder)} />
                        </Press>
                      </Draggable>
                    </DropTarget>
                  </View>
                ))}
              </View>
            )}
            {filter === "reuse" && !term && !choosing && <PackShelf />}
            {filter === "trash" && items.length > 0 && <Button size="sm" variant="ghost" icon="trash" onPress={onEmptyTrash}>Vaciar la papelera</Button>}
          </View>
        </ListColumn>
      }
      ListEmptyComponent={
        folders.length ? null : (
          <Empty
            icon={term ? "search" : path ? "folder" : blank.icon}
            title={term ? "Sin resultados" : path ? "Esta carpeta está vacía" : blank.title}
            body={term ? "Prueba con otra palabra." : path ? "Arrastra algo hasta ella o usa Mover en su menú." : blank.body}
            action={term ? { children: "Borrar búsqueda", onPress: () => onQuery("") } : filter === "trash" ? undefined : { children: "Añadir", icon: "plus", onPress: onNew }}
          />
        )
      }
      ListFooterComponent={
        used && used.count > 0 && !term && (filter === "all" || filter === "file") ? (
          <T variant="caption" tone="faint" align="center" style={{ width: "100%", paddingTop: 18 }}>{used.count === 1 ? "1 archivo" : `${used.count} archivos`} · {used.bytes ? fileSize(used.bytes) : "0 KB"} en este dispositivo</T>
        ) : null
      }
      renderItem={({ item: row }) =>
        grid ? (
          <TileRow row={row} columns={columns} width={width} render={(item) => <Draggable id={item.key}><Tile item={item} chosen={chosen.includes(item.key)} choosing={choosing} onPress={() => onItem(item)} onMenu={() => onMenu(item)} /></Draggable>} />
        ) : (
          <ListColumn width={width}><View style={{ paddingHorizontal: 8 }}><Draggable id={row[0].key}><Line item={row[0]} chosen={chosen.includes(row[0].key)} choosing={choosing} onPress={() => onItem(row[0])} onMenu={() => onMenu(row[0])} /></Draggable></View></ListColumn>
        )
      }
    />
  );
}
interface ItemProps { item: LibraryItem; chosen: boolean; choosing: boolean; onPress: () => void; onMenu: () => void }
const named = (item: LibraryItem) => item.title || "Sin título";
function Line({ item, chosen, choosing, onPress, onMenu }: ItemProps) {
  const theme = useTheme(), { picture } = previewOf(item);
  return (
    <Press label={`${named(item)}. ${item.detail}`} role={choosing ? "checkbox" : undefined} selected={choosing ? chosen : undefined} pressScale={0.99} hoverStyle={{ backgroundColor: theme.fill }} onPress={onPress} style={{ minHeight: 64, flexDirection: "row", alignItems: "center", gap: 13, paddingLeft: 8, borderRadius: theme.radius.md, backgroundColor: chosen ? theme.wash : "transparent" }}>
      {choosing && <Tick on={chosen} />}
      {picture ? <Picture source={picture} style={{ width: 46, height: 46, borderRadius: theme.radius.sm, borderCurve: "continuous" }} /> : <ItemMark item={item} />}
      <View style={{ flex: 1, minWidth: 0, gap: 1 }}>
        <T variant="label" weight="medium" numberOfLines={1}>{named(item)}</T>
        <T variant="caption" tone="muted" numberOfLines={1}>{item.detail} · {relativeTime(item.updatedAt)}</T>
      </View>
      {!choosing && <IconButton icon="moreVertical" size="sm" label={`Opciones de ${named(item)}`} color={theme.inkFaint} onPress={onMenu} />}
    </Press>
  );
}
function ItemMark({ item }: { item: LibraryItem }) {
  const theme = useTheme();
  return <View style={{ width: 46, height: 46, borderRadius: theme.radius.sm, borderCurve: "continuous", alignItems: "center", justifyContent: "center", backgroundColor: theme.fill }}><Icon name={item.icon} size={20} color={theme.accentInk} /></View>;
}
function Tile({ item, chosen, choosing, onPress, onMenu }: ItemProps) {
  const theme = useTheme(), { text, picture } = previewOf(item);
  return (
    <Press label={`${named(item)}. ${item.detail}`} role={choosing ? "checkbox" : undefined} selected={choosing ? chosen : undefined} pressScale={0.98} onPress={onPress} style={{ borderRadius: theme.radius.md, borderCurve: "continuous", overflow: "hidden", borderWidth: 1, borderColor: chosen ? theme.accent : theme.line, backgroundColor: chosen ? theme.wash : theme.glassFill }}>
      {picture ? <Picture source={picture} style={{ height: 112 }} /> : (
        <View style={{ height: 112, padding: 12, backgroundColor: theme.fill, justifyContent: text ? "flex-start" : "center", alignItems: text ? "stretch" : "center" }}>
          {text ? <T variant="caption" tone="muted" numberOfLines={5}>{text}</T> : <Icon name={item.icon} size={30} color={theme.accentInk} />}
        </View>
      )}
      {choosing && <View style={{ position: "absolute", left: 8, top: 8, borderRadius: theme.radius.xs, backgroundColor: theme.canvas }}><Tick on={chosen} /></View>}
      <View style={{ flexDirection: "row", alignItems: "center", paddingLeft: 11, paddingVertical: 7, paddingRight: 3 }}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <T variant="label" weight="medium" numberOfLines={1}>{named(item)}</T>
          <T variant="caption" tone="muted" numberOfLines={1}>{item.detail}</T>
        </View>
        {!choosing && <IconButton icon="moreVertical" size="sm" label={`Opciones de ${named(item)}`} color={theme.inkFaint} onPress={onMenu} />}
      </View>
    </Press>
  );
}
