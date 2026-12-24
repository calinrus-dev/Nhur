import type { ReactNode } from "react";
import { Platform, View, type StyleProp, type TextStyle, type ViewStyle } from "react-native";
import type { Block } from "@nhur/domain";
import { sliceRich, textSegments, type RichSlice } from "@nhur/blocks";
import { ListMark, noticeBox, noticeLook, Tick } from "@/blocks/renderer/marks";
import { usePageScale } from "@/blocks/renderer/page-scope";
import { monospace, richStyle, richSurface, textInk, useWrittenFont } from "@/blocks/renderer/rich-text";
import { Icon, Picture, Press, useFonts, useTheme } from "@/ui";
import { useComposer } from "./composer";
import { LINE_LIMIT, lineProps, lineLength, readLines, readRich, textOf, type ChecklistItem } from "./document";
import { menuTakes } from "./keys";
import { PageInput, type Caret, type Run } from "./page-input";

const web = Platform.OS === "web";
/** Style of text without format of its own: list items, cells, labels. */
export function usePlainText(size = 16, weight: "regular" | "semibold" = "regular"): TextStyle {
  const theme = useTheme(), fonts = useFonts(), family = fonts[weight], real = Math.round(size * usePageScale());
  return { color: theme.ink, fontSize: real, lineHeight: Math.round(real * 1.6), ...(family ? { fontFamily: family } : { fontWeight: weight === "semibold" ? "600" : "400" }) };
}

/** Text with format, looking the same as in the published Entry. */
export function RichField({ block, line, label, placeholder, dim = false, box, style, onEnter, onEraseStart }: {
  block: Block;
  /** Line of a list. */
  line?: number;
  label: string;
  placeholder?: string;
  /** Already done. */
  dim?: boolean;
  box?: StyleProp<ViewStyle>;
  style?: TextStyle;
  onEnter?: (caret: Caret) => void;
  onEraseStart?: () => void;
}) {
  const theme = useTheme(), fonts = useFonts(), composer = useComposer(), scale = usePageScale();
  const { id, props } = block, { content, marks } = readRich(block, line), target = { node: id, line };
  // A list only gives its lines their colour. The rest of the format is in each one.
  const own = line === undefined ? props : { color: props.color };
  useWrittenFont(own.font);
  const base = richStyle(own, { theme, ink: dim || props.textStyle === "caption" ? theme.inkMuted : theme.ink, fonts, scale });
  const ink = (color: string) => textInk(theme, color, own.backgroundColor);
  // In a browser the letters must keep their width to stay under the cursor, so bold only gets thicker.
  const bold: TextStyle = web
    ? ({ WebkitTextStroke: "0.7px currentColor" } as object)
    : !props.font && fonts.semibold ? { fontFamily: fonts.semibold } : { fontWeight: "700" };
  const runs: Run[] | undefined = marks.length
    ? textSegments(content, marks).map((segment) => {
        const under = segment.underline || !!segment.link;
        return {
          text: segment.text,
          style: {
            ...(segment.color ? { color: ink(segment.color) } : segment.link || segment.ref ? { color: ink(theme.accentInk) } : {}),
            ...(segment.bold ? bold : {}),
            ...(segment.italic ? { fontStyle: "italic" } : {}),
            ...(segment.code ? { backgroundColor: theme.fill, ...(web ? {} : { fontFamily: monospace }) } : {}),
            ...(under || segment.strike ? { textDecorationLine: under && segment.strike ? "underline line-through" : under ? "underline" : "line-through" } : {}),
          },
        };
      })
    : undefined;
  return (
    <PageInput
      field={line === undefined ? id : `${id}:${line}`}
      block={id}
      target={target}
      label={label}
      placeholder={placeholder}
      value={content}
      // Browsers would cut what is pasted before it can be shared out in lines.
      maxLength={line === undefined ? 12_000 : web ? undefined : lineLength(block)}
      runs={runs}
      textStyle={{ ...base, ...style, ...(dim ? { textDecorationLine: "line-through" } : {}) }}
      style={[line === undefined && richSurface(own), box]}
      onChangeText={(text) => composer.write(target, text)}
      onEnter={onEnter && ((caret) => {
        if (web || !menuTakes("Enter")) onEnter(caret);
      })}
      onEraseStart={onEraseStart}
    />
  );
}

