import { useState } from "react";
import { View } from "react-native";
import { useLocalSearchParams } from "expo-router";
import { useRouter } from "@/hooks/use-router";
import { randomUUID } from "expo-crypto";
import Animated, { FadeIn, FadeOut, LinearTransition } from "react-native-reanimated";
import { identityLimits as max, type MaskSection, type MaskTemplate, type PictureRef, type SocialMask } from "@nhur/domain";
import { pickPicture, pictureProblem } from "@/data/media/pick-picture";
import { useSocialActions, useSocialSelector, useSocialStatus } from "@/features/social/social-context";
import { useIsMember, useOwnerId, useSpace } from "@/data/social/selectors";
import {
  ActionSheet, Button, Card, Chip, ColorPicker, confirm, Empty, Field, FooterBar, IconButton, Picture, Press, routes, Row, Screen, ScreenHeader, Section, Segmented, Sheet, Skeleton, Slider, T, toast, useTheme, useWide,
} from "@/ui";
import { MaskSections } from "./mask-parts";
import { MaskIdentity } from "./mask-screen";
import { builtInTemplates, emptySection, sectionKinds, useOwnTemplates } from "./mask-templates";
import { PicturePickers } from "./picture-pickers";

export function MaskEditScreen() {
  const params = useLocalSearchParams<{ space?: string; id?: string; channel?: string }>();
  const ownerId = useOwnerId();
  const existing = useSocialSelector((s) => (params.id ? s.masks?.find((mask) => mask.id === params.id && mask.ownerId === s.ownerId) : undefined));
  const spaceId = existing?.spaceId ?? params.space ?? "";
  const space = useSpace(spaceId);
  const isMember = useIsMember(spaceId);
  const { ready } = useSocialStatus();
  if (!ready)
    return (
      <Screen title="Editar Máscara" header={<ScreenHeader title="Máscara" />}>
        <Skeleton height={250} radius={20} /><Skeleton height={160} radius={20} />
      </Screen>
    );
  if (!space || !isMember || (params.id && !existing))
    return (
      <Screen title="Editar Máscara" header={<ScreenHeader title="Máscara" />}>
        <Empty
          icon="mask"
          title="No puedes editar esta Máscara"
          body={space && !isMember ? "Únete al Entorno para crear personajes en él." : "No existe o pertenece a otra cuenta."}
          action={{ children: space && !isMember ? "Ver el Entorno" : "Ver la galería", href: space && !isMember ? routes.space(space.id) : routes.masks() }}
        />
      </Screen>
    );
  return <MaskForm key={existing?.id ?? "new"} existing={existing} ownerId={ownerId} spaceId={spaceId} channelId={params.channel} />;
}

const blank = (ownerId: string, spaceId: string): SocialMask => ({
  id: randomUUID(), ownerId, spaceId, name: "", tagline: "", avatar: null, cover: null, color: "#8B5CF6", sections: [], updatedAt: "",
});

/** Drops the rows left completely empty, so they neither block saving nor show on the sheet. */
const tidy = (mask: SocialMask): SocialMask => ({
  ...mask,
  name: mask.name.trim(),
  tagline: mask.tagline.trim(),
  sections: mask.sections.map((section) => ({
    ...section,
    title: section.title.trim(),
    ...(section.fields && { fields: section.fields.filter((field) => field.label.trim() || field.value.trim()) }),
    ...(section.stats && { stats: section.stats.filter((stat) => stat.label.trim()) }),
  })),
});

