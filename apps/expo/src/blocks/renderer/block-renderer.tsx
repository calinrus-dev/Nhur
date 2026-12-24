import { useRef, useState, type ReactNode } from "react";
import { Linking, Platform, ScrollView, View } from "react-native";
import * as Clipboard from "expo-clipboard";
import { isPictureRef, readQuestion, type Block } from "@nhur/domain";
import { PackCodeCard } from "@/features/packs";
import {
  entryColumnCount, galleryView, isSpoiler, isStoredFile, pageStyle, validateBlocks, validateLocalEntryPreview, widgetOf, type PageStyle, type TextMark,
} from "@nhur/blocks";
import { useCoveredCheck } from "@/features/safety";
import { Icon, IconButton, Notice, Picture, Press, Progress, T, toast, useFonts, useTheme } from "@/ui";
import { ColumnRow, FoldMark, Tabs, Toggle } from "./containers";
import { DonationBlock } from "./donation-block";
import { EntryImage } from "./entry-image";
import { AudioCard, FileCard } from "./file-card";
import { PictureMosaic } from "./gallery-block";
import { LockedBlock } from "./locked-block";
import { ListMark, noticeBox, noticeLook, SeparatorMark, Tick } from "./marks";
import { BlockSurface, pageColumn, PageScope } from "./page-scope";
import { PictureViewer } from "./picture-viewer";
import { documentPictures, galleryPictures, pictureVeil } from "./pictures";
import { QuestionBlock } from "./question-block";
import { RefCard } from "./references";
import { monospace, RichText } from "./rich-text";
import { TableBlock } from "./table-block";
import { VideoEmbed } from "./video-embed";
import { Carousel, Compare, Countdown, DiceBlock, ProgressBlock } from "./widgets";

export interface BlockRendererProps {
  blocks: Block[];
  accentColor?: string;
  entryId?: string;
  /** Draws an index at the top that calls this with the chosen section. */
  onSectionJump?: (section: View) => void;
  /** Gives each section to a screen that draws its own index. */
  onSectionRef?: (id: string, section: View | null) => void;
  localImageOwner?: string;
  /** Takes the page to a section chosen in an index written by the author. Browsers manage without it. */
  onJump?: (section: View) => void;
}
export interface DocumentSection { id: string; title: string; nested: boolean }
export const documentSections = (blocks: readonly Block[]): DocumentSection[] =>
  blocks.flatMap((block) => {
    const { content, textStyle } = block.props;
    if (block.type !== "text" || typeof content !== "string" || !content.trim()) return [];
    if (textStyle !== "section" && textStyle !== "subsection") return [];
    return [{ id: block.id, title: content.trim(), nested: textStyle === "subsection" }];
  });

