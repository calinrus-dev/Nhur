import { useState } from "react";
import { View } from "react-native";
import { randomUUID } from "expo-crypto";
import {
  canReadEntry, communityTemplates, homeSectionNames, levelThresholds, repeatableSections, spaceLimits,
  type HomeSection, type HomeSectionKind, type SocialSpace,
} from "@nhur/domain";
import { useOwnerId } from "@/data/social/selectors";
import { pickPicture, pictureProblem } from "@/data/media/pick-picture";
import { useSocialSelector } from "@/features/social/social-context";
import { Button, Chip, Empty, Field, Glass, Icon, IconButton, Notice, Picture, Row, SearchField, Segmented, Sheet, Switch, T, toast, useTheme, type IconName } from "@/ui";
import { PictureField } from "./fields";
import { sectionIcons } from "./home-sections";
import { moved, SortableList } from "./sortable";
import { iconOr, plain } from "./space-bits";

const descriptions: Record<HomeSectionKind, string> = {
  announcement: "Un mensaje bien visible, con imagen si quieres", featured: "Las Entradas que eliges tú", latest: "Lo más reciente, solo",
  channels: "El último Canal, lo que está sin leer y quién habla", wiki: "Categorías y páginas nuevas", members: "Quién está conectado", checkin: "Visita diaria, racha y nivel",
  links: "Direcciones importantes", text: "Un texto libre", gallery: "Tus imágenes",
};
const kinds = Object.keys(descriptions) as HomeSectionKind[];
const ROW = 74;

export function HomePanel({ space, home, onChange }: { space: SocialSpace; home: HomeSection[]; onChange: (home: HomeSection[], key: string) => void }) {
  const [adding, setAdding] = useState(false), [editing, setEditing] = useState<string | null>(null);
  const current = home.find((section) => section.id === editing);
  const patch = (id: string, change: Partial<HomeSection>, key = "edit") =>
    onChange(home.map((section) => (section.id === id ? { ...section, ...change } : section)), `home:${id}:${key}`);
  const available = kinds.filter((kind) => repeatableSections.includes(kind) || !home.some((section) => section.kind === kind));
  const add = (kind: HomeSectionKind) => {
    const id = randomUUID();
    onChange([...home, { id, kind }], `home:add:${id}`);
    setAdding(false);
    if (repeatableSections.includes(kind)) setEditing(id);
  };
  const nameOf = (section: HomeSection) => section.title?.trim() || homeSectionNames[section.kind];
  return (
    <>
      <T variant="caption" tone="muted">Quien ya es miembro ve primero Canales y Visita diaria. Lo demás sigue tu orden.</T>
      {home.length ? (
        <SortableList items={home} rowHeight={ROW} nameOf={nameOf} onMove={(from, to) => onChange(moved(home, from, to), `home:move:${Date.now()}`)}>
          {(section, handle) => (
            <Glass solid style={{ height: ROW - 10, flexDirection: "row", alignItems: "center", paddingRight: 4, opacity: section.hidden ? 0.6 : 1 }}>
              {handle}
              <View style={{ flex: 1, minWidth: 0 }}>
                <Row icon={sectionIcons[section.kind]} title={nameOf(section)} subtitle={section.hidden ? "Oculta" : nameOf(section) === homeSectionNames[section.kind] ? undefined : homeSectionNames[section.kind]} right={null} onPress={() => setEditing(section.id)} />
              </View>
              <IconButton icon={section.hidden ? "eyeOff" : "eye"} label={section.hidden ? `Mostrar ${nameOf(section)}` : `Ocultar ${nameOf(section)}`} onPress={() => patch(section.id, { hidden: !section.hidden }, `hidden:${Date.now()}`)} />
            </Glass>
          )}
        </SortableList>
      ) : (
        <Empty icon="layout" title="Inicio está vacío" body="Añade la primera sección." />
      )}
      {home.length < spaceLimits.sections && <Button full variant="glass" icon="plus" onPress={() => setAdding(true)}>Añadir sección</Button>}
      <Sheet open={adding} onClose={() => setAdding(false)} title="Añadir a Inicio">
        <View style={{ marginHorizontal: -8 }}>
          {available.map((kind) => <Row key={kind} icon={sectionIcons[kind]} title={homeSectionNames[kind]} subtitle={descriptions[kind]} right={<Icon name="plus" size={18} />} onPress={() => add(kind)} />)}
        </View>
      </Sheet>
      <Sheet open={!!current} onClose={() => setEditing(null)} title={current && homeSectionNames[current.kind]} subtitle={current && descriptions[current.kind]} size="tall" footer={<Button full onPress={() => setEditing(null)}>Listo</Button>}>
        {current && (
          <>
            <SectionEditor key={current.id} space={space} section={current} onChange={(change, key) => patch(current.id, change, key)} />
            <Button variant="danger" icon="trash" onPress={() => { setEditing(null); onChange(home.filter((section) => section !== current), `home:remove:${current.id}`); }}>Quitar de Inicio</Button>
          </>
        )}
      </Sheet>
    </>
  );
}

