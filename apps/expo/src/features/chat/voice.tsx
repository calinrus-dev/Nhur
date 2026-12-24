import { useEffect, useRef, useState, type PropsWithChildren, type ReactNode } from "react";
import { ActivityIndicator, View } from "react-native";
import { create } from "zustand";
import {
  RecordingPresets,
  requestRecordingPermissionsAsync,
  setAudioModeAsync,
  useAudioPlayer,
  useAudioPlayerStatus,
  useAudioRecorder,
  type AudioSource,
} from "expo-audio";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, { FadeIn, useAnimatedStyle } from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";
import { formatDuration, type MediaAttachment } from "@nhur/domain";
import { withAlpha } from "@nhur/ui";
import { Icon, IconButton, Press, T, toast, useGlowClock, useTheme } from "@/ui";
import { useMediaFile } from "./media";

const barCount = 34;
export const voiceLimit = 120;
const levelsOf = (media: MediaAttachment) => {
  // Notes recorded before it existed have none.
  if (media.wave) return [...media.wave].map((digit) => 0.12 + (Number(digit) / 9) * 0.88);
  // Same drawing every time for the same note.
  let seed = [...media.id].reduce((sum, letter) => (sum * 31 + letter.charCodeAt(0)) >>> 0, 7);
  return Array.from({ length: barCount }, () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return 0.2 + (seed / 2 ** 32) * 0.7;
  });
};
function Wave({ levels, progress, ink, height = 30 }: { levels: number[]; progress: number; ink: string; height?: number }) {
  return (
    <View style={{ flex: 1, height, flexDirection: "row", alignItems: "center", gap: 2 }}>
      {levels.map((level, index) => (
        <View key={index} style={{ flex: 1, height: Math.max(3, level * height), borderRadius: 2, backgroundColor: ink, opacity: index / levels.length < progress ? 1 : 0.38 }} />
      ))}
    </View>
  );
}

/** Only one note sounds at a time in the whole app. */
const usePlaying = create<{ key: string | null }>(() => ({ key: null }));

