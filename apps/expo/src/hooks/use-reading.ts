import { useWindowDimensions } from "react-native";
import { useDevicePrefs } from "./use-device-prefs";

export const textScales = { normal: 1, large: 1.15, largest: 1.3, huge: 1.6 } as const;
export type TextSize = keyof typeof textScales;
/** The choice here multiplies the one of the phone. Past this, a sentence no longer fits in a phone. */
const LARGEST = 2.1;

/** How this person wants to read, for the text and the theme of the kit. */
export function useReading() {
  const size = useDevicePrefs((prefs) => prefs.textSize), contrast = useDevicePrefs((prefs) => prefs.contrast);
  const { fontScale } = useWindowDimensions(), chosen = textScales[size];
  return { textScale: Math.max(1, Math.min(chosen, LARGEST / fontScale)), contrast };
}
