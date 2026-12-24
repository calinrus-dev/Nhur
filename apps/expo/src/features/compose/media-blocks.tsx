import { useState, type ReactNode } from "react";
import { View } from "react-native";
import { isContentRating, isPictureRef, type Block, type PictureRef } from "@nhur/domain";
import { CAPTION_LIMIT, GALLERY_LIMIT, galleryImages, galleryView, isStoredFile, videoEmbed, type GalleryImage, type GalleryView } from "@nhur/blocks";
import { AudioCard, FileCard } from "@/blocks/renderer/file-card";
import { galleryPictures } from "@/blocks/renderer/pictures";
import { VideoEmbed } from "@/blocks/renderer/video-embed";
import { Compare } from "@/blocks/renderer/widgets";
import { useOwnerId } from "@/data/social/selectors";
import { VoiceRecorder } from "@/features/chat/voice";
import type { FileType } from "@/features/library/files";
import { keepFile, withFiles } from "@/features/library/files";
import { FilePicker, useUpload } from "@/features/library/picker";
import { RatingBadge, RatingField } from "@/features/safety";
import { useAreaReady } from "@/features/social/areas";
import { useSocialActions } from "@/features/social/social-context";
import { Button, Chip, Field, Icon, IconButton, Picture, Press, Slider, T, toast, useTheme, useWide, type FieldProps, type IconName } from "@/ui";
import { BlockOptions } from "./block-options";
import { useCompose, useComposer } from "./composer";
import { fullAddress, isAddress, textOf } from "./document";
import { PageInput } from "./page-input";
import { pickPictures, reason } from "./pictures";
import { SortableGrid } from "./sortable-grid";
import { usePlainText } from "./written-blocks";

/** Boxed field of a block. The cursor can be sent to it and touching it makes the block active. */
export function BlockField({ field, block, ...props }: Omit<FieldProps, "ref" | "onFocus"> & { field: string; block: string }) {
  const composer = useComposer();
  return <Field {...props} ref={(node) => composer.register(field, node)} onFocus={() => composer.enterField(block, null)} />;
}
/** Opens the gallery of the device and tells what happened if it fails. */
export function usePicker() {
  const ownerId = useOwnerId();
  const [busy, setBusy] = useState(false);
  const pick = async (limit: number): Promise<PictureRef[]> => {
    setBusy(true);
    try {
      return await pickPictures(ownerId, limit);
    } catch (error) {
      toast.error(reason(error));
      return [];
    } finally {
      setBusy(false);
    }
  };
  return { pick, busy };
}
/** Invitation to choose something. The whole surface is the button. */
export function DropArea({ icon, title, body, busy, onPress, children }: { icon: IconName; title: string; body: string; busy?: boolean; onPress: () => void; /** Other ways of getting it. */ children?: ReactNode }) {
  const theme = useTheme();
  return (
    <View style={{ borderRadius: theme.radius.md, borderCurve: "continuous", backgroundColor: theme.fill, overflow: "hidden" }}>
      <Press label={`${title}. ${body}`} busy={busy} disabled={busy} pressScale={0.99} onPress={onPress} style={{ minHeight: 64, flexDirection: "row", alignItems: "center", gap: 13, paddingHorizontal: 14, paddingVertical: 10 }}>
        <Icon name={icon} size={24} color={theme.accentInk} />
        <View style={{ flex: 1, gap: 1 }}>
          <T variant="label" weight="semibold">{busy ? "Abriendo…" : title}</T>
          <T variant="caption" tone="muted">{body}</T>
        </View>
      </Press>
      {!!children && <View style={{ flexDirection: "row", flexWrap: "wrap", paddingHorizontal: 6, paddingBottom: 6 }}>{children}</View>}
    </View>
  );
}
/** Address written by hand, checked before it is used. */
function AddressField({ id, label, onUse }: { id: string; label: string; onUse: (url: string) => void }) {
  const [address, setAddress] = useState(""), url = fullAddress(address), ready = isAddress(url);
  return (
    <BlockField
      block={id}
      field={`${id}:address`}
      accessibilityLabel={label}
      icon="link"
      placeholder="https://…"
      autoFocus
      autoCapitalize="none"
      autoCorrect={false}
      inputMode="url"
      maxLength={500}
      value={address}
      error={address && !ready ? "Tiene que ser una dirección https." : undefined}
      onChangeText={setAddress}
      onSubmitEditing={() => ready && onUse(url)}
      right={<Button size="sm" disabled={!ready} onPress={() => onUse(url)}>Usar</Button>}
      style={{ flex: 1, padding: 6 }}
    />
  );
}
/** The other two places a file can come from: the library and an address. */
function OtherSources({ block, type, onAddress, children }: { block: Block; type: FileType; onAddress: (url: string) => void; children?: ReactNode }) {
  const composer = useComposer(), { id } = block;
  const [browsing, setBrowsing] = useState(false), [writing, setWriting] = useState(false);
  return (
    <>
      {writing ? <AddressField id={id} label="Dirección" onUse={onAddress} /> : (
        <>
          <Button size="sm" variant="ghost" icon="books" onPress={() => { composer.enterField(id, null); setBrowsing(true); }}>Tu biblioteca</Button>
          <Button size="sm" variant="ghost" icon="link" onPress={() => setWriting(true)}>Dirección</Button>
          {children}
        </>
      )}
      <FilePicker open={browsing} type={type} onClose={() => setBrowsing(false)} onPick={([picked]) => composer.patch(id, picked.props)} />
    </>
  );
}

