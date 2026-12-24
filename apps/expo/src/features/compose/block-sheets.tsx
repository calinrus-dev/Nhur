import { useState } from "react";
import { View } from "react-native";
import { randomUUID } from "expo-crypto";
import { validateBlocks } from "@nhur/blocks";
import { fileKind } from "@/blocks/renderer/file-card";
import { fileOf } from "@/features/library/files";
import { FilePicker } from "@/features/library/picker";
import { openCopySheet } from "@/features/packs";
import { blocksSource, pasteHere, useOwnBlocks } from "@/features/packs/own-blocks";
import { useSocialActions } from "@/features/social/social-context";
import { ActionSheet, Button, Chip, Field, Icon, Press, Row, ScrollRow, SearchField, Sheet, T, toast, useTheme } from "@/ui";
import { useKindsHere } from "./block-body";
import { convertible, kindGroups, kindInfo, plain, searchKinds } from "./block-kinds";
import { blockAt, useCompose, useComposer } from "./composer";
import { finishDocument, freshCopy, fullAddress, isAddress, kindOf, textOf, type BlockKind } from "./document";
import { EditorSheet } from "./editor-sheet";
import { linkRange, setLink } from "./format";
import { copyPicked } from "./keys";
import { Swatches } from "./toolbar";

/** Every block, by what it is for, the files of the library and the blocks this person has kept. */
export function AddSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const composer = useComposer(), allowed = useKindsHere();
  const [query, setQuery] = useState(""), [browsing, setBrowsing] = useState(false);
  const kept = useOwnBlocks();
  const close = () => {
    setQuery("");
    onClose();
  };
  const add = (kind: BlockKind) => {
    close();
    composer.addKind(kind);
  };
  const words = plain(query.trim()), found = words ? searchKinds(query, allowed) : null;
  const own = words ? kept.filter((item) => plain(item.title).includes(words)) : kept;
  return (
    <>
      <Sheet open={open} onClose={close} title="Añadir" size="tall">
        <SearchField value={query} onChangeText={setQuery} placeholder="Buscar un bloque" onSubmitEditing={() => found?.[0] && add(found[0])} />
        {found ? (
          !found.length && own.length ? null : found.length ? (
            <View style={{ marginHorizontal: -8 }}>
              {found.map((kind) => <Row key={kind} icon={kindInfo[kind].icon} title={kindInfo[kind].label} subtitle={kindInfo[kind].hint} right={null} onPress={() => add(kind)} />)}
            </View>
          ) : <T variant="callout" tone="muted">No hay ningún bloque con ese nombre.</T>
        ) : (
          <>
            <View style={{ marginHorizontal: -8 }}><Row icon="books" title="De tu biblioteca" subtitle="Imágenes, audios y archivos que ya tienes" onPress={() => { close(); setBrowsing(true); }} /><Row icon="copy" title="Lo que has copiado" subtitle="Bloques y páginas de cualquier parte de Nhur" onPress={() => { close(); pasteHere(composer); }} /></View>
            {kindGroups.map((group) => {
              const kinds = group.kinds.filter((kind) => allowed(kind));
              return kinds.length > 0 && (
                <View key={group.label} style={{ gap: 6 }}>
                  <T variant="label" tone="muted">{group.label}</T>
                  <View style={{ flexDirection: "row", flexWrap: "wrap", marginHorizontal: -8 }}>
                    {kinds.map((kind) => <KindTile key={kind} kind={kind} onPress={() => add(kind)} />)}
                  </View>
                </View>
              );
            })}
          </>
        )}
        {own.length > 0 && (
          <View style={{ gap: 4 }}>
            <T variant="label" tone="muted">Guardados por ti</T>
            <View style={{ marginHorizontal: -8 }}>
              {own.map((item) => (
                <Row key={item.id} icon={item.icon} title={item.title} subtitle={item.detail} right={null} onPress={() => {
                  close();
                  composer.addBlocks(item.blocks());
                }} />
              ))}
            </View>
          </View>
        )}
      </Sheet>
      <FilePicker open={browsing} onClose={() => setBrowsing(false)} onPick={(blocks) => composer.addBlocks(blocks.map(freshCopy))} />
    </>
  );
}
function KindTile({ kind, onPress }: { kind: BlockKind; onPress: () => void }) {
  const theme = useTheme(), info = kindInfo[kind];
  return (
    <Press label={`${info.label}. ${info.hint}`} onPress={onPress} hoverStyle={{ backgroundColor: theme.fill }} style={{ width: "50%", minHeight: 48, flexDirection: "row", alignItems: "center", gap: 11, paddingHorizontal: 8, borderRadius: theme.radius.sm }}>
      <View style={{ width: 34, height: 34, borderRadius: theme.radius.xs, alignItems: "center", justifyContent: "center", backgroundColor: theme.fill }}><Icon name={info.icon} size={18} color={theme.accentInk} /></View>
      <T variant="label" numberOfLines={2} style={{ flex: 1 }}>{info.label}</T>
    </Press>
  );
}