/** `foot` is the hour of the message, which shares the line of the duration. */
export function VoiceMessage({ messageId, media, ink, foot }: { messageId: string; media: MediaAttachment; ink: string; foot?: ReactNode }) {
  const file = useMediaFile(media.id);
  return <Note noteKey={messageId} source={typeof file === "object" ? file : null} state={typeof file === "string" ? file : "ready"} levels={levelsOf(media)} duration={media.duration ?? 0} ink={ink} foot={foot} />;
}
const sampleMedia: MediaAttachment = { kind: "audio", id: "demo", name: "", mime: "", size: 0 };
export function SampleVoice({ messageId, ink, foot }: { messageId: string; ink: string; foot?: ReactNode }) {
  return <Note noteKey={messageId} source={require("@/assets/audio/preview.wav")} state="ready" levels={levelsOf(sampleMedia)} duration={0} ink={ink} foot={foot} />;
}
function Note({ noteKey, source, state, levels, duration, ink, foot }: { noteKey: string; source: AudioSource; state: "loading" | "missing" | "ready"; levels: number[]; duration: number; ink: string; foot?: ReactNode }) {
  const active = usePlaying((playing) => playing.key === noteKey);
  if (active && source) return <Playing source={source} levels={levels} duration={duration} ink={ink} foot={foot} />;
  return (
    <NoteFrame
      ink={ink}
      foot={foot}
      icon="play"
      label={state === "missing" ? "Nota de voz no disponible" : "Reproducir nota de voz"}
      loading={state === "loading"}
      onPress={() => (state === "missing" ? toast.info("Esta nota no está en este dispositivo.") : usePlaying.setState({ key: noteKey }))}
      time={state === "missing" ? "No disponible" : duration ? formatDuration(duration) : "Nota de voz"}
    >
      <Wave levels={levels} progress={0} ink={ink} />
    </NoteFrame>
  );
}
function NoteFrame({ ink, icon, label, loading = false, onPress, time, children, speed, foot }: PropsWithChildren<{ ink: string; icon: "play" | "pause"; label: string; loading?: boolean; onPress: () => void; time: string; speed?: ReactNode; foot?: ReactNode }>) {
  return (
    <View style={{ width: 256, maxWidth: "100%", flexDirection: "row", alignItems: "center", gap: 11 }}>
      <Press label={label} busy={loading} onPress={onPress} pressScale={0.9} style={{ width: 48, height: 48, borderRadius: 24, alignItems: "center", justifyContent: "center", backgroundColor: withAlpha(ink, 0.18) }}>
        {loading ? <ActivityIndicator size="small" color={ink} /> : <Icon name={icon} size={20} color={ink} filled />}
      </Press>
      <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
        <View style={{ height: 30, flexDirection: "row" }}>{children}</View>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8, minHeight: 17 }}>
          <T variant="caption" color={ink} style={{ fontVariant: ["tabular-nums"] }}>{time}</T>
          {speed}
          <View style={{ flex: 1 }} />
          {foot}
        </View>
      </View>
    </View>
  );
}
const speeds = [1, 1.5, 2];
function Playing({ source, levels, duration, ink, foot }: { source: AudioSource; levels: number[]; duration: number; ink: string; foot?: ReactNode }) {
  const player = useAudioPlayer(source, { updateInterval: 80 }), status = useAudioPlayerStatus(player);
  const [speed, setSpeed] = useState(1), [width, setWidth] = useState(1);
  const total = status.duration || duration || 1;
  useEffect(() => {
    void setAudioModeAsync({ playsInSilentMode: true }).catch(() => {});
    player.play();
  }, [player]);
  const toggle = async () => {
    if (status.playing) return player.pause();
    if (status.didJustFinish || status.currentTime >= total - 0.05) await player.seekTo(0);
    player.play();
  };
  const seek = (x: number) => void player.seekTo(Math.min(1, Math.max(0, x / width)) * total).catch(() => {});
  const scrub = Gesture.Pan().minDistance(0).onEnd((event) => scheduleOnRN(seek, event.x));
  return (
    <NoteFrame
      ink={ink}
      icon={status.playing ? "pause" : "play"}
      label={status.playing ? "Pausar nota de voz" : "Reproducir nota de voz"}
      loading={!status.isLoaded}
      onPress={() => void toggle().catch(() => toast.error("No se pudo reproducir la nota."))}
      time={formatDuration(Math.max(0, total - status.currentTime))}
      foot={foot}
      speed={
        <Press
          label={`Velocidad ${speed}`}
          haptic="select"
          hitSlop={12}
          onPress={() => {
            const next = speeds[(speeds.indexOf(speed) + 1) % speeds.length];
            player.setPlaybackRate(next);
            setSpeed(next);
          }}
          style={{ paddingHorizontal: 7, borderRadius: 8, backgroundColor: withAlpha(ink, 0.18) }}
        >
          <T variant="micro" weight="semibold" color={ink}>{speed.toLocaleString("es-ES")}×</T>
        </Press>
      }
    >
      <GestureDetector gesture={scrub}>
        <View
          accessible
          accessibilityRole="adjustable"
          accessibilityLabel="Posición de la nota"
          accessibilityValue={{ min: 0, max: Math.round(total), now: Math.round(status.currentTime) }}
          onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
          style={{ flex: 1, flexDirection: "row" }}
        >
          <Wave levels={levels} progress={status.currentTime / total} ink={ink} />
        </View>
      </GestureDetector>
    </NoteFrame>
  );
}

const options = { ...RecordingPresets.HIGH_QUALITY, numberOfChannels: 1, bitRate: 64000, isMeteringEnabled: true };
/** Squeezes any number of samples into the bars of the final drawing. */
const summarize = (samples: number[]) =>
  Array.from({ length: barCount }, (_, bar) => {
    const from = Math.floor((bar * samples.length) / barCount), to = Math.max(from + 1, Math.floor(((bar + 1) * samples.length) / barCount));
    return String(Math.round(Math.max(0, ...samples.slice(from, to)) * 9));
  }).join("");