interface Reading {
  accent: string;
  entryId?: string;
  openPicture: (source: string) => void;
  sections: DocumentSection[];
  jump?: (id: string) => void;
}
/** A document with the look its author chose for it. */
export function BlockRenderer(props: BlockRendererProps) {
  const { blocks, localImageOwner } = props;
  if (!(localImageOwner ? validateLocalEntryPreview(blocks) : validateBlocks(blocks)))
    return <Notice tone="warning">Este contenido no se puede mostrar.</Notice>;
  const style = pageStyle(blocks);
  return Object.keys(style).length ? <PageScope style={style}><Sheet style={style}><Document {...props} /></Sheet></PageScope> : <Document {...props} />;
}
function Sheet({ style, children }: { style: PageStyle; children: ReactNode }) {
  const theme = useTheme();
  return (
    <View style={[pageColumn(style), { gap: 14 }, !!style.paper && { padding: 20, borderRadius: theme.radius.lg, borderCurve: "continuous", backgroundColor: theme.canvas, borderWidth: 1, borderColor: theme.line }]}>
      {!!style.icon && <T style={{ fontSize: 46, lineHeight: 58 }}>{style.icon}</T>}
      {children}
    </View>
  );
}
function Document({ blocks, accentColor, entryId, onSectionJump, onSectionRef, onJump }: BlockRendererProps) {
  const theme = useTheme();
  const targets = useRef(new Map<string, View>());
  const [viewing, setViewing] = useState<number | null>(null);
  const indexed = blocks.some((block) => widgetOf(block) === "toc");
  const sections = onSectionJump || onSectionRef || indexed ? documentSections(blocks) : [];
  const sectionIds = new Set(sections.map((section) => section.id));
  // Turning the page of the viewer never reaches a covered picture.
  const all = documentPictures(blocks), covered = useCoveredCheck();
  const pictures = all.filter(({ source, rating }) => !covered(pictureVeil(source), rating));
  const go = onJump ?? onSectionJump ?? (Platform.OS === "web" ? (target: View) => (target as unknown as HTMLElement).scrollIntoView({ behavior: "smooth", block: "start" }) : undefined);
  const jump = go && ((id: string) => {
    const target = targets.current.get(id);
    if (target) go(target);
  });
  const reading: Reading = {
    accent: accentColor ?? theme.accent,
    entryId,
    sections,
    jump,
    openPicture: (source) => {
      const at = pictures.findIndex((picture) => picture.source === source);
      if (at >= 0) setViewing(at);
    },
  };
  return (
    <View style={{ gap: 18 }}>
      {!!onSectionJump && !indexed && sections.length > 1 && <Contents sections={sections} onPick={jump} />}
      {blocks.map((block) =>
        sectionIds.has(block.id) ? (
          <View
            key={block.id}
            ref={(target) => {
              if (target) targets.current.set(block.id, target);
              else targets.current.delete(block.id);
              onSectionRef?.(block.id, target);
            }}
            tabIndex={-1}
            collapsable={false}
            style={[{ paddingTop: 10 }, Platform.OS === "web" && ({ scrollMarginTop: 72 } as object)]}
          >
            <BlockView block={block} reading={reading} />
          </View>
        ) : (
          <BlockView key={block.id} block={block} reading={reading} />
        ),
      )}
      <PictureViewer pictures={pictures} index={viewing} onClose={() => setViewing(null)} />
    </View>
  );
}
export function Contents({ sections, onPick }: { sections: DocumentSection[]; onPick?: (id: string) => void }) {
  const theme = useTheme();
  return (
    <View role="navigation" accessibilityLabel="Índice" style={{ padding: 10, borderRadius: theme.radius.lg, borderCurve: "continuous", borderWidth: 1, borderColor: theme.line, backgroundColor: theme.glassFill }}>
      <SectionList sections={sections} onPick={onPick} />
    </View>
  );
}

/** Index of a document. */
export function SectionList({ sections, onPick }: { sections: DocumentSection[]; onPick?: (id: string) => void }) {
  const theme = useTheme();
  return (
    <View>
      {sections.map((section) => (
        <Press
          key={section.id}
          label={section.title}
          role={onPick ? undefined : "text"}
          focusable={!!onPick}
          hint={onPick && "Ir a este apartado"}
          haptic={onPick ? "select" : false}
          pressScale={onPick ? 0.985 : 1}
          hoverStyle={{ backgroundColor: theme.wash }}
          onPress={onPick && (() => onPick(section.id))}
          style={{ minHeight: 44, flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 8, paddingRight: 10, paddingLeft: section.nested ? 26 : 10, borderRadius: theme.radius.sm }}
        >
          <View style={{ width: section.nested ? 5 : 7, height: section.nested ? 5 : 7, borderRadius: 4, backgroundColor: section.nested ? theme.inkFaint : theme.accent }} />
          <T variant="callout" weight={section.nested ? undefined : "medium"} tone={section.nested ? "muted" : "ink"} style={{ flex: 1 }}>{section.title}</T>
        </Press>
      ))}
    </View>
  );
}