const papers = ["#7F1D1D", "#7C2D12", "#713F12", "#14532D", "#134E4A", "#1E3A8A", "#4C1D95", "#831843", "#F5EBD8", "#F3F4F6"];
function Convert({ kind, onPick }: { kind: BlockKind | null; onPick: (kind: BlockKind) => void }) {
  return (
    <View style={{ gap: 8 }}>
      <T variant="label" tone="muted">Convertir en</T>
      <ScrollRow label="Convertir en" bleed={20}>
        {convertible.map((item) => <Chip key={item} icon={kindInfo[item].icon} selected={item === kind} onPress={() => onPick(item)}>{kindInfo[item].label}</Chip>)}
      </ScrollRow>
    </View>
  );
}
function Paint({ values, text, onPaint }: { values: Record<string, unknown>; text: boolean; onPaint: (props: Record<string, unknown>) => void }) {
  return (
    <>
      {text && <View style={{ gap: 8 }}><T variant="label" tone="muted">Color</T><Swatches label="Color del texto" value={textOf(values.color)} onChange={(color) => onPaint({ color })} /></View>}
      <View style={{ gap: 8 }}><T variant="label" tone="muted">Fondo</T><Swatches label="Color del fondo" colors={papers} value={textOf(values.backgroundColor)} onChange={(backgroundColor) => onPaint({ backgroundColor })} /></View>
      <View style={{ gap: 8 }}><T variant="label" tone="muted">Borde</T><Swatches label="Color del borde" value={textOf(values.borderColor)} onChange={(borderColor) => onPaint({ borderColor })} /></View>
    </>
  );
}
const colored: BlockKind[] = ["text", "section", "subsection", "callout", "list", "ordered", "checklist"];