export interface Recording { uri: string; duration: number; wave: string; mime: string }
/** Takes the place of the composer while it records. */
export function VoiceRecorder({ onSend, onCancel }: { onSend: (recording: Recording) => Promise<void>; onCancel: () => void }) {
  const theme = useTheme(), { breath } = useGlowClock();
  const recorder = useAudioRecorder(options);
  const samples = useRef<number[]>([]);
  const [levels, setLevels] = useState<number[]>([]);
  const [seconds, setSeconds] = useState(0);
  const [busy, setBusy] = useState(false);
  const cancel = useRef(onCancel);
  useEffect(() => {
    cancel.current = onCancel;
  }, [onCancel]);
  useEffect(() => {
    let active = true;
    void (async () => {
      const permission = await requestRecordingPermissionsAsync();
      if (!permission.granted) throw new Error("Permite el micrófono en los ajustes para grabar notas de voz.");
      await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
      await recorder.prepareToRecordAsync();
      if (active) recorder.record({ forDuration: voiceLimit });
    })().catch((reason: unknown) => {
      if (!active) return;
      toast.error(reason instanceof Error && reason.message.startsWith("Permite") ? reason.message : "No se ha podido usar el micrófono.");
      cancel.current();
    });
    return () => {
      active = false;
      void setAudioModeAsync({ allowsRecording: false }).catch(() => {});
    };
  }, [recorder]);
  useEffect(() => {
    const timer = setInterval(() => {
      const { isRecording, metering, durationMillis } = recorder.getStatus();
      if (!isRecording) return;
      // Decibels from silence (-60) to the loudest (0). Some browsers do not report them.
      samples.current.push(metering === undefined ? 0.35 : Math.min(1, Math.max(0, (metering + 60) / 60)));
      setLevels(samples.current.slice(-44));
      setSeconds(durationMillis / 1000);
    }, 90);
    return () => clearInterval(timer);
  }, [recorder]);
  const send = async () => {
    setBusy(true);
    try {
      const duration = Math.min(voiceLimit, seconds);
      if (recorder.isRecording) await recorder.stop();
      const uri = recorder.uri ?? recorder.getStatus().url;
      if (!uri || duration < 0.6) {
        toast.info("Graba un poco más para enviar la nota.");
        return onCancel();
      }
      await onSend({ uri, duration, wave: summarize(samples.current), mime: uri.startsWith("blob:") ? "audio/webm" : "audio/mp4" });
    } catch {
      toast.error("No se ha podido guardar la grabación.");
      setBusy(false);
    }
  };
  const dot = useAnimatedStyle(() => ({ opacity: 0.45 + breath.get() * 0.55 }));
  return (
    <Animated.View entering={FadeIn.duration(140)} style={{ flexDirection: "row", alignItems: "center", gap: 10, minHeight: 52, paddingHorizontal: 6 }}>
      <IconButton
        icon="trash"
        label="Descartar la grabación"
        color={theme.danger}
        onPress={() => {
          if (recorder.isRecording) void recorder.stop().catch(() => {});
          onCancel();
        }}
      />
      <Animated.View style={[{ width: 9, height: 9, borderRadius: 5, backgroundColor: theme.danger }, dot]} />
      <T variant="label" accessibilityLabel={`Grabando, ${Math.floor(seconds)} segundos`} style={{ minWidth: 38, fontVariant: ["tabular-nums"] }}>{formatDuration(seconds)}</T>
      <View style={{ flex: 1, height: 32, flexDirection: "row", alignItems: "center", justifyContent: "flex-end", gap: 2, overflow: "hidden" }}>
        {levels.map((level, index) => (
          <View key={index} style={{ width: 3, height: Math.max(3, level * 32), borderRadius: 2, backgroundColor: theme.accentInk }} />
        ))}
      </View>
      <IconButton icon="send" label="Enviar nota de voz" variant="primary" busy={busy} disabled={busy || !seconds} onPress={() => void send()} />
    </Animated.View>
  );
}
