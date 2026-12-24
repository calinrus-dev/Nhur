import { useEffect, useState } from "react";
import { ActivityIndicator, Linking, Platform, StyleSheet, View, type ViewStyle } from "react-native";
import { Image, type ImageSource } from "expo-image";
import type { MediaAttachment } from "@nhur/domain";
import { withAlpha } from "@nhur/ui";
import { loadLocalMedia, releaseLocalMedia, saveLocalMedia } from "@/data/media/local-media";
import { resolveRemoteMedia, uploadRemoteMedia, type MediaPlace } from "@/data/media/remote-media";
import { demoPictures } from "@/data/social/demo/chat";
import { coveredNow, messageMarks, usePictureMark, useVeil, VeilPanel } from "@/features/safety";
import { useSocialStore } from "@/features/social/social-context";
import { Icon, IconButton, Press, T, toast, usePicture, useTheme } from "@/ui";
import { useChat } from "./chat-context";

type Loaded = { uri: string } | "loading" | "missing";
/** Address of an attachment: the copy of this device first, then the private file of the server. */
export function useMediaFile(id: string): Loaded {
  const { ownerId, demo } = useChat();
  const [found, setFound] = useState<{ id: string; uri: string | null } | null>(null);
  useEffect(() => {
    let active = true, local: string | null = null;
    void loadLocalMedia(ownerId, id)
      .catch(() => null)
      .then(async (uri) => {
        local = uri;
        const address = uri ?? (demo ? null : await resolveRemoteMedia(`media:${id}`));
        if (active) setFound({ id, uri: address });
        else if (uri) releaseLocalMedia(uri);
      });
    return () => {
      active = false;
      if (local) releaseLocalMedia(local);
    };
  }, [demo, id, ownerId]);
  if (found?.id !== id) return "loading";
  return found.uri ? { uri: found.uri } : "missing";
}