const text = (value: unknown) => (typeof value === "string" ? value : "");
const isText = ({ type }: Block) => type === "text" || type === "callout";
/** Text paints its own background, under its letters. The rest share one. */
function BlockView(props: { block: Block; reading: Reading }) {
  return isText(props.block) ? <BlockBody {...props} /> : <BlockSurface props={props.block.props}><BlockBody {...props} /></BlockSurface>;
}
function BlockBody({ block, reading }: { block: Block; reading: Reading }) {
  const theme = useTheme();
  const { props } = block;
  const draw = (blocks: Block[]) => blocks.map((child) => <BlockView key={child.id} block={child} reading={reading} />);
  switch (block.type) {
    case "text":
      return <RichText props={props} />;
    case "callout": {
      const look = noticeLook(theme, props);
      return (
        <View style={[noticeBox(theme, look.color), { flexDirection: "row", gap: 12, padding: 15 }]}>
          <View style={{ paddingTop: 3 }}><Icon name={look.icon} size={20} color={look.ink} /></View>
          <View style={{ flex: 1 }}><RichText props={props} /></View>
        </View>
      );
    }
    case "quote":
      return <Quote props={props} accent={reading.accent} />;
    case "code":
      return text(props.content).startsWith("nhur-pack:")
        ? <PackCodeCard code={text(props.content)} fallback={<CodeBlock content={text(props.content)} language={text(props.language)} />} />
        : <CodeBlock content={text(props.content)} language={text(props.language)} />;
    case "video":
      return <VideoEmbed url={text(props.url)} />;
    case "image":
      return (
        <EntryImage
          props={props}
          onOpen={() => reading.openPicture(typeof props.localMediaId === "string" ? `local:${props.localMediaId}` : text(props.url))}
        />
      );
    case "list":
      return (
        <View style={{ gap: 6 }}>
          {(props.items as string[]).map((item, index) => (
            <View key={index} style={{ flexDirection: "row", gap: 8 }}>
              <ListMark index={props.ordered ? index : null} />
              <View style={{ flex: 1 }}><RichText props={{ content: item, marks: (props.itemMarks as TextMark[][] | undefined)?.[index], color: props.color }} /></View>
            </View>
          ))}
        </View>
      );
    case "checklist":
      return <Checklist items={props.items as ChecklistLine[]} color={props.color} />;
    case "table":
      return <TableBlock props={props} />;
    case "separator":
    case "divider":
      return <View accessible={false}><SeparatorMark look={props.look} /></View>;
    case "poll": {
      const question = readQuestion(block);
      return question && <QuestionBlock question={question} blockId={block.id} entryId={reading.entryId} />;
    }
    case "donation":
      return <DonationBlock title={text(props.title)} goal={Number(props.goal ?? 100)} entryId={reading.entryId} />;
    case "locked":
      return (
        <LockedBlock entryId={reading.entryId} blockId={block.id} title={text(props.title)} price={Number(props.price ?? 0)}>
          {draw(block.children)}
        </LockedBlock>
      );
    case "file":
      if (isStoredFile(props.url)) return <FileCard url={props.url} name={text(props.label)} size={Number(props.size ?? 0)} mime={text(props.mime)} />;
      return <LinkCard url={text(props.url)} label={text(props.label)} file />;
    case "link":
      return <LinkCard url={text(props.url)} label={text(props.label)} description={text(props.description)} picture={isPictureRef(props.picture) ? props.picture : null} />;
    case "container":
      return <Container block={block} reading={reading} draw={draw} />;
    default:
      return null;
  }
}
function Container({ block, reading, draw }: { block: Block; reading: Reading; draw: (blocks: Block[]) => ReactNode }) {
  const theme = useTheme(), { props, children } = block;
  if (isSpoiler(block)) return <Spoiler title={text(props.title)}>{draw(children)}</Spoiler>;
  const gallery = galleryPictures(block);
  if (gallery.length) {
    const open = (index: number) => reading.openPicture(gallery[index].source), view = galleryView(block);
    if (view === "carousel") return <Carousel pictures={gallery} onOpen={open} />;
    if (view === "compare" && gallery.length > 1) return <Compare before={gallery[0]} after={gallery[1]} />;
    return <PictureMosaic pictures={gallery} captions height={230} onOpen={open} />;
  }
  switch (widgetOf(block)) {
    case "toggle": return <Toggle block={block}>{draw(children)}</Toggle>;
    case "tabs": return <Tabs block={block} draw={draw} />;
    case "toc": return reading.sections.length ? <Contents sections={reading.sections} onPick={reading.jump} /> : null;
    case "ref": return <RefCard target={text(props.ref)} title={text(props.title)} />;
    case "dice": return <DiceBlock formula={text(props.formula)} label={text(props.label)} />;
    case "progress": return <ProgressBlock label={text(props.label)} value={Number(props.value)} max={Number(props.max)} unit={text(props.unit)} />;
    case "countdown": return <Countdown at={text(props.at)} label={text(props.label)} done={text(props.done)} />;
    case "audio": return <AudioCard id={block.id} url={text(props.url)} label={text(props.label)} />;
    case "columns": break;
    default:
      if (!entryColumnCount(block))
        return children.length ? (
          <View style={{ gap: 14, padding: 16, borderRadius: theme.radius.lg, borderWidth: 1, borderColor: theme.line, backgroundColor: theme.glassFill }}>{draw(children)}</View>
        ) : null;
  }
  return <ColumnRow block={block}>{(pane) => <View style={{ gap: 12 }}>{draw(pane.children)}</View>}</ColumnRow>;
}

