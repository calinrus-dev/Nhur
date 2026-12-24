import { useState } from "react";
import { View } from "react-native";
import { useRouter } from "@/hooks/use-router";
import { randomUUID } from "expo-crypto";
import { canReadEntry, type Block, type SocialState } from "@nhur/domain";
import { blocksToText, textToBlocks } from "@nhur/blocks";
import { formatInfo, formatOrder } from "@/features/content/formats";
import { entryLayouts } from "@/features/social/entry-layouts";
import { useSocialActions, useSocialSelector } from "@/features/social/social-context";
import { useSpace } from "@/data/social/selectors";
import { Button, Chip, Field, Icon, Notice, Press, Row, ScrollRow, Sheet, T, toast, useTheme, type IconName } from "@/ui";
import { GUTTER } from "./block-row";
import { chooseCover } from "./cover";
import { pageBlocks, useCompose, useComposer, type Composer } from "./composer";
import { freshCopy, importClassic, kindOf, textOf, withExtras } from "./document";

interface Design { id: string; title: string; detail: string; icon: IconName; blocks: () => Block[] }
const layoutIcons: Record<string, IconName> = { guide: "listOrdered", character: "mask", chronicle: "feather", "sortable-table": "table" };
const included: Design[] = entryLayouts.map((layout) => ({ id: layout.id, title: layout.label, detail: layout.detail, icon: layoutIcons[layout.id] ?? "template", blocks: () => layout.blocks.map(freshCopy) }));

/** Included designs, the ones published in the Space as templates and the ones this person saved. */
function useDesigns(): { title: string; designs: Design[] }[] {
  const spaceId = useCompose((s) => s.draft.spaceId), space = useSpace(spaceId);
  const shared = useSocialSelector((s) => (spaceId ? s.entries.filter((entry) => entry.kind === "template" && entry.spaceId === spaceId && !entry.unlockPrice && canReadEntry(s, entry)) : []));
  const own = useSocialSelector((s: SocialState) => (s.templates ?? []).filter((item) => !item.archived));
  return [
    { title: "Tuyas", designs: own.map((item): Design => ({ id: item.id, title: item.title, detail: "Plantilla tuya", icon: "bookmark", blocks: () => textToBlocks(item.body) })) },
    { title: space ? `De ${space.name}` : "", designs: shared.map((entry): Design => ({ id: entry.id, title: entry.title, detail: `De ${entry.authorName}`, icon: "spaces", blocks: () => textToBlocks(entry.body) })) },
    { title: "Incluidas", designs: included },
  ].filter((group) => group.designs.length);
}

