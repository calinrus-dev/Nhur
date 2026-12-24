import { useEffect, useRef, useState } from "react";
import { Platform, ScrollView, Text, TextInput, View, type StyleProp, type TextStyle } from "react-native";
import Animated, { FadeIn, LinearTransition } from "react-native-reanimated";
import { randomUUID } from "expo-crypto";
import { isPictureRef, type Block } from "@nhur/domain";
import { isSelectionMarked, markSelection, rebaseMarks, textSegments, videoEmbed, type TextMark } from "@nhur/blocks";
import { BlockRenderer } from "@/blocks/renderer/block-renderer";
import { galleryPictures, GALLERY_LAYOUT } from "@/blocks/renderer/pictures";
import { RichText, richStyle } from "@/blocks/renderer/rich-text";
import { pickPicture } from "@/data/media/pick-picture";
import { useOwnerId } from "@/data/social/selectors";
import { ActionSheet, Button, Chip, Field, Icon, IconButton, Picture, Press, ScrollRow, Sheet, T, toast, useFonts, useTheme, type IconName } from "@/ui";
import type { NewBlock } from "./wiki-templates";

const inserts: { label: string; icon: IconName; block: NewBlock }[] = [
  { label: "Texto", icon: "type", block: { type: "text", props: { content: "" } } },
  { label: "Título", icon: "heading", block: { type: "text", props: { content: "", textStyle: "section" } } },
  { label: "Subtítulo", icon: "bold", block: { type: "text", props: { content: "", textStyle: "subsection" } } },
  { label: "Imágenes", icon: "images", block: { type: "container", props: { layout: GALLERY_LAYOUT, images: [] } } },
  { label: "Lista", icon: "list", block: { type: "list", props: { items: [""] } } },
  { label: "Pasos", icon: "listOrdered", block: { type: "list", props: { items: [""], ordered: true } } },
  { label: "Tareas", icon: "listChecks", block: { type: "checklist", props: { items: [{ text: "", done: false }] } } },
  { label: "Cita", icon: "quote", block: { type: "quote", props: { text: "" } } },
  { label: "Aviso", icon: "sparkles", block: { type: "callout", props: { content: "" } } },
  { label: "Tabla", icon: "table", block: { type: "table", props: { header: true, rows: [["", ""], ["", ""]] } } },
  { label: "Vídeo", icon: "video", block: { type: "video", props: { url: "" } } },
  { label: "Enlace", icon: "link", block: { type: "link", props: { url: "", label: "" } } },
  { label: "Separador", icon: "separator", block: { type: "separator", props: {} } },
];
export const createBlock = ({ type, props }: NewBlock): Block => ({ id: randomUUID(), type, props: { ...props }, children: [] });

const text = (value: unknown) => (typeof value === "string" ? value : "");
const safeUrl = (value: unknown) => /^https:\/\/[^\s@]+\.[^\s@]+$/i.test(text(value));
/** Drops what was left empty and explains the first block that cannot be saved. */
export function finishBlocks(blocks: Block[]): { blocks: Block[]; error: string | null } {
  let error: string | null = null;
  const finished = blocks.flatMap((block): Block[] => {
    const { props } = block;
    const keep = (change: Record<string, unknown> = {}) => [{ ...block, props: { ...props, ...change } }];
    switch (block.type) {
      case "text":
      case "callout":
      case "code":
        return text(props.content).trim() ? keep() : [];
      case "quote":
        return text(props.text).trim() ? keep() : [];
      case "list": {
        const items = (props.items as string[]).filter((item) => item.trim());
        return items.length ? keep({ items }) : [];
      }
      case "checklist": {
        const items = (props.items as { text: string }[]).filter((item) => item.text.trim());
        return items.length ? keep({ items }) : [];
      }
      case "table":
        return (props.rows as string[][]).some((row) => row.some((cell) => cell.trim())) ? keep() : [];
      case "video":
        if (!text(props.url).trim()) return [];
        if (!videoEmbed(text(props.url).trim())) error ??= "Revisa el vídeo: usa una dirección de YouTube o Vimeo.";
        return keep({ url: text(props.url).trim() });
      case "link":
        if (!text(props.url).trim()) return [];
        if (!safeUrl(text(props.url).trim())) error ??= "Revisa el enlace: tiene que empezar por https://";
        return keep({ url: text(props.url).trim() });
      case "container":
        return props.layout === GALLERY_LAYOUT && !galleryPictures(block).length ? [] : [block];
      default:
        return [block];
    }
  });
  return { blocks: finished, error };
}