const layoutNames = { carousel: "Carrusel", grid: "Cuadrícula", list: "Lista", banner: "Grande" } as const;
type Layout = keyof typeof layoutNames;
const layoutsOf: Partial<Record<HomeSectionKind, readonly Layout[]>> = {
  featured: ["carousel", "banner", "grid", "list"], latest: ["list", "grid", "carousel"], gallery: ["carousel", "grid", "list"],
};
interface EditorProps { section: HomeSection; onChange: (change: Partial<HomeSection>, key: string) => void }
function SectionEditor({ space, section, onChange }: EditorProps & { space: SocialSpace }) {
  const layouts = layoutsOf[section.kind];
  return (
    <>
      {section.kind === "checkin" ? (
        <Notice>Enseña a cada persona su racha, su semana y el botón de fichar. No necesita ajustes.</Notice>
      ) : <Field label="Título" value={section.title ?? ""} placeholder={homeSectionNames[section.kind]} maxLength={spaceLimits.sectionTitle} onChangeText={(title) => onChange({ title }, "title")} />}
      {(section.kind === "announcement" || section.kind === "text") && (
        <Field label="Texto" value={section.text ?? ""} multiline counter maxLength={spaceLimits.sectionText} onChangeText={(text) => onChange({ text }, "text")} />
      )}
      {section.kind === "announcement" && <PictureField spaceId={space.id} label="Imagen" value={section.image ?? null} none="Sin imagen" aspect={[16, 9]} onChange={(image) => onChange({ image }, "image")} />}
      {layouts && (
        <>
          <T variant="label" tone="muted">Cómo se ve</T>
          <Segmented label="Cómo se ve" options={layouts.map((value) => ({ value, label: layoutNames[value] }))} value={section.layout ?? layouts[0]} onChange={(layout) => onChange({ layout }, "layout")} />
        </>
      )}
      {section.kind === "featured" && <EntryPicker space={space} section={section} onChange={onChange} />}
      {section.kind === "links" && <LinksEditor section={section} onChange={onChange} />}
      {section.kind === "gallery" && <ImagesEditor space={space} section={section} onChange={onChange} />}
    </>
  );
}

function EntryPicker({ space, section, onChange }: EditorProps & { space: SocialSpace }) {
  const [query, setQuery] = useState("");
  const chosen = section.entryIds ?? [];
  const entries = useSocialSelector((s) =>
    s.entries
      .filter((entry) => entry.spaceId === space.id && entry.kind !== "template" && canReadEntry(s, entry))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
  );
  if (!entries.length) return <Notice>Cuando haya Entradas en este Entorno podrás destacarlas aquí.</Notice>;
  const found = entries.filter((entry) => plain(entry.title).includes(plain(query))).slice(0, 30);
  const toggle = (id: string) => {
    if (!chosen.includes(id) && chosen.length >= spaceLimits.entries) return toast.info("Puedes destacar hasta 24 Entradas.");
    onChange({ entryIds: chosen.includes(id) ? chosen.filter((item) => item !== id) : [...chosen, id] }, `entry:${id}`);
  };
  return (
    <View style={{ gap: 8 }}>
      <T variant="label" tone="muted">{`Entradas elegidas: ${chosen.length}`}</T>
      {entries.length > 8 && <SearchField value={query} onChangeText={setQuery} placeholder="Buscar Entrada" />}
      <View style={{ marginHorizontal: -8 }}>
        {found.map((entry) => (
          <Row key={entry.id} title={entry.title} subtitle={entry.authorName} selected={chosen.includes(entry.id)} left={<Icon name={chosen.includes(entry.id) ? "squareCheck" : "square"} size={21} />} right={null} onPress={() => toggle(entry.id)} />
        ))}
      </View>
    </View>
  );
}

