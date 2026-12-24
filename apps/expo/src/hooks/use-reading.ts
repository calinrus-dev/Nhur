import { useDevicePrefs } from "./use-device-prefs";

export const textScales = { normal: 1, large: 1.12, largest: 1.25 } as const;
export type TextSize = keyof typeof textScales;

/** How this person wants to read, for the text and the theme of the kit. */
export function useReading() {
  const size = useDevicePrefs((prefs) => prefs.textSize), contrast = useDevicePrefs((prefs) => prefs.contrast);
  return { textScale: textScales[size], contrast };
}