function MaskForm({ existing, ownerId, spaceId, channelId }: { existing: SocialMask | undefined; ownerId: string; spaceId: string; channelId?: string }) {
  const router = useRouter();
  const wide = useWide(), own = useOwnTemplates();
  const space = useSpace(spaceId)!;
  const { mutate } = useSocialActions();
  const [initial] = useState(() => existing ?? blank(ownerId, spaceId));
  const [mask, setMask] = useState(initial);
  const [view, setView] = useState<"edit" | "preview">("edit");
  const [adding, setAdding] = useState(false);
  const [templating, setTemplating] = useState(false);
  const [saving, setSaving] = useState(false);
  const patch = (change: Partial<SocialMask>) => setMask((current) => ({ ...current, ...change }));
  const patchSection = (id: string, change: Partial<MaskSection>) =>
    setMask((current) => ({ ...current, sections: current.sections.map((section) => (section.id === id ? { ...section, ...change } : section)) }));
  const move = (index: number, step: number) => {
    const sections = [...mask.sections];
    [sections[index], sections[index + step]] = [sections[index + step], sections[index]];
    patch({ sections });
  };
  const room = max.sections - mask.sections.length;
  const fromSpace = space.presentation?.maskTemplates ?? [];
  // A Space made from a pack brings some of the ones of Nhur: each is listed once.
  const fromNhur = builtInTemplates.filter((template) => !fromSpace.some((other) => other.name === template.name));

  const applyTemplate = (template: MaskTemplate) => {
    setTemplating(false);
    const added = template.sections.slice(0, room).map((section) => ({ ...section, id: randomUUID() }));
    patch({ sections: [...mask.sections, ...added] });
    toast.success(`Plantilla «${template.name}» añadida.`);
  };
  const leave = () => (router.canGoBack() ? router.back() : router.replace(routes.masks(spaceId)));
  const back = async () => {
    if (JSON.stringify(mask) !== JSON.stringify(initial)) {
      const accepted = await confirm({ title: "¿Salir sin guardar?", body: "Perderás los cambios de la ficha.", action: "Salir sin guardar", danger: true });
      if (!accepted) return;
    }
    leave();
  };
  const save = async () => {
    setSaving(true);
    const next = { ...tidy(mask), updatedAt: new Date().toISOString() };
    const result = await mutate({ type: "mask_save", mask: next });
    setSaving(false);
    if (!result.ok) return toast.error(result.error.message);
    toast.success(existing ? "Ficha guardada." : `${next.name} ya tiene Máscara.`);
    // It was made to speak: back to the conversation, already wearing it.
    if (channelId) router.dismissTo(routes.chat(channelId, next.id));
    else if (existing) leave();
    else router.replace(routes.mask(next.id));
  };

  return (
    <Screen
      title={existing ? "Editar Máscara" : "Nueva Máscara"}
      spaceId={spaceId}
      theme={{ accent: mask.color }}
      maxWidth={wide ? 860 : 760}
      header={
        <ScreenHeader
          back={false}
          left={<IconButton icon="back" label="Volver" onPress={() => void back()} />}
          title={existing ? "Editar Máscara" : "Nueva Máscara"}
          subtitle={space.name}
        />
      }
      footer={
        <FooterBar>
          <Button full size="lg" icon="check" loading={saving} disabled={!mask.name.trim()} onPress={() => void save()}>Guardar Máscara</Button>
        </FooterBar>
      }
    >
      {view === "preview" && <MaskIdentity mask={mask} />}
      <Segmented label="Modo" value={view} onChange={setView} options={[{ value: "edit", label: "Editar", icon: "edit" }, { value: "preview", label: "Vista previa", icon: "eye" }]} />
      {view === "preview" ? (
        <MaskSections mask={tidy(mask)} />
      ) : (
        <>
          <PicturePickers ownerId={ownerId} place={{ spaceId: mask.spaceId }} name={mask.name || "Máscara"} color={mask.color} avatar={mask.avatar} cover={mask.cover} onAvatar={(avatar) => patch({ avatar })} onCover={(cover) => patch({ cover })} />
          <Card>
            <Field label="Nombre" value={mask.name} onChangeText={(name) => patch({ name })} maxLength={max.name} placeholder="Cómo se llama tu personaje" />
            <Field label="Lema" value={mask.tagline} onChangeText={(tagline) => patch({ tagline })} maxLength={max.tagline} counter placeholder="Una frase que solo diría él o ella" />
          </Card>
          <Section title="Color">
            <Card><ColorPicker label="Color del personaje" value={mask.color} onChange={(color) => patch({ color })} /></Card>
          </Section>
          <Section title="Ficha" action={<Button size="sm" variant="ghost" icon="template" onPress={() => setTemplating(true)}>Plantillas</Button>}>
            {!mask.sections.length && (
              <Empty icon="scroll" title="Ficha en blanco" body="Parte de una plantilla o añade secciones a tu gusto." action={{ children: "Elegir plantilla", icon: "template", onPress: () => setTemplating(true) }} />
            )}
            {mask.sections.map((section, index) => (
              <Animated.View key={section.id} entering={FadeIn} exiting={FadeOut} layout={LinearTransition.springify().damping(24)}>
                <Card>
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 2 }}>
                    <T variant="caption" tone="accent" style={{ flex: 1 }}>{sectionKinds.find((item) => item.kind === section.kind)!.label}</T>
                    <IconButton size="sm" icon="chevronUp" label={`Subir ${section.title}`} disabled={!index} onPress={() => move(index, -1)} />
                    <IconButton size="sm" icon="chevronDown" label={`Bajar ${section.title}`} disabled={index === mask.sections.length - 1} onPress={() => move(index, 1)} />
                    <IconButton size="sm" icon="trash" label={`Quitar ${section.title}`} onPress={() => patch({ sections: mask.sections.filter((item) => item.id !== section.id) })} />
                  </View>
                  <Field accessibilityLabel="Título de la sección" placeholder="Título de la sección" value={section.title} onChangeText={(title) => patchSection(section.id, { title })} maxLength={max.sectionTitle} />
                  <SectionEditor section={section} ownerId={ownerId} spaceId={mask.spaceId} onChange={(change) => patchSection(section.id, change)} />
                </Card>
              </Animated.View>
            ))}
            {room > 0 && <Button full variant="glass" icon="plus" onPress={() => setAdding(true)}>Añadir sección</Button>}
          </Section>
        </>
      )}
      <ActionSheet
        open={adding}
        onClose={() => setAdding(false)}
        title="Nueva sección"
        actions={sectionKinds.map((item) => ({
          label: item.label,
          hint: item.hint,
          icon: item.icon,
          onPress: () => patch({ sections: [...mask.sections, { ...emptySection(item.kind, item.label), id: randomUUID() }] }),
        }))}
      />
      <Sheet open={templating} onClose={() => setTemplating(false)} title="Plantillas" subtitle="Sus secciones se añaden a tu ficha." size="tall">
        {fromSpace.length > 0 && <T variant="caption" tone="muted">De {space.name}</T>}
        {fromSpace.map((template) => (
          <Row key={template.id} title={template.name} subtitle={template.description} icon="spaces" disabled={!room} onPress={() => applyTemplate(template)} />
        ))}
        {own.length > 0 && <T variant="caption" tone="muted">Tuyas</T>}
        {own.map((template) => (
          <Row key={template.id} title={template.name} subtitle={template.description} icon="bookmark" disabled={!room} onPress={() => applyTemplate(template)} />
        ))}
        {fromNhur.length > 0 && <T variant="caption" tone="muted">De Nhur</T>}
        {fromNhur.map((template) => (
          <Row key={template.id} title={template.name} subtitle={template.description} icon="template" disabled={!room} onPress={() => applyTemplate(template)} />
        ))}
      </Sheet>
    </Screen>
  );
}