const linkIcons: IconName[] = ["link", "global", "book", "music", "video", "gamepad", "store", "calendar", "heart", "star"];
function LinksEditor({ section, onChange }: EditorProps) {
  const links = section.links ?? [];
  const patch = (index: number, change: Partial<(typeof links)[number]>, key: string) =>
    onChange({ links: links.map((link, at) => (at === index ? { ...link, ...change } : link)) }, `link:${index}:${key}`);
  return (
    <>
      {links.map((link, index) => (
        <View key={index} style={{ gap: 10 }}>
          <View style={{ flexDirection: "row", alignItems: "center" }}>
            <T variant="label" tone="muted" style={{ flex: 1 }}>{`Enlace ${index + 1}`}</T>
            <IconButton icon="trash" size="sm" label={`Quitar el enlace ${index + 1}`} onPress={() => onChange({ links: links.filter((_, at) => at !== index) }, `link:remove:${Date.now()}`)} />
          </View>
          <Field accessibilityLabel="Nombre del enlace" placeholder="Nombre" value={link.label} maxLength={spaceLimits.linkLabel} onChangeText={(label) => patch(index, { label }, "label")} />
          <Field
            accessibilityLabel="Dirección del enlace"
            placeholder="https://…"
            value={link.url}
            maxLength={2048}
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="url"
            onChangeText={(url) => patch(index, { url: url.trim() }, "url")}
            onBlur={() => link.url && !/^[a-z]+:/i.test(link.url) && patch(index, { url: `https://${link.url}` }, "url")}
          />
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 4 }}>
            {linkIcons.map((icon) => <IconButton key={icon} icon={icon} label={`Icono ${icon}`} selected={iconOr(link.icon, "link") === icon} onPress={() => patch(index, { icon }, "icon")} />)}
          </View>
        </View>
      ))}
      {links.length < spaceLimits.links && <Button variant="glass" size="sm" icon="plus" onPress={() => onChange({ links: [...links, { label: "", url: "" }] }, `link:add:${Date.now()}`)}>Añadir enlace</Button>}
    </>
  );
}
function ImagesEditor({ space, section, onChange }: EditorProps & { space: SocialSpace }) {
  const theme = useTheme(), ownerId = useOwnerId(), images = section.images ?? [];
  const add = async () => {
    try {
      const picture = await pickPicture(ownerId, undefined, { spaceId: space.id });
      if (picture) onChange({ images: [...images, picture] }, `image:add:${Date.now()}`);
    } catch (reason) {
      toast.error(pictureProblem(reason));
    }
  };
  return (
    <>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
        {images.map((image, index) => (
          <View key={image + index} style={{ width: "30%", aspectRatio: 1, borderRadius: theme.radius.md, overflow: "hidden" }}>
            <Picture source={image} label={`Imagen ${index + 1}`} style={{ flex: 1 }} />
            <IconButton icon="close" size="sm" variant="glass" label={`Quitar la imagen ${index + 1}`} style={{ position: "absolute", top: 4, right: 4 }} onPress={() => onChange({ images: images.filter((_, at) => at !== index) }, `image:remove:${Date.now()}`)} />
          </View>
        ))}
      </View>
      {images.length < spaceLimits.images && <Button variant="glass" size="sm" icon="image" onPress={() => void add()}>Añadir imagen</Button>}
    </>
  );
}

const suggestions = communityTemplates.filter((template) => template.levels.length > 0);
export function LevelsPanel({ levels, onChange }: { levels: { enabled: boolean; names: string[] }; onChange: (levels: { enabled: boolean; names: string[] }, key: string) => void }) {
  const theme = useTheme(), { enabled, names } = levels;
  const rename = (next: string[], key: string) => onChange({ enabled, names: next }, key);
  return (
    <>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 14 }}>
        <View style={{ flex: 1, gap: 2 }}>
          <T variant="subheading">Niveles</T>
          <T variant="caption" tone="muted">Cada persona sube al participar y al volver cada día.</T>
        </View>
        <Switch label="Usar niveles" value={enabled} onChange={(on) => onChange({ enabled: on, names }, `levels:${on}`)} />
      </View>
      {enabled && (
        <>
          <T variant="label" tone="muted">Empieza con una colección</T>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
            {suggestions.map((template) => <Chip key={template.id} icon={iconOr(template.icon, "star")} onPress={() => rename(template.levels, `levels:${template.id}`)}>{template.name}</Chip>)}
            {names.length > 0 && <Chip icon="undo" onPress={() => rename([], "levels:none")}>Nombres de Nhur</Chip>}
          </View>
          {names.map((name, index) => (
            <View key={index} style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
              <View style={{ width: 52, alignItems: "center" }}>
                <T variant="subheading" color={theme.accentInk}>{index + 1}</T>
                <T variant="micro" tone="faint">{levelThresholds[index].toLocaleString("es-ES")}</T>
              </View>
              <Field accessibilityLabel={`Nombre del nivel ${index + 1}`} value={name} placeholder="Nombre del nivel" maxLength={spaceLimits.levelName} style={{ flex: 1 }} onChangeText={(text) => rename(names.map((item, at) => (at === index ? text : item)), `level:${index}`)} />
              <IconButton icon="close" size="sm" label={`Quitar el nivel ${index + 1}`} onPress={() => rename(names.filter((_, at) => at !== index), `level:remove:${Date.now()}`)} />
            </View>
          ))}
          {names.length > 0 && names.length < levelThresholds.length && <T variant="caption" tone="faint">{`Hay ${levelThresholds.length} niveles. A partir del ${names.length} se repite el último nombre.`}</T>}
          {names.length < levelThresholds.length && <Button variant="glass" size="sm" icon="plus" onPress={() => rename([...names, ""], `level:add:${names.length}`)}>{names.length ? "Añadir nivel" : "Escribir los míos"}</Button>}
        </>
      )}
    </>
  );
}
