import { useState } from "react";
import { Platform, Pressable, View, type GestureResponderEvent } from "react-native";
import type { Block } from "@nhur/domain";
import { BlockSurface } from "@/blocks/renderer/page-scope";
import { Icon, Press, T, useTheme } from "@/ui";
import { useAllowedKinds } from "./allowed-kinds";
import { kindInfo } from "./block-kinds";
import { useCompose, useComposer } from "./composer";
import { kindOf } from "./document";
import { AudioBlock, FileBlock, GalleryBlock, ImageBlock, LinkBlock, VideoBlock } from "./media-blocks";
import { QuestionEditor } from "./question-block";
import { ColumnsBlock, DonationBlockEditor, GroupBlock, LockedBlockEditor, SpoilerBlock, TabsBlock, ToggleBlock } from "./structure-blocks";
import { TableBlockEditor } from "./table-editor";
import { CountdownEditor, DiceEditor, ProgressEditor, QuoteOptions, RefBlock, SeparatorBlock, TocBlock } from "./widget-blocks";
import { CalloutBlock, ChecklistBlock, CodeBlock, ListBlock, QuoteBlock, TextBlock } from "./written-blocks";

/** On a computer the handle of a block only shows when the pointer is over it. */
export function useHover() {
  const [hovered, setHovered] = useState(false);
  const handlers = (Platform.OS === "web" ? { onMouseEnter: () => setHovered(true), onMouseLeave: () => setHovered(false) } : {}) as object;
  return { hovered, handlers };
}
export function ProblemNote({ id }: { id: string }) {
  const theme = useTheme(), problem = useCompose((s) => s.problems[id]);
  return problem ? (
    <View accessibilityLiveRegion="polite" style={{ flexDirection: "row", gap: 7, paddingTop: 8 }}>
      <Icon name="alert" size={15} color={theme.danger} />
      <T variant="caption" tone="danger" style={{ flex: 1 }}>{problem}</T>
    </View>
  ) : null;
}

/** A block as it is written. `placeholder` is what an empty paragraph says where it is. */
export function BlockBody({ block, placeholder }: { block: Block; placeholder?: string }) {
  const composer = useComposer(), kind = kindOf(block);
  if (block.type === "text") return <TextBlock block={block} placeholder={placeholder} />;
  if (kind === "callout") return <CalloutBlock block={block} onLook={() => composer.openPanel("notice", block.id)} />;
  const enter = (event: GestureResponderEvent) => {
    // In a browser the click on a field also reaches here, and the field has already said what it is.
    if (Platform.OS === "web" && (event.target as unknown as HTMLElement).closest("textarea, input")) return;
    if (composer.getState().active !== block.id) composer.enterField(block.id, null);
  };
  return (
    // What is not a field, such as the edge of a card, also chooses the block.
    <Pressable accessible={false} tabIndex={-1} onPress={enter} style={Platform.OS === "web" && ({ cursor: "auto" } as object)}>
      <BlockSurface props={block.props}><Body block={block} /></BlockSurface>
    </Pressable>
  );
}
function Body({ block }: { block: Block }) {
  const kind = kindOf(block);
  switch (kind) {
    case "list":
    case "ordered": return <ListBlock block={block} />;
    case "checklist": return <ChecklistBlock block={block} />;
    case "quote": return <View style={{ gap: 8 }}><QuoteBlock block={block} /><QuoteOptions block={block} /></View>;
    case "code": return <CodeBlock block={block} />;
    case "image": return <ImageBlock block={block} />;
    case "gallery": return <GalleryBlock block={block} />;
    case "video": return <VideoBlock block={block} />;
    case "audio": return <AudioBlock block={block} />;
    case "file": return <FileBlock block={block} />;
    case "link": return <LinkBlock block={block} />;
    case "page":
    case "mask": return <RefBlock block={block} kind={kind} />;
    case "table": return <TableBlockEditor block={block} />;
    case "columns": return <ColumnsBlock block={block} Inside={Inside} />;
    case "tabs": return <TabsBlock block={block} Inside={Inside} />;
    case "toggle": return <ToggleBlock block={block} Inside={Inside} />;
    case "spoiler": return <SpoilerBlock block={block} Inside={Inside} />;
    case "group": return <GroupBlock block={block} Inside={Inside} />;
    case "toc": return <TocBlock />;
    case "dice": return <DiceEditor block={block} />;
    case "progress": return <ProgressEditor block={block} />;
    case "countdown": return <CountdownEditor block={block} />;
    case "poll":
    case "quiz": return <QuestionEditor block={block} />;
    case "locked": return <LockedBlockEditor block={block} />;
    case "donation": return <DonationBlockEditor block={block} />;
    case "separator": return <SeparatorBlock block={block} />;
    default: return null;
  }
}

/** Blocks inside another one. They do the same as those of the page, except being dragged. */
function Inside({ parent, placeholder }: { parent: Block; placeholder?: string }) {
  return (
    <View>
      {parent.children.map((child, index) => <InnerRow key={child.id} block={child} placeholder={!index && parent.children.length === 1 ? placeholder : undefined} />)}
    </View>
  );
}
function InnerRow({ block, placeholder }: { block: Block; placeholder?: string }) {
  const theme = useTheme(), composer = useComposer(), active = useCompose((s) => s.active === block.id && !s.picked.length), { hovered, handlers } = useHover();
  return (
    <View {...handlers} style={{ paddingLeft: 24, paddingRight: 6, paddingVertical: 5 }}>
      <Press
        label={`${kindInfo[kindOf(block)].label}, acciones`}
        focusable={active}
        hitSlop={{ top: 6, bottom: 6, left: 6 }}
        onPress={() => composer.openPanel("menu", block.id)}
        style={{ position: "absolute", left: 0, top: 4, width: 24, height: 28, alignItems: "center", justifyContent: "center" }}
      >
        <View style={{ opacity: active ? 0.9 : hovered ? 0.5 : 0 }}><Icon name="drag" size={14} color={theme.inkMuted} /></View>
      </Press>
      <BlockBody block={block} placeholder={placeholder ?? (active ? "Escribe o pulsa /" : undefined)} />
      <ProblemNote id={block.id} />
    </View>
  );
}
/** Kinds that this person can add where the cursor is. */
export function useKindsHere() {
  const allowed = useAllowedKinds(), composer = useComposer();
  const inner = useCompose((s) => !!s.active && !s.blocks[s.active] && !!composer.locate(s.active)?.parent);
  return (kind: Parameters<typeof allowed>[0]) => allowed(kind, inner);
}