interface Selection { start: number; end: number }
export interface BlockEditorState {
  blocks: Block[];
  activeId: string | null;
  selection: Selection;
  change: (blocks: Block[]) => void;
  activate: (id: string | null) => void;
  select: (selection: Selection) => void;
}
export function useBlockEditor(blocks: Block[], change: (blocks: Block[]) => void): BlockEditorState {
  const [activeId, setActiveId] = useState<string | null>(null), [selection, setSelection] = useState<Selection>({ start: 0, end: 0 });
  return { blocks, activeId, selection, change, activate: setActiveId, select: setSelection };
}
const marksOf = (block: Block) => (Array.isArray(block.props.marks) ? (block.props.marks as TextMark[]) : []);
const patchBlock = (editor: BlockEditorState, id: string, props: Record<string, unknown>) =>
  editor.change(editor.blocks.map((block) => (block.id === id ? { ...block, props: { ...block.props, ...props } } : block)));

/** Writing area: a list of blocks that are edited in place. */
export function BlockEditor({ editor }: { editor: BlockEditorState }) {
  const theme = useTheme();
  const [adding, setAdding] = useState(false), [options, setOptions] = useState<{ id: string; open: boolean }>({ id: "", open: false });
  const { blocks } = editor;
  const position = blocks.findIndex((block) => block.id === options.id);
  const move = (step: 1 | -1) => {
    const next = [...blocks], [block] = next.splice(position, 1);
    next.splice(position + step, 0, block);
    editor.change(next);
  };
  return (
    <View style={{ gap: 12 }}>
      {blocks.map((block, index) => (
        <Animated.View key={block.id} entering={theme.motion ? FadeIn.duration(180) : undefined} layout={theme.motion ? LinearTransition.duration(180) : undefined} style={{ flexDirection: "row", alignItems: "flex-start", gap: 4 }}>
          <View style={{ flex: 1, minWidth: 0 }}><BlockFields block={block} first={index === 0} editor={editor} /></View>
          <IconButton icon="moreVertical" label={`Opciones del bloque ${index + 1}`} size="sm" color={theme.inkFaint} onPress={() => setOptions({ id: block.id, open: true })} style={{ marginRight: -8 }} />
        </Animated.View>
      ))}
      <Button variant="glass" size="sm" icon="plus" onPress={() => setAdding(true)}>Añadir bloque</Button>
      <InsertSheet open={adding} onClose={() => setAdding(false)} editor={editor} afterId={blocks.at(-1)?.id ?? null} />
      <ActionSheet
        open={options.open}
        onClose={() => setOptions({ ...options, open: false })}
        title="Bloque"
        actions={[
          position > 0 && { label: "Subir", icon: "up", onPress: () => move(-1) },
          position < blocks.length - 1 && { label: "Bajar", icon: "down", onPress: () => move(1) },
          { label: "Duplicar", icon: "copy", onPress: () => editor.change(blocks.flatMap((block) => (block.id === options.id ? [block, { ...block, id: randomUUID() }] : [block]))) },
          { label: "Eliminar", icon: "trash", danger: true, onPress: () => editor.change(blocks.filter((block) => block.id !== options.id)) },
        ]}
      />
    </View>
  );
}
function InsertSheet({ open, onClose, editor, afterId }: { open: boolean; onClose: () => void; editor: BlockEditorState; afterId: string | null }) {
  const theme = useTheme();
  return (
    <Sheet open={open} onClose={onClose} title="Añadir bloque">
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
        {inserts.map(({ label, icon, block }) => (
          <Press
            key={label}
            label={label}
            haptic="select"
            onPress={() => {
              const created = createBlock(block), at = editor.blocks.findIndex((item) => item.id === afterId) + 1;
              editor.change([...editor.blocks.slice(0, at), created, ...editor.blocks.slice(at)]);
              if (created.type === "text") editor.activate(created.id);
              onClose();
            }}
            style={{ flexBasis: "30%", flexGrow: 1, height: 82, alignItems: "center", justifyContent: "center", gap: 8, borderRadius: theme.radius.md, borderCurve: "continuous", borderWidth: 1, borderColor: theme.line, backgroundColor: theme.wash }}
          >
            <Icon name={icon} size={22} color={theme.accentInk} />
            <T variant="caption" weight="medium">{label}</T>
          </Press>
        ))}
      </View>
    </Sheet>
  );
}