function Spoiler({ title, children }: { title: string; children: ReactNode }) {
  const theme = useTheme();
  const [open, setOpen] = useState(false);
  const name = title.trim() || "Contenido oculto";
  return (
    <View style={{ borderRadius: theme.radius.lg, borderCurve: "continuous", borderWidth: 1, borderColor: theme.line, backgroundColor: theme.glassFill, overflow: "hidden" }}>
      <Press label={name} hint={open ? "Vuelve a ocultarlo" : "Muestra lo que hay dentro"} expanded={open} haptic="select" pressScale={0.99} hoverStyle={{ backgroundColor: theme.wash }} onPress={() => setOpen(!open)} style={{ minHeight: 54, flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 16, paddingVertical: 10 }}>
        <Icon name={open ? "eye" : "eyeOff"} size={19} color={theme.accentInk} />
        <T variant="label" weight="semibold" style={{ flex: 1 }}>{name}</T>
        <FoldMark open={open} />
      </Press>
      {open && <View style={{ padding: 16, paddingTop: 6, gap: 14 }}>{children}</View>}
    </View>
  );
}

function Quote({ props, accent }: { props: Record<string, unknown>; accent: string }) {
  const theme = useTheme(), quote = text(props.text), author = text(props.author), picture = isPictureRef(props.picture) ? props.picture : null;
  const signature = (!!author || !!picture) && (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 10, alignSelf: props.look === "big" ? "center" : "flex-start" }}>
      {picture && <Picture source={picture} style={{ width: 34, height: 34, borderRadius: 17 }} />}
      {!!author && <T variant="label" tone="accent">{picture ? author : `— ${author}`}</T>}
    </View>
  );
  if (props.look === "big")
    return (
      <View style={{ gap: 14, paddingVertical: 14, paddingHorizontal: 8 }}>
        <T selectable variant="title" accessibilityRole="none" align="center">«{quote}»</T>
        {signature}
      </View>
    );
  const card = props.look === "card";
  return (
    <View style={[{ flexDirection: "row", gap: 16, paddingVertical: 4 }, card && { padding: 18, borderRadius: theme.radius.lg, borderCurve: "continuous", borderWidth: 1, borderColor: theme.line, backgroundColor: theme.glassFill }]}>
      {card ? <Icon name="quote" size={24} color={theme.accentInk} /> : <View style={{ width: 3, borderRadius: 2, backgroundColor: accent }} />}
      <View style={{ flex: 1, gap: 10 }}>
        <T selectable variant="heading" accessibilityRole="none" weight="regular" style={{ fontStyle: "italic", lineHeight: 30, letterSpacing: 0 }}>{quote}</T>
        {signature}
      </View>
    </View>
  );
}
function CodeBlock({ content, language }: { content: string; language: string }) {
  const theme = useTheme(), fonts = useFonts();
  return (
    <View style={{ borderRadius: theme.radius.md, borderCurve: "continuous", borderWidth: 1, borderColor: theme.line, overflow: "hidden", backgroundColor: theme.fill }}>
      <View style={{ flexDirection: "row", alignItems: "center", paddingLeft: 14, paddingRight: 6, height: 42 }}>
        <T variant="caption" tone="muted" style={{ flex: 1 }}>{language || "Código"}</T>
        <IconButton icon="copy" label="Copiar código" size="sm" onPress={() => void Clipboard.setStringAsync(content).then(() => toast.success("Código copiado."), () => toast.error("No se ha podido copiar."))} />
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 14, paddingBottom: 14 }}>
        <T selectable variant="callout" style={{ fontFamily: theme.font === "mono" && fonts.regular ? fonts.regular : monospace, fontWeight: "400", lineHeight: 22 }}>{content}</T>
      </ScrollView>
    </View>
  );
}
interface ChecklistLine { text: string; done?: boolean; marks?: TextMark[] }
/** Marks stay on this visit: they are the reader's, not the author's. */
function Checklist({ items, color }: { items: ChecklistLine[]; color: unknown }) {
  const [done, setDone] = useState(() => new Set(items.flatMap((item, index) => (item.done ? [index] : []))));
  const toggle = (index: number) => {
    const next = new Set(done);
    if (!next.delete(index)) next.add(index);
    setDone(next);
  };
  return (
    <View style={{ gap: 2 }}>
      {items.length > 2 && (
        <View style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingBottom: 4 }}>
          <View style={{ flex: 1 }}><Progress ratio={done.size / items.length} label="Tareas hechas" height={4} /></View>
          <T variant="caption" tone="muted">{done.size} de {items.length}</T>
        </View>
      )}
      {items.map((item, index) => {
        const checked = done.has(index);
        return (
          <Press key={index} role="checkbox" label={item.text} selected={checked} haptic="select" pressScale={0.985} onPress={() => toggle(index)} style={{ minHeight: 44, flexDirection: "row", alignItems: "flex-start", gap: 12, paddingVertical: 8 }}>
            <View style={{ paddingTop: 2 }}><Tick on={checked} /></View>
            <View style={{ flex: 1, opacity: checked ? 0.6 : 1 }}><RichText props={{ content: item.text, marks: item.marks, color, strike: checked }} /></View>
          </Press>
        );
      })}
    </View>
  );
}
const hostOf = (url: string) => {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
};
export function LinkCard({ url, label, description, picture, file = false }: { url: string; label: string; description?: string; picture?: string | null; file?: boolean }) {
  const theme = useTheme(), host = hostOf(url);
  return (
    <Press
      role="link"
      label={`${label || host}. ${file ? "Archivo" : "Enlace"} de ${host}`}
      pressScale={0.985}
      onPress={() => void Linking.openURL(url).catch(() => toast.error("No se ha podido abrir el enlace."))}
      style={{ borderRadius: theme.radius.md, borderCurve: "continuous", borderWidth: 1, borderColor: theme.line, backgroundColor: theme.glassFill, overflow: "hidden" }}
    >
      {!!picture && <Picture source={picture} style={{ height: 150 }} />}
      <View style={{ minHeight: 64, flexDirection: "row", alignItems: "center", gap: 13, padding: 12 }}>
        <View style={{ width: 42, height: 42, borderRadius: theme.radius.sm, alignItems: "center", justifyContent: "center", backgroundColor: theme.wash }}>
          <Icon name={file ? "download" : "link"} size={20} color={theme.accentInk} />
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <T variant="label" weight="semibold" numberOfLines={2}>{label || (file ? "Abrir archivo" : "Abrir enlace")}</T>
          {!!description && <T variant="callout" tone="muted" numberOfLines={3}>{description}</T>}
          <T variant="caption" tone="faint" numberOfLines={1}>{host}</T>
        </View>
        <Icon name="external" size={17} color={theme.inkFaint} />
      </View>
    </Press>
  );
}
