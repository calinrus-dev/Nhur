import { useEffect, useState } from "react";
import { Linking, Platform, Share, View } from "react-native";
import { setAudioModeAsync, useAudioPlayer, useAudioPlayerStatus } from "expo-audio";
import { File } from "expo-file-system";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import { scheduleOnRN } from "react-native-worklets";
import { create } from "zustand";
import { formatDuration, type PictureRef } from "@nhur/domain";
import { Icon, Press, Progress, T, toast, usePicture, useTheme, type IconName } from "@/ui";
import { CardFrame } from "./references";

/** Address ready to open of a file of this device, of the server or of the web. Null while it is not here. */
export function useFileAddress(ref: PictureRef | null): string | null {
  const source = usePicture(ref);
  return source !== null && typeof source === "object" ? (source.uri ?? null) : null;
}
async function openFile(uri: string, name: string) {
  try {
    if (Platform.OS === "web" && uri.startsWith("blob:")) {
      const link = document.createElement("a");
      link.href = uri;
      link.download = name;
      link.click();
    } else if (uri.startsWith("https:")) await Linking.openURL(uri);
    // A path of the app means nothing to the others: each system has its own way of handing over the file.
    else if (Platform.OS === "ios") await Share.share({ url: uri });
    else await Linking.openURL(new File(uri).contentUri);
  } catch {
    toast.error("No hay ninguna aplicación para abrir este archivo.");
  }
}
export const fileSize = (bytes: number) =>
  bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024)).toLocaleString("es-ES")} KB` : `${(bytes / 1024 / 1024).toLocaleString("es-ES", { maximumFractionDigits: 1 })} MB`;
const kinds: [RegExp, { icon: IconName; label: string }][] = [
  [/^image\/|\.(png|jpe?g|webp|gif|heic|svg)$/i, { icon: "image", label: "Imagen" }],
  [/^audio\/|\.(mp3|m4a|wav|ogg|flac|opus)$/i, { icon: "music", label: "Audio" }],
  [/^video\/|\.(mp4|mov|webm|mkv)$/i, { icon: "video", label: "Vídeo" }],
  [/pdf/i, { icon: "book", label: "PDF" }],
  [/zip|rar|7z|tar|compressed/i, { icon: "archive", label: "Comprimido" }],
  [/sheet|excel|csv|\.(xlsx?|ods)$/i, { icon: "table", label: "Hoja de cálculo" }],
  [/presentation|powerpoint|\.(pptx?|odp)$/i, { icon: "layout", label: "Presentación" }],
  [/json|javascript|xml|html|\.(ts|js|py|rs|css|sh)$/i, { icon: "code", label: "Código" }],
];
export const fileKind = (name: string, mime = "") =>
  kinds.find(([pattern]) => (mime && pattern.test(mime)) || pattern.test(name))?.[1] ?? { icon: "file" as IconName, label: "Documento" };

export function FileCard({ url, name, size, mime, onPress }: { url: PictureRef; name: string; size?: number; mime?: string; /** Replaces opening it, while it is being edited. */ onPress?: () => void }) {
  const uri = useFileAddress(url), kind = fileKind(name, mime);
  return (
    <CardFrame
      title={name || "Archivo"}
      subtitle={[kind.label, size ? fileSize(size) : "", uri ? "" : "No está en este dispositivo"].filter(Boolean).join(" · ")}
      icon={kind.icon}
      right={uri && !onPress ? <DownloadMark /> : null}
      onPress={onPress ?? (uri ? () => void openFile(uri, name) : undefined)}
    />
  );
}
function DownloadMark() {
  const theme = useTheme();
  return <View style={{ paddingRight: 6 }}><Icon name="download" size={19} color={theme.accentInk} /></View>;
}

/** Only one plays at a time. */
const usePlaying = create<{ key: string | null }>(() => ({ key: null }));
export function AudioCard({ id, url, label }: { id: string; url: PictureRef; label: string }) {
  const uri = useFileAddress(url), active = usePlaying((state) => state.key === id);
  if (active && uri) return <Player uri={uri} label={label} />;
  return <AudioFrame label={label} icon="play" ratio={0} time={uri ? "" : "No está en este dispositivo"} onPress={uri ? () => usePlaying.setState({ key: id }) : undefined} />;
}
function AudioFrame({ label, icon, ratio, time, onPress, onSeek }: { label: string; icon: "play" | "pause"; ratio: number; time: string; onPress?: () => void; onSeek?: (ratio: number) => void }) {
  const theme = useTheme();
  const [width, setWidth] = useState(1);
  const seek = (x: number) => onSeek?.(Math.min(1, Math.max(0, x / width)));
  const scrub = Gesture.Pan().enabled(!!onSeek).minDistance(0).onEnd((event) => scheduleOnRN(seek, event.x));
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 13, padding: 12, borderRadius: theme.radius.lg, borderCurve: "continuous", borderWidth: 1, borderColor: theme.line, backgroundColor: theme.glassFill }}>
      <Press label={icon === "play" ? `Reproducir ${label || "audio"}` : "Pausar"} disabled={!onPress} onPress={onPress} style={{ width: 48, height: 48, borderRadius: 24, alignItems: "center", justifyContent: "center", backgroundColor: theme.accent }}>
        <Icon name={icon} size={20} color={theme.onAccent} filled />
      </Press>
      <View style={{ flex: 1, minWidth: 0 }}>
        <View style={{ flexDirection: "row", gap: 10 }}>
          <T variant="label" weight="semibold" numberOfLines={1} style={{ flex: 1 }}>{label || "Audio"}</T>
          {!!time && <T variant="caption" tone="muted" style={{ fontVariant: ["tabular-nums"] }}>{time}</T>}
        </View>
        <GestureDetector gesture={scrub}>
          <View onLayout={(event) => setWidth(event.nativeEvent.layout.width)} style={{ height: 28, justifyContent: "center" }}>
            <Progress ratio={ratio} label="Reproducido" height={5} />
          </View>
        </GestureDetector>
      </View>
    </View>
  );
}
function Player({ uri, label }: { uri: string; label: string }) {
  const player = useAudioPlayer(uri, { updateInterval: 200 }), status = useAudioPlayerStatus(player);
  const total = status.duration || 0;
  useEffect(() => {
    void setAudioModeAsync({ playsInSilentMode: true }).catch(() => {});
    player.play();
  }, [player]);
  const toggle = async () => {
    if (status.playing) return player.pause();
    if (status.didJustFinish || (total && status.currentTime >= total - 0.05)) await player.seekTo(0);
    player.play();
  };
  return (
    <AudioFrame
      label={label}
      icon={status.playing ? "pause" : "play"}
      ratio={total ? status.currentTime / total : 0}
      time={total ? formatDuration(Math.max(0, total - status.currentTime)) : ""}
      onPress={() => void toggle().catch(() => toast.error("No se ha podido reproducir."))}
      onSeek={(ratio) => void player.seekTo(ratio * total).catch(() => {})}
    />
  );
}