/** Everything that can be done with one block. */
export function BlockMenu({ onLink }: { onLink: () => void }) {
  const composer = useComposer(), { update } = useSocialActions();
  const id = useCompose((s) => (s.panel?.kind === "menu" ? s.panel.id : null));
  const block = useCompose((s) => blockAt(s, id));
  const onClose = () => composer.setState({ panel: null });
  const keep = async () => {
    if (!block) return;
    const { blocks, problems } = finishDocument([block], "blog");
    if (!blocks.length || !validateBlocks(blocks)) return void toast.error(problems[block.id] ?? "Completa el bloque antes de guardarlo.");
    const { props } = blocks[0];
    const title = (textOf(props.title) || textOf(props.label) || textOf(props.question) || textOf(props.content) || textOf(props.text) || textOf(props.caption) || kindInfo[kindOf(block)].label).slice(0, 80);
    const result = await update((s) => ({ ...s, blockTemplates: [...(s.blockTemplates ?? []), { id: randomUUID(), title, block: freshCopy(blocks[0]), updatedAt: new Date().toISOString() }] }));
    if (result.ok) toast.success("Guardado en tu biblioteca.");
    else toast.error(result.error.message);
  };
  const kind = block ? kindOf(block) : null, spot = composer.locate(id), file = block && fileOf(block);
  const inner = !!spot?.parent, first = !inner && spot?.index === 0, last = !inner && !!spot && spot.index === spot.list.length - 1;
  return (
    <ActionSheet
      open={!!block}
      onClose={onClose}
      title={kind ? kindInfo[kind].label : undefined}
      subtitle={file ? fileKind(textOf(block?.props.label), file.mime).label : undefined}
      actions={id && block ? [
        { label: "Duplicar", icon: "copy", onPress: () => composer.duplicate(id) },
        kind !== null && colored.includes(kind) && kind !== "list" && kind !== "ordered" && kind !== "checklist" && {
          label: "Enlazar el texto", icon: "link", onPress: () => {
            composer.setState({ active: id, target: { node: id }, selection: { start: 0, end: textOf(block.props.content).length } });
            onLink();
          },
        },
        !first && { label: "Subir", icon: "up", onPress: () => composer.nudge(id, -1) },
        !last && { label: "Bajar", icon: "down", onPress: () => composer.nudge(id, 1) },
        inner && { label: "Sacar a la página", icon: "external", onPress: () => composer.takeOut(id) },
        !inner && { label: "Copiar", icon: "copy", onPress: () => { composer.pick([id]); void copyPicked(composer).then(() => composer.pick([])); } },
        !inner && { label: "Elegir varios", icon: "listChecks", onPress: () => composer.pick([id]) },
        { label: "Guardar en la biblioteca", icon: "bookmark", hint: "Para usarlo en otras Entradas", onPress: () => void keep() },
        { label: "Añadir a un pack", icon: "gift", hint: "Con otras cosas, para ti o para compartir", onPress: () => openCopySheet(blocksSource([block], composer.getState().draft.spaceId)) },
        { label: "Eliminar", icon: "trash", danger: true, onPress: () => composer.remove(id) },
      ] : []}
    >
      {id && kind && convertible.includes(kind) && <Convert kind={kind} onPick={(next) => { onClose(); composer.convert(id, next); }} />}
      {id && block && kind && kind !== "separator" && <Paint values={block.props} text={colored.includes(kind)} onPaint={(props) => composer.patch(id, props, `paint:${id}`)} />}
    </ActionSheet>
  );
}
/** Kind and colour of several blocks at once. */
export function PickedSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const composer = useComposer(), count = useCompose((s) => s.picked.length);
  const words = useCompose((s) => s.picked.every((id) => s.blocks[id] && convertible.includes(kindOf(s.blocks[id]))));
  return (
    <Sheet open={open && count > 0} onClose={onClose} title={count === 1 ? "1 bloque" : `${count} bloques`}>
      {words && <Convert kind={null} onPick={(kind) => composer.convertPicked(kind)} />}
      <Paint values={{}} text onPaint={(props) => composer.paintPicked(props)} />
    </Sheet>
  );
}

/** Address of the selected words, or of the word with the cursor. */
export function LinkSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  return <EditorSheet open={open} onClose={onClose} title="Enlace">{open && <LinkForm onClose={onClose} />}</EditorSheet>;
}
function LinkForm({ onClose }: { onClose: () => void }) {
  const composer = useComposer(), [range] = useState(() => linkRange(composer.getState()));
  const [address, setAddress] = useState(range?.link ?? ""), url = fullAddress(address), ready = isAddress(url);
  const use = (link: string | undefined) => {
    onClose();
    if (range) setLink(composer, range, link);
  };
  return (
    <>
      {!!range?.text && <T variant="callout" tone="muted" numberOfLines={2}>«{range.text}»</T>}
      <Field autoFocus icon="link" accessibilityLabel="Dirección" placeholder="https://…" autoCapitalize="none" autoCorrect={false} inputMode="url" maxLength={2048} value={address} onChangeText={setAddress} onSubmitEditing={() => ready && use(url)} error={address && !ready ? "Escribe una dirección completa." : undefined} />
      <Button full disabled={!ready} onPress={() => use(url)}>Enlazar</Button>
      {!!range?.link && <Button full variant="ghost" onPress={() => use(undefined)}>Quitar el enlace</Button>}
    </>
  );
}