/** Format of the text being written. Goes over the keyboard. */
export function FormatBar({ editor }: { editor: BlockEditorState }) {
  const theme = useTheme();
  const [adding, setAdding] = useState(false);
  const block = editor.blocks.find((item) => item.id === editor.activeId);
  if (block?.type !== "text") return null;
  const marks = marksOf(block), { start, end } = editor.selection, content = text(block.props.content);
  const styles = ["paragraph", "section", "subsection", "lead"] as const;
  const style = styles.find((item) => item === block.props.textStyle) ?? "paragraph";
  const names = { paragraph: "Texto", section: "Título", subsection: "Subtítulo", lead: "Entrada" };
  const mark = (key: "bold" | "italic" | "underline" | "strike") => {
    // Without a selection the whole block changes.
    const range = end > start ? { start, end } : { start: 0, end: content.length };
    patchBlock(editor, block.id, { marks: markSelection(marks, range.start, range.end, key) });
  };
  const range = end > start ? { start, end } : { start: 0, end: content.length };
  return (
    <View style={{ flexDirection: "row", alignItems: "center" }}>
      <View style={{ flex: 1, minWidth: 0 }}><ScrollRow label="Formato del texto" gap={2} bleed={0}>
        <IconButton icon="plus" label="Añadir bloque debajo" color={theme.accentInk} onPress={() => setAdding(true)} />
        <Chip onPress={() => patchBlock(editor, block.id, { textStyle: styles[(styles.indexOf(style) + 1) % styles.length] })} selected={style !== "paragraph"}>{names[style]}</Chip>
        {(["bold", "italic", "underline", "strike"] as const).map((key) => (
          <IconButton key={key} icon={key} label={{ bold: "Negrita", italic: "Cursiva", underline: "Subrayado", strike: "Tachado" }[key]} haptic="select" disabled={!content} selected={isSelectionMarked(marks, range.start, range.end, key)} onPress={() => mark(key)} />
        ))}
      </ScrollRow></View>
      <IconButton icon="check" label="Terminar de escribir" color={theme.accentInk} onPress={() => editor.activate(null)} />
      <InsertSheet open={adding} onClose={() => setAdding(false)} editor={editor} afterId={block.id} />
    </View>
  );
}

function BlockFields({ block, first, editor }: { block: Block; first: boolean; editor: BlockEditorState }) {
  const theme = useTheme();
  const { props } = block, patch = (change: Record<string, unknown>) => patchBlock(editor, block.id, change);
  const lines = (value: string) => value.split("\n").slice(0, 50);
  switch (block.type) {
    case "text":
      return <TextBlock key={block.id} block={block} first={first} editor={editor} />;
    case "list":
      return <Field label={props.ordered ? "Pasos" : "Lista"} hint="Un elemento por línea" multiline value={(props.items as string[]).join("\n")} onChangeText={(value) => patch({ items: lines(value).map((line) => line.slice(0, 500)) })} placeholder="Escribe el primero" />;
    case "checklist":
      return (
        <Field
          label="Tareas"
          hint="Una por línea"
          multiline
          value={(props.items as { text: string }[]).map((item) => item.text).join("\n")}
          onChangeText={(value) => patch({ items: lines(value).map((line, index) => ({ text: line.slice(0, 240), done: !!(props.items as { done?: boolean }[])[index]?.done })) })}
          placeholder="Escribe la primera"
        />
      );
    case "quote":
      return (
        <View style={{ gap: 8, paddingLeft: 14, borderLeftWidth: 3, borderLeftColor: theme.accent }}>
          <Field accessibilityLabel="Cita" multiline maxLength={2000} value={text(props.text)} onChangeText={(value) => patch({ text: value })} placeholder="Lo que dijo…" />
          <Field accessibilityLabel="Quién lo dijo" maxLength={80} value={text(props.author)} onChangeText={(author) => patch({ author })} placeholder="Quién lo dijo" />
        </View>
      );
    case "callout":
      return (
        <View style={{ gap: 9 }}>
          <Field label="Aviso" multiline maxLength={12000} value={text(props.content)} onChangeText={(content) => patch({ content })} placeholder="Algo que no debería pasarse por alto" />
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 7 }}>
            {([[undefined, "Destacado"], ["success", "Consejo"], ["warning", "Atención"], ["danger", "Peligro"]] as const).map(([tone, name]) => (
              <Chip key={name} selected={(props.tone ?? undefined) === tone} color={tone && theme[tone]} onPress={() => patch({ tone })}>{name}</Chip>
            ))}
          </View>
        </View>
      );
    case "table":
      return <TableFields rows={props.rows as string[][]} onChange={(rows) => patch({ rows })} />;
    case "video":
      return <Field label="Vídeo" icon="video" value={text(props.url)} onChangeText={(url) => patch({ url })} autoCapitalize="none" keyboardType="url" maxLength={2048} placeholder="Dirección de YouTube o Vimeo" error={text(props.url) && !videoEmbed(text(props.url).trim()) ? "No reconocemos esta dirección." : undefined} />;
    case "link":
      return (
        <View style={{ gap: 8 }}>
          <Field label="Enlace" icon="link" value={text(props.url)} onChangeText={(url) => patch({ url })} autoCapitalize="none" keyboardType="url" maxLength={2048} placeholder="https://" error={text(props.url) && !safeUrl(text(props.url).trim()) ? "Tiene que empezar por https://" : undefined} />
          <Field accessibilityLabel="Texto del enlace" value={text(props.label)} onChangeText={(label) => patch({ label })} maxLength={240} placeholder="Texto que se verá" />
        </View>
      );
    case "container":
      if (props.layout === GALLERY_LAYOUT) return <GalleryFields block={block} onChange={(images) => patch({ images })} />;
      break;
  }
  return <View pointerEvents="none"><BlockRenderer blocks={[block]} /></View>;
}

