import { useSound } from "@/components/sound-provider";

/** Cue of entering and leaving a room. Silent when sounds are off. */
export function useCallSound() {
  const play = useSound();
  return () => play("call");
}