const styleNames: Record<string, string> = { section: "Sección", subsection: "Subsección", lead: "Entradilla", caption: "Pie de texto" };
/** `fixed` keeps the text in one block, where the place does not take more. */
export function TextBlock({ block, placeholder, fixed = false }: { block: Block; placeholder?: string; fixed?: boolean }) {
  const composer = useComposer(), name = styleNames[textOf(block.props.textStyle)], { id } = block;
  return (
    <RichField
      block={block}
      label={name ?? "Párrafo"}
      placeholder={name ?? placeholder}
      onEnter={fixed ? undefined : ({ start, end }) => composer.split(id, start, end)}
      onEraseStart={fixed ? undefined : () => composer.mergeUp(id)}
    />
  );
}

export function CalloutBlock({ block, onLook }: { block: Block; onLook: () => void }) {
  const theme = useTheme(), composer = useComposer(), look = noticeLook(theme, block.props);
  return (
    <View style={[noticeBox(theme, look.color), { flexDirection: "row", gap: 2, paddingLeft: 4, paddingRight: 15, paddingVertical: 5 }]}>
      <Press label="Icono y color del aviso" onPress={onLook} style={{ width: 42, height: 42, alignItems: "center", justifyContent: "center", borderRadius: theme.radius.sm }}>
        <Icon name={look.icon} size={20} color={look.ink} />
      </Press>
      <RichField block={block} label="Aviso" placeholder={look.label} box={{ flex: 1, paddingVertical: 8 }} onEraseStart={() => composer.convert(block.id, "text")} />
    </View>
  );
}

export function QuoteBlock({ block }: { block: Block }) {
  const theme = useTheme(), composer = useComposer(), plain = usePlainText(), large = usePlainText(20), { id, props } = block;
  const big = props.look === "big", card = props.look === "card", picture = textOf(props.picture);
  return (
    <View style={[{ flexDirection: "row", gap: 16, paddingVertical: 4 }, card && { padding: 16, borderRadius: theme.radius.lg, borderCurve: "continuous", borderWidth: 1, borderColor: theme.line, backgroundColor: theme.glassFill }]}>
      {card ? <Icon name="quote" size={24} color={theme.accentInk} /> : !big && <View style={{ width: 3, borderRadius: 2, backgroundColor: theme.accent }} />}
      <View style={{ flex: 1, gap: 6 }}>
        <PageInput
          field={`${id}:text`}
          block={id}
          label="Cita"
          placeholder="Una frase que merezca su sitio"
          value={textOf(props.text)}
          maxLength={2000}
          textStyle={{ ...large, ...(big ? { textAlign: "center" } : { fontStyle: "italic" }) }}
          onChangeText={(text) => composer.patch(id, { text }, `quote:${id}`)}
          onEraseStart={() => composer.convert(id, "text")}
        />
        <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
          {!!picture && <Picture source={picture} style={{ width: 34, height: 34, borderRadius: 17 }} />}
          <PageInput
            field={`${id}:author`}
            block={id}
            label="Autoría de la cita"
            placeholder="¿Quién lo dijo?"
            value={textOf(props.author)}
            maxLength={80}
            style={{ flex: 1 }}
            textStyle={{ ...plain, color: theme.accentInk, ...(big ? { textAlign: "center" } : {}) }}
            onChangeText={(author) => composer.patch(id, { author }, `author:${id}`)}
            onEnter={() => composer.continueBelow(id)}
            onEraseStart={() => composer.step(`${id}:author`, -1)}
          />
        </View>
      </View>
    </View>
  );
}

export function CodeBlock({ block }: { block: Block }) {
  const theme = useTheme(), composer = useComposer(), plain = usePlainText(14), { id, props } = block;
  return (
    <View style={{ borderRadius: theme.radius.md, borderCurve: "continuous", borderWidth: 1, borderColor: theme.line, overflow: "hidden", backgroundColor: theme.fill }}>
      <PageInput
        field={`${id}:language`}
        block={id}
        label="Lenguaje del código"
        placeholder="Lenguaje"
        value={textOf(props.language)}
        maxLength={24}
        autoCapitalize="none"
        autoCorrect={false}
        textStyle={{ ...plain, color: theme.inkMuted }}
        style={{ paddingHorizontal: 14, paddingTop: 10 }}
        onChangeText={(language) => composer.patch(id, { language }, `language:${id}`)}
        onEnter={() => composer.focus(id)}
      />
      <PageInput
        field={id}
        block={id}
        label="Código"
        placeholder="Escribe o pega el código"
        value={textOf(props.content)}
        maxLength={12_000}
        autoCapitalize="none"
        autoCorrect={false}
        spellCheck={false}
        textStyle={{ color: theme.ink, fontSize: 15, lineHeight: 23, fontFamily: monospace }}
        style={{ padding: 14, paddingTop: 8 }}
        onChangeText={(content) => composer.patch(id, { content }, `code:${id}`)}
        onEraseStart={() => composer.convert(id, "text")}
      />
    </View>
  );
}