const replace = <V,>(list: V[], index: number, value: V) => list.map((item, position) => (position === index ? value : item));
const without = <V,>(list: V[], index: number) => list.filter((_, position) => position !== index);

function SectionEditor({ section, ownerId, spaceId, onChange }: { section: MaskSection; ownerId: string; spaceId: string; onChange: (change: Partial<MaskSection>) => void }) {
  const theme = useTheme();
  const [tag, setTag] = useState("");
  if (section.kind === "text")
    return <Field accessibilityLabel={section.title} value={section.text} onChangeText={(text) => onChange({ text })} multiline maxLength={max.sectionText} counter placeholder="Escribe aquí" />;
  if (section.kind === "fields") {
    const fields = section.fields ?? [];
    return (
      <>
        {fields.map((field, index) => (
          <View key={index} style={{ flexDirection: "row", gap: 8, alignItems: "center" }}>
            <Field accessibilityLabel={`Campo ${index + 1}`} placeholder="Campo" value={field.label} onChangeText={(label) => onChange({ fields: replace(fields, index, { ...field, label }) })} maxLength={max.linkLabel} style={{ flex: 2 }} />
            <Field accessibilityLabel={field.label || `Valor ${index + 1}`} placeholder="Valor" value={field.value} onChangeText={(value) => onChange({ fields: replace(fields, index, { ...field, value }) })} maxLength={max.fieldValue} style={{ flex: 3 }} />
            <IconButton size="sm" icon="close" label="Quitar campo" onPress={() => onChange({ fields: without(fields, index) })} />
          </View>
        ))}
        {fields.length < max.fields && <Button size="sm" variant="ghost" icon="plus" onPress={() => onChange({ fields: [...fields, { label: "", value: "" }] })}>Añadir campo</Button>}
      </>
    );
  }
  if (section.kind === "stats") {
    const stats = section.stats ?? [];
    return (
      <>
        {stats.map((stat, index) => (
          <View key={index} style={{ gap: 6 }}>
            <View style={{ flexDirection: "row", gap: 8, alignItems: "center" }}>
              <Field accessibilityLabel={`Estadística ${index + 1}`} placeholder="Estadística" value={stat.label} onChangeText={(label) => onChange({ stats: replace(stats, index, { ...stat, label }) })} maxLength={max.linkLabel} style={{ flex: 1 }} />
              <IconButton size="sm" icon="close" label="Quitar estadística" onPress={() => onChange({ stats: without(stats, index) })} />
            </View>
            <Slider label={stat.label || "Valor"} value={stat.value} min={0} max={stat.max} step={1} format={(value) => `${value} / ${stat.max}`} onChange={(value) => onChange({ stats: replace(stats, index, { ...stat, value }) })} />
          </View>
        ))}
        {stats.length < max.stats && <Button size="sm" variant="ghost" icon="plus" onPress={() => onChange({ stats: [...stats, { label: "", value: 50, max: 100 }] })}>Añadir estadística</Button>}
      </>
    );
  }
  if (section.kind === "tags") {
    const tags = section.tags ?? [];
    const add = () => {
      const next = tag.trim();
      if (next && !tags.includes(next) && tags.length < max.tags) onChange({ tags: [...tags, next] });
      setTag("");
    };
    return (
      <>
        {tags.length > 0 && (
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
            {tags.map((item, index) => <Chip key={item} onRemove={() => onChange({ tags: without(tags, index) })}>{item}</Chip>)}
          </View>
        )}
        <Field
          accessibilityLabel="Nueva etiqueta"
          placeholder="Nueva etiqueta"
          value={tag}
          onChangeText={setTag}
          maxLength={max.tag}
          onSubmitEditing={add}
          submitBehavior="submit"
          right={<IconButton size="sm" icon="plus" label="Añadir etiqueta" disabled={!tag.trim()} onPress={add} />}
        />
      </>
    );
  }
  const images = section.images ?? [];
  const addImage = async () => {
    const picture: PictureRef | null = await pickPicture(ownerId, undefined, { spaceId }).catch((reason: unknown) => {
      toast.error(pictureProblem(reason));
      return null;
    });
    if (picture) onChange({ images: [...images, picture] });
  };
  const tile = { width: 92, height: 92, borderRadius: theme.radius.md } as const;
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
      {images.map((image, index) => (
        <View key={index} style={tile}>
          <Picture source={image} style={{ flex: 1, borderRadius: theme.radius.md }} />
          <IconButton size="sm" variant="glass" icon="close" label="Quitar imagen" onPress={() => onChange({ images: without(images, index) })} style={{ position: "absolute", top: 2, right: 2 }} />
        </View>
      ))}
      {images.length < max.images && (
        <Press label="Añadir imagen" onPress={() => void addImage()} style={[tile, { alignItems: "center", justifyContent: "center", borderWidth: 1, borderStyle: "dashed", borderColor: theme.lineStrong, backgroundColor: theme.wash }]}>
          <T variant="title" tone="accent">+</T>
        </Press>
      )}
    </View>
  );
}
