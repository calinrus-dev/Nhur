import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useSyncExternalStore,
  type MutableRefObject,
  type PropsWithChildren,
} from "react";
import { usePathname } from "expo-router";
import { useAudioPlayer } from "expo-audio";
import { useSocialSelector } from "@/features/social/social-context";
export type SoundCue = "navigate" | "send" | "notification" | "call";
const noop = () => {},
  subscribe = () => noop,
  clientSnapshot = () => true,
  serverSnapshot = () => false;
const SoundContext = createContext<(cue: SoundCue) => void>(noop);
export const useSound = () => useContext(SoundContext);
export function SoundProvider({ children }: PropsWithChildren) {
  const volume = useSocialSelector((s) => (s.privacy?.sounds ? s.privacy.soundVolume : null)),
    hydrated = useSyncExternalStore(subscribe, clientSnapshot, serverSnapshot),
    engineRef = useRef<(cue: SoundCue) => void>(noop);
  const play = useCallback((cue: SoundCue) => engineRef.current(cue), []);
  return (
    <SoundContext.Provider value={play}>
      {children}
      {hydrated && volume !== null && (
        <SoundEngine engineRef={engineRef} volume={volume} />
      )}
    </SoundContext.Provider>
  );
}
function SoundEngine({
  engineRef,
  volume,
}: {
  engineRef: MutableRefObject<(cue: SoundCue) => void>;
  volume: number;
}) {
  const pathname = usePathname(),
    previousPath = useRef(pathname);
  const navigate = useAudioPlayer(require("../../assets/audio/navigate.wav")),
    send = useAudioPlayer(require("../../assets/audio/send.wav")),
    notification = useAudioPlayer(
      require("../../assets/audio/notification.wav"),
    ),
    call = useAudioPlayer(require("../../assets/audio/call.wav"));
  const play = useCallback(
    (cue: SoundCue) => {
      const player = { navigate, send, notification, call }[cue];
      player.volume = volume;
      void player
        .seekTo(0)
        .then(() => player.play())
        .catch(() => {});
    },
    [volume, navigate, send, notification, call],
  );
  useEffect(() => {
    engineRef.current = play;
    return () => {
      engineRef.current = noop;
    };
  }, [engineRef, play]);
  useEffect(() => {
    if (previousPath.current !== pathname) play("navigate");
    previousPath.current = pathname;
  }, [pathname, play]);
  return null;
}