export interface PendingFile { id: string; uri: string; kind: MediaAttachment["kind"]; name: string; mime: string; duration?: number; width?: number; height?: number }
/** Keeps a file, and with an account uploads it, before the message that shows it is sent. */
export async function storeFile(file: PendingFile, ownerId: string, place: MediaPlace | null): Promise<MediaAttachment> {
  const size = await saveLocalMedia(ownerId, file.id, file.uri);
  if (place) await uploadRemoteMedia({ ownerId, uri: file.uri, mime: file.mime, place, id: file.id, width: file.width, height: file.height });
  return {
    kind: file.kind,
    id: file.id,
    name: file.name.slice(0, 120),
    mime: file.mime.slice(0, 100),
    size,
    ...(file.duration === undefined ? {} : { duration: Math.min(120, file.duration) }),
  };
}
export const fileSize = (bytes: number) =>
  bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1024 / 1024).toLocaleString("es-ES", { maximumFractionDigits: 1 })} MB`;

type Photo = ImageSource | number | "loading" | "missing";
/** Picture of a message. The demonstration brings its own, which are part of the app. */
export function usePhoto(id: string): Photo {
  const { demo } = useChat();
  const sample = usePicture(demo ? demoPictures[id] : null), file = useMediaFile(id);
  return sample ?? file;
}
interface PhotoTileProps { media: MediaAttachment; ink: string; onPress: () => void; onRatio?: (ratio: number) => void; /** How many are left out after this one. */ more?: number; style: ViewStyle }
/** Every picture of a conversation goes through here, so a marked one is covered wherever it appears. */
function PhotoTile(props: PhotoTileProps) {
  const { ownerId } = useChat(), mark = usePictureMark(props.media.id);
  const veil = useVeil(`message:${mark?.id}`, mark?.rating, mark?.authorId === ownerId);
  if (veil.covered) return <VeilPanel small rating={mark!.rating!} state={veil.state} onOpen={veil.state === "hide" ? undefined : veil.toggle} style={[props.style, { borderRadius: props.style.borderRadius ?? 0 }]} />;
  if (!veil.lifted) return <OpenPhoto {...props} />;
  return (
    <View style={props.style}>
      <OpenPhoto {...props} style={{ flex: 1, borderRadius: props.style.borderRadius }} />
      <IconButton icon="eyeOff" size="sm" label="Volver a tapar" color="#FFFFFF" onPress={veil.toggle} style={{ position: "absolute", top: 6, left: 6, backgroundColor: "rgba(0, 0, 0, 0.58)" }} />
    </View>
  );
}
/** Opens the viewer with the pictures that can be seen: turning the page never reaches a covered one. */
function useShowPictures() {
  const { ui, ownerId } = useChat(), store = useSocialStore();
  return (album: MediaAttachment[], index: number) => {
    const state = store.getState(), { byPicture } = messageMarks(state.messages);
    const seen = album.filter((media) => {
      const mark = byPicture.get(media.id);
      return !mark || mark.authorId === ownerId || !coveredNow(state, `message:${mark.id}`, mark.rating);
    });
    ui.setState({ image: { album: seen, index: Math.max(0, seen.indexOf(album[index])) } });
  };
}
function OpenPhoto({ media, ink, onPress, onRatio, more = 0, style }: PhotoTileProps) {
  const theme = useTheme(), file = usePhoto(media.id);
  const box: ViewStyle = { overflow: "hidden", backgroundColor: withAlpha(theme.canvas, 0.4), ...style };
  if (file === "loading" || file === "missing")
    return (
      <View style={[box, { alignItems: "center", justifyContent: "center", gap: 6, padding: 10 }]}>
        {file === "loading" ? <ActivityIndicator color={ink} /> : (
          <>
            <Icon name="image" size={24} color={ink} />
            <T variant="caption" color={ink} align="center" numberOfLines={3}>Esta imagen no está en este dispositivo</T>
          </>
        )}
      </View>
    );
  return (
    <Press label={more ? `Ver ${more} imágenes más` : `Ver imagen ${media.name}`} haptic={false} pressScale={0.985} onPress={onPress} style={box}>
      <Image
        source={file}
        contentFit="cover"
        transition={200}
        accessibilityLabel={media.name}
        onLoad={({ source }) => source.width && source.height && onRatio?.(source.width / source.height)}
        style={{ flex: 1 }}
      />
      {more > 0 && (
        <View style={[StyleSheet.absoluteFill, { alignItems: "center", justifyContent: "center", backgroundColor: "rgba(0, 0, 0, 0.55)" }]}>
          <T variant="title" color="#FFFFFF">+{more}</T>
        </View>
      )}
    </Press>
  );
}
/** `radius` is for a picture on its own. Inside a bubble the bubble cuts it. */
export function ImageMessage({ media, ink, radius = 0 }: { media: MediaAttachment; ink: string; radius?: number }) {
  const show = useShowPictures();
  const [ratio, setRatio] = useState(4 / 3);
  return (
    <PhotoTile
      media={media}
      ink={ink}
      onRatio={setRatio}
      onPress={() => show([media], 0)}
      style={{ width: albumWidth, maxWidth: "100%", aspectRatio: Math.min(1.8, Math.max(0.68, ratio)), borderRadius: radius, borderCurve: "continuous" }}
    />
  );
}

export const albumWidth = 272;
const shown = 5;
type Tile = readonly [x: number, y: number, width: number, height: number];
const layouts: Record<number, { ratio: number; tiles: readonly Tile[] }> = {
  2: { ratio: 1.5, tiles: [[0, 0, 0.5, 1], [0.5, 0, 0.5, 1]] },
  3: { ratio: 1.2, tiles: [[0, 0, 0.62, 1], [0.62, 0, 0.38, 0.5], [0.62, 0.5, 0.38, 0.5]] },
  4: { ratio: 1, tiles: [[0, 0, 0.5, 0.5], [0.5, 0, 0.5, 0.5], [0, 0.5, 0.5, 0.5], [0.5, 0.5, 0.5, 0.5]] },
  5: { ratio: 1.05, tiles: [[0, 0, 0.5, 0.58], [0.5, 0, 0.5, 0.58], [0, 0.58, 1 / 3, 0.42], [1 / 3, 0.58, 1 / 3, 0.42], [2 / 3, 0.58, 1 / 3, 0.42]] },
};
/** Picture of a mosaic under a point given from 0 to 1, with its place. */
export function tileAt(count: number, x: number, y: number): { index: number; tile: Tile } {
  const { tiles } = layouts[Math.min(shown, count)];
  const index = Math.max(0, tiles.findIndex(([left, top, width, height]) => x >= left && x <= left + width && y >= top && y <= top + height));
  return { index, tile: tiles[index] };
}
/** Pictures sent one after another. */
export function Mosaic({ album, ink }: { album: MediaAttachment[]; ink: string }) {
  const show = useShowPictures();
  const { ratio, tiles } = layouts[Math.min(shown, album.length)];
  return (
    <View style={{ width: albumWidth, maxWidth: "100%", aspectRatio: ratio }}>
      {tiles.map(([x, y, width, height], index) => (
        <View key={album[index].id} style={{ position: "absolute", left: `${x * 100}%`, top: `${y * 100}%`, width: `${width * 100}%`, height: `${height * 100}%`, paddingLeft: x ? 2 : 0, paddingTop: y ? 2 : 0 }}>
          <PhotoTile media={album[index]} ink={ink} more={index === shown - 1 ? album.length - shown : 0} onPress={() => show(album, index)} style={{ flex: 1 }} />
        </View>
      ))}
    </View>
  );
}

export function FileMessage({ media, ink, soft }: { media: MediaAttachment; ink: string; soft: string }) {
  const file = useMediaFile(media.id);
  const open = () => {
    if (typeof file === "string") return toast.info(file === "loading" ? "El archivo se está abriendo." : "Este archivo no está en este dispositivo.");
    if (Platform.OS === "web") {
      const link = document.createElement("a");
      link.href = file.uri;
      link.download = media.name;
      link.click();
    } else void Linking.openURL(file.uri).catch(() => toast.error("No hay ninguna aplicación para abrir este archivo."));
  };
  return (
    <Press label={`Abrir ${media.name}`} onPress={open} style={{ flexDirection: "row", alignItems: "center", gap: 12, minWidth: 210, minHeight: 48 }}>
      <View style={{ width: 42, height: 42, borderRadius: 12, alignItems: "center", justifyContent: "center", backgroundColor: withAlpha(ink, 0.16) }}>
        <Icon name="file" size={21} color={ink} />
      </View>
      <View style={{ flexShrink: 1, gap: 1 }}>
        <T variant="label" color={ink} numberOfLines={2}>{media.name}</T>
        <T variant="caption" color={soft}>{file === "missing" ? "No está en este dispositivo" : fileSize(media.size)}</T>
      </View>
    </Press>
  );
}
