import { Platform } from "react-native";
import * as Device from "expo-device";
import type { Effects } from "@nhur/ui";
import { useSocialSelector } from "@/features/social/social-context";
import { changeDevicePrefs, useDevicePrefs, useDevicePrefsReady } from "./use-device-prefs";

/** Combinations with a name. The other four are reached with the three switches. */
export const effectCombos = {
  solid: { glass: false, glow: false, motion: false },
  calm: { glass: true, glow: false, motion: false },
  balanced: { glass: true, glow: true, motion: false },
  immersive: { glass: true, glow: true, motion: true },
} as const satisfies Record<string, Effects>;
export type EffectCombo = keyof typeof effectCombos;
export const comboOf = (effects: Effects) =>
  (Object.keys(effectCombos) as EffectCombo[]).find((name) => (["glass", "glow", "motion"] as const).every((effect) => effectCombos[name][effect] === effects[effect])) ?? null;

const GB = 1024 ** 3;
/** What this device can carry without effort. Phones say less memory than they are sold with. */
const strong = Platform.OS === "web"
  ? typeof navigator === "undefined" || navigator.hardwareConcurrency >= 6
  : (Device.totalMemory ?? 0) >= (Platform.OS === "ios" ? 3.5 : 5.2) * GB;
const suggested: Effects = strong ? effectCombos.immersive : effectCombos.balanced;

/** `chosen` is false while Nhur decides for this device. */
export function useEffects(): { effects: Effects; chosen: boolean } {
  const own = useDevicePrefs((prefs) => prefs.effects), ready = useDevicePrefsReady();
  // Whoever moved the old level of light away from its middle keeps what they chose.
  const mode = useSocialSelector((s) => s.mode);
  // Nothing moves for whoever turned it off, not even in the moment it takes to read their choice.
  if (!ready) return { effects: effectCombos.solid, chosen: true };
  if (own) return { effects: own, chosen: true };
  if (mode === "balanced") return { effects: suggested, chosen: false };
  return { effects: mode === "reduced" ? effectCombos.solid : effectCombos.immersive, chosen: true };
}
export const changeEffects = (effects: Effects) => changeDevicePrefs(() => ({ effects }));