const ratios = [{ value: 1.7778, label: "Panorámica" }, { value: 1.5, label: "Horizontal" }, { value: 1, label: "Cuadrada" }, { value: 0.75, label: "Vertical" }];
export function ImageBlock({ block }: { block: Block }) {
  const theme = useTheme(), composer = useComposer(), plain = usePlainText(14), { pick, busy } = usePicker();
  const { id, props } = block, url = textOf(props.url);
  const [tuning, setTuning] = useState(false), [rating, setRating] = useState(false), active = useCompose((s) => s.active === id);
  const mark = isContentRating(props.rating) ? props.rating : undefined, canRate = useAreaReady("age");
  const choose = async () => {
    const [picture] = await pick(1);
    if (picture) composer.patch(id, { url: picture, size: undefined, mime: undefined });
  };
  if (!url)
    return (
      <DropArea icon="image" title="Elegir una imagen" body="De tu galería, hasta 10 MB" busy={busy} onPress={() => void choose()}>
        <OtherSources block={block} type="image" onAddress={(address) => composer.patch(id, { url: address })} />
      </DropArea>
    );
  const width = Number(props.width ?? 100), ratio = Number(props.ratio ?? 1.5), cover = props.fit === "cover";
  return (
    <View style={{ gap: 8 }}>
      <View style={{ width: `${width}%`, alignSelf: "center", gap: 6 }}>
        <Press label="Imagen" hint="Muestra sus ajustes" pressScale={0.99} onPress={() => composer.enterField(id, null)} style={{ borderRadius: theme.radius.md, borderCurve: "continuous", overflow: "hidden" }}>
          <Picture source={url} fit={cover ? "cover" : "contain"} label={textOf(props.alt) || "Imagen sin describir"} style={{ width: "100%", aspectRatio: ratio }} />
          <Marked rating={mark} />
        </Press>
        <PageInput
          field={`${id}:caption`}
          block={id}
          label="Pie de la imagen"
          placeholder={active ? "Pie de imagen" : undefined}
          value={textOf(props.caption)}
          maxLength={500}
          textStyle={{ ...plain, color: theme.inkMuted, textAlign: "center" }}
          onChangeText={(caption) => composer.patch(id, { caption }, `caption:${id}`)}
          onEnter={() => composer.continueBelow(id)}
        />
      </View>
      <BlockOptions id={id}>
        <Chip icon="refresh" onPress={() => void choose()}>Cambiar</Chip>
        <Chip icon={cover ? "maximize" : "minimize"} onPress={() => composer.patch(id, { fit: cover ? "contain" : "cover" })}>{cover ? "Llena el hueco" : "Se ve entera"}</Chip>
        {canRate && <Chip icon="shield" selected={rating || !!mark} onPress={() => setRating(!rating)}>Aviso</Chip>}
        <Chip icon="sliders" selected={tuning} onPress={() => setTuning(!tuning)}>Tamaño y descripción</Chip>
        {ratios.map((item) => <Chip key={item.value} selected={ratio === item.value} onPress={() => composer.patch(id, { ratio: item.value })}>{item.label}</Chip>)}
      </BlockOptions>
      {active && rating && <RatingField open title="Aviso de esta imagen" value={mark} onChange={(next) => composer.patch(id, { rating: next })} />}
      {active && tuning && (
        <View style={{ gap: 12 }}>
          <Slider label="Ancho" min={25} max={100} step={5} value={width} format={(value) => `${value} %`} onChange={(value) => composer.patch(id, { width: value }, `width:${id}`)} />
          <BlockField block={id} field={`${id}:alt`} label="Descripción" hint="Para quien no puede ver la imagen." value={textOf(props.alt)} maxLength={500} onChangeText={(alt) => composer.patch(id, { alt }, `alt:${id}`)} />
        </View>
      )}
    </View>
  );
}