/** Shows its format while it rests and turns into a field when it is touched. */
function TextBlock({ block, first, editor }: { block: Block; first: boolean; editor: BlockEditorState }) {
  const theme = useTheme(), fonts = useFonts(), input = useRef<TextInput>(null);
  const active = editor.activeId === block.id, content = text(block.props.content), marks = marksOf(block);
  useEffect(() => {
    if (active) input.current?.focus();
  }, [active]);
  const style = richStyle(block.props, { theme, ink: theme.ink, fonts });
  const placeholder = block.props.textStyle === "section" ? "Título del apartado" : block.props.textStyle === "subsection" ? "Subtítulo" : block.props.textStyle === "lead" ? "Una frase que lo presente" : first ? "Empieza a escribir…" : "Escribe aquí…";
  function write(value: string) {
    const next = marks.length ? rebaseMarks(content, value, marks) : marks;
    const cut = block.props.textStyle ? value.indexOf("\n") : value.indexOf("\n\n");
    if (cut < 0) return patchBlock(editor, block.id, { content: value, ...(marks.length ? { marks: next } : {}) });
    // A blank line, or any line break in a title, starts a new block.
    const from = cut + (block.props.textStyle ? 1 : 2);
    const slice = (start: number, end: number) =>
      next.map((mark) => ({ ...mark, start: Math.max(mark.start, start) - start, end: Math.min(mark.end, end) - start })).filter((mark) => mark.end > mark.start);
    const rest: Block = { id: randomUUID(), type: "text", props: { content: value.slice(from), ...(next.length ? { marks: slice(from, value.length) } : {}) }, children: [] };
    editor.change(editor.blocks.flatMap((item) =>
      item.id === block.id ? [{ ...block, props: { ...block.props, content: value.slice(0, cut), ...(next.length ? { marks: slice(0, cut) } : {}) } }, rest] : [item],
    ));
    editor.activate(rest.id);
  }
  function erase() {
    const index = editor.blocks.findIndex((item) => item.id === block.id);
    if (content || editor.blocks.length < 2) return;
    const before = editor.blocks[index - 1];
    editor.change(editor.blocks.filter((item) => item.id !== block.id));
    editor.activate(before?.type === "text" ? before.id : null);
  }
  if (!active)
    return (
      <Press label={content || placeholder} hint="Editar este texto" pressScale={1} haptic={false} onPress={() => editor.activate(block.id)} style={{ minHeight: 40, justifyContent: "center", paddingVertical: 4 }}>
        <View pointerEvents="none">{content ? <RichText props={block.props} /> : <Text style={[style, { color: theme.inkFaint }]}>{placeholder}</Text>}</View>
      </Press>
    );
  const formatted = Platform.OS !== "web" && marks.length > 0;
  return (
    <TextInput
      ref={input}
      accessibilityLabel={placeholder}
      multiline
      scrollEnabled={false}
      maxLength={12000}
      placeholder={placeholder}
      placeholderTextColor={theme.inkFaint}
      selectionColor={theme.accent}
      keyboardAppearance="dark"
      // The web field cannot draw format inside, so it appears when the block rests.
      {...(formatted ? {} : { value: content })}
      onChangeText={write}
      onSelectionChange={(event) => editor.select(event.nativeEvent.selection)}
      onKeyPress={(event) => event.nativeEvent.key === "Backspace" && erase()}
      style={[style as StyleProp<TextStyle>, { paddingVertical: 4, paddingHorizontal: 0, minHeight: 40, textAlignVertical: "top" }, Platform.OS === "web" && ({ outlineStyle: "none", fieldSizing: "content", resize: "none" } as object)]}
    >
      {formatted
        ? textSegments(content, marks).map((segment, index) => (
            <Text
              key={index}
              style={{
                ...(segment.bold ? { fontWeight: "700", fontFamily: fonts.semibold } : {}),
                ...(segment.italic ? { fontStyle: "italic" } : {}),
                textDecorationLine: segment.underline && segment.strike ? "underline line-through" : segment.underline ? "underline" : segment.strike ? "line-through" : "none",
              }}
            >
              {segment.text}
            </Text>
          ))
        : undefined}
    </TextInput>
  );
}
function TableFields({ rows, onChange }: { rows: string[][]; onChange: (rows: string[][]) => void }) {
  const theme = useTheme(), columns = rows[0].length;
  return (
    <View style={{ gap: 9 }}>
      <T variant="label" tone="muted">Tabla</T>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled">
        <View style={{ gap: 6 }}>
          {rows.map((row, r) => (
            <View key={r} style={{ flexDirection: "row", gap: 6 }}>
              {row.map((cell, c) => (
                <Field
                  key={c}
                  accessibilityLabel={r === 0 ? `Título de la columna ${c + 1}` : `Fila ${r}, columna ${c + 1}`}
                  value={cell}
                  maxLength={500}
                  placeholder={r === 0 ? `Columna ${c + 1}` : ""}
                  onChangeText={(value) => onChange(rows.map((line, i) => (i === r ? line.map((old, j) => (j === c ? value : old)) : line)))}
                  style={{ width: 150 }}
                />
              ))}
            </View>
          ))}
        </View>
      </ScrollView>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 7 }}>
        {rows.length < 20 && <Chip icon="plus" onPress={() => onChange([...rows, rows[0].map(() => "")])}>Fila</Chip>}
        {columns < 8 && <Chip icon="plus" onPress={() => onChange(rows.map((row) => [...row, ""]))}>Columna</Chip>}
        {rows.length > 2 && <Chip icon="minus" color={theme.inkMuted} onPress={() => onChange(rows.slice(0, -1))}>Fila</Chip>}
        {columns > 1 && <Chip icon="minus" color={theme.inkMuted} onPress={() => onChange(rows.map((row) => row.slice(0, -1)))}>Columna</Chip>}
      </View>
    </View>
  );
}
const GALLERY_LIMIT = 12;
function GalleryFields({ block, onChange }: { block: Block; onChange: (images: { source: string; caption: string }[]) => void }) {
  const theme = useTheme(), ownerId = useOwnerId();
  const images = galleryPictures(block).map(({ source, caption }) => ({ source, caption }));
  async function add() {
    try {
      const source = await pickPicture(ownerId);
      if (source && isPictureRef(source)) onChange([...images, { source, caption: "" }]);
    } catch {
      toast.error("No se ha podido abrir la imagen.");
    }
  }
  return (
    <View style={{ gap: 10 }}>
      <T variant="label" tone="muted">Imágenes</T>
      {images.map((image, index) => (
        <View key={image.source + index} style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
          <Picture source={image.source} style={{ width: 62, height: 62, borderRadius: theme.radius.sm }} />
          <Field accessibilityLabel={`Pie de la imagen ${index + 1}`} value={image.caption} maxLength={300} placeholder="Pie de imagen" onChangeText={(caption) => onChange(images.map((item, i) => (i === index ? { ...item, caption } : item)))} style={{ flex: 1 }} />
          <IconButton icon="close" label={`Quitar imagen ${index + 1}`} size="sm" color={theme.inkMuted} onPress={() => onChange(images.filter((_, i) => i !== index))} />
        </View>
      ))}
      {images.length < GALLERY_LIMIT && <Button size="sm" variant="glass" icon="image" onPress={() => void add()}>{images.length ? "Añadir otra" : "Elegir imagen"}</Button>}
    </View>
  );
}