/** Enter adds a line, an empty one leaves the list and delete joins them. */
function useLines(block: Block) {
  const composer = useComposer(), { id } = block, lines = readLines(block);
  /** `from` is the old line each one comes from. */
  const save = (next: { line: RichSlice; from?: number }[]) => composer.patch(id, lineProps(block, next.map((item) => item.line), (index) => next[index].from));
  const kept = lines.map((line, from) => ({ line, from }));
  return {
    lines,
    enter: (index: number, { start, end }: Caret) => {
      const line = lines[index];
      if (!line.content) {
        if (lines.length === 1) return composer.convert(id, "text");
        if (index === lines.length - 1) return composer.continueBelow(id, lineProps(block, lines.slice(0, -1)));
      }
      if (lines.length >= LINE_LIMIT) return composer.continueBelow(id);
      save([...kept.slice(0, index), { line: sliceRich(line, 0, start), from: index }, { line: sliceRich(line, end) }, ...kept.slice(index + 1)]);
      composer.focus(`${id}:${index + 1}`);
    },
    erase: (index: number) => {
      if (!index) return lines.length === 1 ? composer.convert(id, "text") : lines[0].content ? undefined : save(kept.slice(1));
      const before = lines[index - 1], joined = before.content.length + lines[index].content.length;
      // Two long lines may not fit in one, and nothing written can be lost.
      if (joined > lineLength(block)) return;
      const line = { content: before.content + lines[index].content, marks: [...before.marks, ...lines[index].marks.map((mark) => ({ ...mark, start: mark.start + before.content.length, end: mark.end + before.content.length }))] };
      save([...kept.slice(0, index - 1), { line, from: index - 1 }, ...kept.slice(index + 1)]);
      composer.focus(`${id}:${index - 1}`, before.content.length);
    },
  };
}
function Line({ mark, children }: { mark: ReactNode; children: ReactNode }) {
  return <View style={{ flexDirection: "row", gap: 8 }}>{mark}<View style={{ flex: 1 }}>{children}</View></View>;
}
export function ListBlock({ block }: { block: Block }) {
  const { lines, enter, erase } = useLines(block);
  return (
    <View style={{ gap: 6 }}>
      {lines.map((_, index) => (
        <Line key={index} mark={<ListMark index={block.props.ordered ? index : null} />}>
          <RichField block={block} line={index} label={`Elemento ${index + 1} de la lista`} placeholder={index ? undefined : "Lista"} onEnter={(caret) => enter(index, caret)} onEraseStart={() => erase(index)} />
        </Line>
      ))}
    </View>
  );
}
export function ChecklistBlock({ block }: { block: Block }) {
  const composer = useComposer(), items = block.props.items as ChecklistItem[], { enter, erase } = useLines(block);
  return (
    <View style={{ gap: 6 }}>
      {items.map((item, index) => (
        <Line
          key={item.id ?? index}
          mark={
            <Press
              role="checkbox"
              label={item.text || `Tarea ${index + 1}`}
              selected={!!item.done}
              haptic="select"
              hitSlop={9}
              onPress={() => composer.patch(block.id, { items: items.map((other, at) => (at === index ? { ...other, done: !other.done } : other)) })}
              style={{ paddingTop: 2 }}
            >
              <Tick on={!!item.done} />
            </Press>
          }
        >
          <RichField block={block} line={index} dim={!!item.done} label={`Tarea ${index + 1}`} placeholder={index ? undefined : "Primera tarea"} onEnter={(caret) => enter(index, caret)} onEraseStart={() => erase(index)} />
        </Line>
      ))}
    </View>
  );
}