/** Reminds its author that readers will find it covered. */
function Marked({ rating }: { rating: Parameters<typeof RatingBadge>[0]["rating"] }) {
  return <View pointerEvents="none" style={{ position: "absolute", top: 6, right: 6 }}><RatingBadge rating={rating} short style={{ backgroundColor: "rgba(0, 0, 0, 0.7)" }} /></View>;
}
const views: { value: GalleryView; label: string; icon: IconName }[] = [
  { value: "mosaic", label: "Mosaico", icon: "grid" }, { value: "carousel", label: "Carrusel", icon: "gallery" }, { value: "compare", label: "Comparar dos", icon: "columns" },
];
export function GalleryBlock({ block }: { block: Block }) {
  const theme = useTheme(), composer = useComposer(), wide = useWide(), { pick, busy } = usePicker();
  const images = galleryImages(block), { id } = block, view = galleryView(block), pictures = galleryPictures(block);
  const [picked, setPicked] = useState<PictureRef | null>(null), [browsing, setBrowsing] = useState(false);
  const at = images.findIndex((image) => image.source === picked), current = images[at];
  const save = (next: GalleryImage[], tag?: string) => composer.patch(id, { images: next }, tag);
  const room = GALLERY_LIMIT - images.length;
  const put = (sources: PictureRef[]) =>
    // The picker takes a while: what is there now counts, not what was there before.
    sources.length && composer.change(id, (now) => ({ ...now, props: { ...now.props, images: [...galleryImages(now), ...sources.map((source) => ({ source }))].filter((image, index, all) => all.findIndex((other) => other.source === image.source) === index).slice(0, GALLERY_LIMIT) } }));
  const add = async () => put(await pick(room));
  const move = (from: number, to: number) => {
    const next = [...images];
    next.splice(to, 0, ...next.splice(from, 1));
    save(next);
  };
  const library = <FilePicker open={browsing} type="image" onClose={() => setBrowsing(false)} onPick={(blocks) => put(blocks.map((item) => textOf(item.props.url)))} />;
  if (!images.length)
    return (
      <DropArea icon="images" title="Elegir imágenes" body={`Hasta ${GALLERY_LIMIT}. Después puedes ordenarlas y ponerles pie.`} busy={busy} onPress={() => void add()}>
        <Button size="sm" variant="ghost" icon="books" onPress={() => setBrowsing(true)}>Tu biblioteca</Button>
        {library}
      </DropArea>
    );
  return (
    <View style={{ gap: 10 }}>
      {view === "compare" && images.length > 1 && <Compare before={pictures[0]} after={pictures[1]} />}
      <SortableGrid
        items={images}
        keyOf={(image) => image.source}
        columns={wide ? 5 : 3}
        onMove={move}
        tail={room > 0 && (
          <Press label="Añadir más imágenes" busy={busy} disabled={busy} onPress={() => void add()} style={{ flex: 1, alignItems: "center", justifyContent: "center", gap: 4, borderRadius: theme.radius.md, backgroundColor: theme.fill }}>
            <Icon name="plus" size={24} color={theme.accentInk} />
            <T variant="caption" tone="muted">{images.length} de {GALLERY_LIMIT}</T>
          </Press>
        )}
      >
        {(image, index) => (
          <Press
            label={`Imagen ${index + 1} de ${images.length}${image.caption ? `: ${image.caption}` : ""}`}
            hint="Muestra su pie y sus acciones. Mantén pulsado para moverla."
            selected={index === at}
            haptic="select"
            onPress={() => {
              composer.enterField(id, null);
              setPicked(index === at ? null : image.source);
            }}
            style={{ flex: 1, borderRadius: theme.radius.md, borderCurve: "continuous", overflow: "hidden", opacity: at >= 0 && index !== at ? 0.5 : 1 }}
          >
            <Picture source={image.source} style={{ flex: 1 }} />
            <Marked rating={image.rating} />
            {!!image.caption && (
              <View style={{ position: "absolute", left: 6, bottom: 6, width: 24, height: 24, borderRadius: 12, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(0, 0, 0, 0.6)" }}>
                <Icon name="type" size={13} color="#FFFFFF" />
              </View>
            )}
          </Press>
        )}
      </SortableGrid>
      <BlockOptions id={id} label="Cómo se ve la galería">
        {views.map((item) => <Chip key={item.value} icon={item.icon} selected={view === item.value} onPress={() => composer.patch(id, { view: item.value === "mosaic" ? undefined : item.value })}>{item.label}</Chip>)}
        <Chip icon="books" onPress={() => setBrowsing(true)}>Tu biblioteca</Chip>
      </BlockOptions>
      {view === "compare" && images.length !== 2 && <T variant="caption" tone="muted">{images.length < 2 ? "Añade otra imagen para compararlas." : "Se comparan las dos primeras. Arrástralas para cambiarlas."}</T>}
      {current && (
        <View style={{ flexDirection: "row", alignItems: "flex-end", gap: 2 }}>
          <BlockField
            block={id}
            field={`${id}:caption`}
            label={`Pie de la imagen ${at + 1}`}
            placeholder="Qué se ve aquí"
            value={current.caption ?? ""}
            maxLength={CAPTION_LIMIT}
            onChangeText={(caption) => save(images.map((image, index) => (index === at ? { ...image, caption } : image)), `caption:${id}:${current.source}`)}
            style={{ flex: 1 }}
          />
          <IconButton icon="back" label="Mover antes" disabled={!at} onPress={() => move(at, at - 1)} />
          <IconButton icon="forward" label="Mover después" disabled={at === images.length - 1} onPress={() => move(at, at + 1)} />
          <IconButton icon="trash" label="Quitar imagen" color={theme.danger} onPress={() => { setPicked(null); save(images.filter((_, index) => index !== at)); }} />
        </View>
      )}
      {current && <RatingField key={current.source} title={`Aviso de la imagen ${at + 1}`} value={current.rating} onChange={(next) => save(images.map((image, index) => (index === at ? { ...image, rating: next } : image)))} />}
      {library}
    </View>
  );
}

export function VideoBlock({ block }: { block: Block }) {
  const composer = useComposer(), { id } = block, url = textOf(block.props.url), active = useCompose((s) => s.active === id);
  const ready = !!videoEmbed(fullAddress(url));
  return (
    <View style={{ gap: 10 }}>
      {ready && <VideoEmbed url={fullAddress(url)} />}
      {(!ready || active) && (
        <BlockField
          block={id}
          field={`${id}:url`}
          accessibilityLabel="Dirección del vídeo"
          icon="play"
          placeholder="Pega un vídeo de YouTube o Vimeo"
          autoCapitalize="none"
          autoCorrect={false}
          inputMode="url"
          maxLength={2048}
          value={url}
          onChangeText={(next) => composer.patch(id, { url: next.trim() }, `url:${id}`)}
        />
      )}
      {ready && !active && <Button size="sm" variant="ghost" icon="edit" onPress={() => composer.enterField(id, null)}>Cambiar el vídeo</Button>}
    </View>
  );
}

const hostOf = (url: string) => new URL(url).hostname.replace(/^www\./, "");
/** Written directly on the card that will be read. */
export function LinkBlock({ block }: { block: Block }) {
  const theme = useTheme(), composer = useComposer(), title = usePlainText(16, "semibold"), small = usePlainText(14), { pick, busy } = usePicker();
  const { id, props } = block, active = useCompose((s) => s.active === id);
  const url = fullAddress(textOf(props.url)), ready = isAddress(url), picture = isPictureRef(props.picture) ? props.picture : null;
  return (
    <View style={{ gap: 8 }}>
      <View style={{ borderRadius: theme.radius.md, borderCurve: "continuous", borderWidth: 1, borderColor: theme.line, backgroundColor: theme.glassFill, overflow: "hidden" }}>
        {picture && <Picture source={picture} style={{ height: 150 }} />}
        <View style={{ flexDirection: "row", gap: 13, padding: 12 }}>
          <View style={{ width: 42, height: 42, borderRadius: theme.radius.sm, alignItems: "center", justifyContent: "center", backgroundColor: theme.wash }}>
            <Icon name="link" size={20} color={ready ? theme.accentInk : theme.inkFaint} />
          </View>
          <View style={{ flex: 1, gap: 2 }}>
            <PageInput field={`${id}:label`} block={id} label="Título del enlace" placeholder="Título del enlace" value={textOf(props.label)} maxLength={240} textStyle={title} onChangeText={(label) => composer.patch(id, { label }, `label:${id}`)} onEnter={() => composer.focus(`${id}:url`, textOf(props.url).length)} />
            {(active || !!props.description) && <PageInput field={`${id}:description`} block={id} label="Descripción del enlace" placeholder="Por qué merece la pena" value={textOf(props.description)} maxLength={300} textStyle={{ ...small, color: theme.inkMuted }} onChangeText={(description) => composer.patch(id, { description }, `description:${id}`)} />}
            {(active || !ready) && <PageInput field={`${id}:url`} block={id} label="Dirección del enlace" placeholder="Pega aquí la dirección" autoCapitalize="none" autoCorrect={false} spellCheck={false} inputMode="url" value={textOf(props.url)} maxLength={2048} textStyle={{ ...small, color: theme.accentInk }} onChangeText={(next) => composer.patch(id, { url: next.trim() }, `url:${id}`)} onEnter={() => composer.continueBelow(id)} />}
            {ready && !active && <T variant="caption" tone="faint" numberOfLines={1}>{hostOf(url)}</T>}
          </View>
        </View>
      </View>
      <BlockOptions id={id}>
        <Chip icon="image" onPress={() => !busy && void pick(1).then(([source]) => source && composer.patch(id, { picture: source }))}>{picture ? "Cambiar la imagen" : "Añadir imagen"}</Chip>
        {picture && <Chip icon="close" onPress={() => composer.patch(id, { picture: undefined })}>Quitar la imagen</Chip>}
      </BlockOptions>
    </View>
  );
}

function NameField({ block, label }: { block: Block; label: string }) {
  const composer = useComposer(), style = usePlainText(15), { id, props } = block, active = useCompose((s) => s.active === id);
  return active ? (
    <PageInput field={`${id}:label`} block={id} label={label} placeholder={label} value={textOf(props.label)} maxLength={240} textStyle={style} style={{ paddingHorizontal: 4 }} onChangeText={(value) => composer.patch(id, { label: value }, `label:${id}`)} onEnter={() => composer.continueBelow(id)} />
  ) : null;
}
export function FileBlock({ block }: { block: Block }) {
  const composer = useComposer(), { upload, busy } = useUpload(), { id, props } = block, url = textOf(props.url);
  const choose = async () => {
    const [file] = await upload("file");
    if (file) composer.patch(id, { ...file.block.props, label: file.title });
  };
  if (url && !isStoredFile(url)) return <LinkBlock block={block} />;
  if (!url)
    return (
      <DropArea icon="attach" title="Elegir un archivo" body="De tu dispositivo, hasta 10 MB" busy={busy} onPress={() => void choose()}>
        <OtherSources block={block} type="file" onAddress={(address) => composer.patch(id, { url: address })} />
      </DropArea>
    );
  return (
    <View style={{ gap: 8 }}>
      <FileCard url={url} name={textOf(props.label)} size={Number(props.size ?? 0)} mime={textOf(props.mime)} onPress={() => composer.enterField(id, null)} />
      <NameField block={block} label="Nombre del archivo" />
      <BlockOptions id={id}><Chip icon="refresh" onPress={() => void choose()}>Cambiar</Chip></BlockOptions>
    </View>
  );
}
export function AudioBlock({ block }: { block: Block }) {
  const composer = useComposer(), { upload, busy } = useUpload(), ownerId = useOwnerId(), { update } = useSocialActions(), { id, props } = block, url = textOf(props.url);
  const [recording, setRecording] = useState(false);
  const choose = async () => {
    const [file] = await upload("audio");
    if (!file) return;
    if (file.block.props.layout === "audio") composer.patch(id, file.block.props);
    else toast.error("Ese archivo no es un audio.");
  };
  if (recording)
    return (
      <VoiceRecorder
        onCancel={() => setRecording(false)}
        onSend={async ({ uri, mime }) => {
          const file = await keepFile(ownerId, { uri, mime, name: `Grabación del ${new Date().toLocaleDateString("es-ES", { day: "numeric", month: "long" })}` });
          await update(withFiles([file]));
          composer.patch(id, file.block.props);
          setRecording(false);
        }}
      />
    );
  if (!url)
    return (
      <DropArea icon="music" title="Elegir un audio" body="Una canción o una grabación, hasta 10 MB" busy={busy} onPress={() => void choose()}>
        <OtherSources block={block} type="audio" onAddress={(address) => composer.patch(id, { url: address })}>
          <Button size="sm" variant="ghost" icon="mic" onPress={() => { composer.enterField(id, null); setRecording(true); }}>Grabar</Button>
        </OtherSources>
      </DropArea>
    );
  return (
    <View style={{ gap: 8 }}>
      <AudioCard id={id} url={url} label={textOf(props.label)} />
      <NameField block={block} label="Nombre del audio" />
      <BlockOptions id={id}><Chip icon="refresh" onPress={() => void choose()}>Cambiar</Chip></BlockOptions>
    </View>
  );
}