function DesignCard({ design, onPress }: { design: Design; onPress: () => void }) {
  const theme = useTheme();
  return (
    <Press label={`Empezar con ${design.title}. ${design.detail}`} onPress={onPress} style={{ width: 156, minHeight: 136, gap: 10, padding: 13, borderRadius: theme.radius.lg, borderCurve: "continuous", borderWidth: 1, borderColor: theme.line, backgroundColor: theme.glassFill }}>
      <Sketch blocks={design.blocks()} />
      <View style={{ gap: 1 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
          <Icon name={design.icon} size={14} color={theme.accentInk} />
          <T variant="label" weight="semibold" numberOfLines={1} style={{ flex: 1 }}>{design.title}</T>
        </View>
        <T variant="caption" tone="muted" numberOfLines={1}>{design.detail}</T>
      </View>
    </Press>
  );
}
/** Tiny drawing of the page, so designs are told apart before reading their name. */
function Sketch({ blocks }: { blocks: Block[] }) {
  const theme = useTheme();
  return (
    <View style={{ height: 66, gap: 5, overflow: "hidden", padding: 9, borderRadius: theme.radius.sm, backgroundColor: theme.wash }}>
      {blocks.filter((block) => block.type !== "effect").slice(0, 5).map((block) => {
        const kind = kindOf(block);
        if (kind === "section" || kind === "subsection") return <View key={block.id} style={{ width: "46%", height: 6, borderRadius: 3, backgroundColor: theme.accent }} />;
        if (kind === "table" || kind === "gallery" || kind === "image") return <View key={block.id} style={{ height: 16, borderRadius: 4, borderWidth: 1, borderColor: theme.lineStrong }} />;
        if (kind === "separator") return <View key={block.id} style={{ height: 1, backgroundColor: theme.lineStrong }} />;
        return <View key={block.id} style={{ width: textOf(block.props.textStyle) === "lead" ? "90%" : "74%", height: 4, borderRadius: 2, backgroundColor: theme.lineStrong }} />;
      })}
    </View>
  );
}

/** Discreet row under a blank page. It goes away with the first word. */
export function StarterRow({ onLook, onDesigns }: { onLook: () => void; onDesigns: () => void }) {
  const composer = useComposer(), [first] = useDesigns(), current = useCompose((s) => s.draft.format ?? "blog"), covered = useCompose((s) => !!s.draft.cover);
  return (
    <View style={{ gap: 8, paddingLeft: GUTTER, paddingTop: 14 }}>
      <ScrollRow label="Tipo de Entrada" bleed={0}>
        {formatOrder.map((format) => <Chip key={format} icon={formatInfo[format].icon} selected={format === current} onPress={() => format !== current && composer.setFormat(format)}>{formatInfo[format].label}</Chip>)}
      </ScrollRow>
      <ScrollRow label="Empezar con" bleed={0}>
        {!covered && <Chip icon="image" onPress={chooseCover}>Portada</Chip>}
        <Chip icon="palette" onPress={onLook}>Aspecto</Chip>
        <Chip icon="template" onPress={onDesigns}>Plantillas</Chip>
        {first?.designs.slice(0, 4).map((design) => <Chip key={design.id} icon={design.icon} onPress={() => composer.applyDesign(design.blocks())}>{design.title}</Chip>)}
      </ScrollRow>
    </View>
  );
}
export function DesignSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const composer = useComposer(), groups = useDesigns(), router = useRouter();
  return (
    <Sheet open={open} onClose={onClose} title="Diseños" subtitle="Se añaden a lo que ya tengas escrito" size="tall">
      {groups.map((group) => (
        <View key={group.title} style={{ gap: 10 }}>
          <T variant="label" tone="muted">{group.title}</T>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
            {group.designs.map((design) => (
              <DesignCard key={design.id} design={design} onPress={() => {
                if (composer.applyDesign(design.blocks())) onClose();
              }} />
            ))}
          </View>
        </View>
      ))}
      <Row icon="plus" title="Crear una plantilla" subtitle="Una página que podrás usar siempre que quieras" onPress={() => {
        onClose();
        router.push({ pathname: "/compose", params: { newTemplate: "1" } });
      }} />
    </Sheet>
  );
}

/** Keeps the page as a template of this person. A draft that edits a template updates it. */
export function useSaveTemplate() {
  const { update } = useSocialActions();
  return async (composer: Composer, editing: boolean) => {
    const { draft, title } = composer.getState(), updatedAt = new Date().toISOString();
    const id = (editing && draft.editingTemplateId) || randomUUID();
    const template = { id, title: title.trim() || "Plantilla sin título", body: blocksToText(withExtras(pageBlocks(composer.getState()), composer.getState())), art: draft.art, updatedAt, archived: false };
    const result = await update((s) => ({ ...s, templates: [...(s.templates ?? []).filter((item) => item.id !== id), template] }));
    if (!result.ok) {
      toast.error(result.error.message);
      return false;
    }
    if (editing) composer.meta({ kind: "template", editingTemplateId: id });
    toast.success("Plantilla guardada.");
    return true;
  };
}

/** Text copied from Amino, with its `[BC]` marks. */
export function ImportSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const theme = useTheme(), composer = useComposer();
  const [source, setSource] = useState("");
  const blocks = source.trim() ? importClassic(source) : [];
  const close = () => {
    setSource("");
    onClose();
  };
  return (
    <Sheet
      open={open}
      onClose={close}
      title="Pegar texto de Amino"
      subtitle="Las marcas del principio de cada línea se convierten en formato"
      footer={<Button full disabled={!blocks?.length} onPress={() => blocks && composer.applyDesign(blocks) && close()}>Añadir a la Entrada</Button>}
    >
      <Field label="Texto copiado" placeholder={"[BC]Título\n[I]Una frase en cursiva"} value={source} onChangeText={setSource} multiline autoCorrect={false} />
      <T variant="caption" tone="muted">[B] negrita, [I] cursiva, [U] subrayado, [S] tachado y [C] centrado. Se pueden juntar, como en [BC].</T>
      {blocks === null && <Notice tone="warning">Es demasiado largo para una vez. Pégalo en varias partes de hasta 12.000 caracteres.</Notice>}
      {!!blocks?.length && (
        <View style={{ gap: 8, padding: 14, borderRadius: theme.radius.md, backgroundColor: theme.wash }}>
          {blocks.slice(0, 12).map(({ id, props }) => (
            <T key={id} variant="callout" weight={props.bold ? "semibold" : undefined} align={props.align === "center" ? "center" : undefined} style={{ fontStyle: props.italic ? "italic" : "normal", textDecorationLine: props.underline && props.strike ? "underline line-through" : props.underline ? "underline" : props.strike ? "line-through" : "none" }}>
              {textOf(props.content)}
            </T>
          ))}
          {blocks.length > 12 && <T variant="caption" tone="muted">Y {blocks.length - 12} bloques más.</T>}
        </View>
      )}
    </Sheet>
  );
}
