import { useEffect, useState } from "react";
import * as Font from "expo-font";
import type { ThemeFont } from "@nhur/domain";

export interface FontFaces { regular?: string; medium?: string; semibold?: string; display?: string }
/** Display faces give each Space its voice. Reading is done in a calm one: Figtree unless the family has its own. */
const faces: Record<ThemeFont, FontFaces> = {
  outfit: { regular: "Figtree_400Regular", medium: "Figtree_500Medium", semibold: "Figtree_600SemiBold", display: "Outfit_700Bold" },
  grotesk: { regular: "SpaceGrotesk_400Regular", medium: "SpaceGrotesk_500Medium", semibold: "SpaceGrotesk_600SemiBold", display: "SpaceGrotesk_700Bold" },
  serif: { regular: "Lora_400Regular", medium: "Lora_500Medium", semibold: "Lora_600SemiBold", display: "Lora_700Bold" },
  fantasy: { regular: "Lora_400Regular", medium: "Lora_500Medium", semibold: "Lora_600SemiBold", display: "Cinzel_700Bold" },
  pixel: { regular: "Figtree_400Regular", medium: "Figtree_500Medium", semibold: "Figtree_600SemiBold", display: "PixelifySans_700Bold" },
  hand: { regular: "Figtree_400Regular", medium: "Figtree_500Medium", semibold: "Figtree_600SemiBold", display: "Caveat_700Bold" },
  mono: { regular: "JetBrainsMono_400Regular", medium: "JetBrainsMono_500Medium", semibold: "JetBrainsMono_600SemiBold", display: "JetBrainsMono_700Bold" },
  system: {},
};
/** Loaded when a theme first asks for them. Figtree and Outfit ship with the first screen. */
const sources: Partial<Record<ThemeFont, () => Record<string, Font.FontSource>>> = {
  grotesk: () => ({
    SpaceGrotesk_400Regular: require("@expo-google-fonts/space-grotesk/400Regular/SpaceGrotesk_400Regular.ttf"),
    SpaceGrotesk_500Medium: require("@expo-google-fonts/space-grotesk/500Medium/SpaceGrotesk_500Medium.ttf"),
    SpaceGrotesk_600SemiBold: require("@expo-google-fonts/space-grotesk/600SemiBold/SpaceGrotesk_600SemiBold.ttf"),
    SpaceGrotesk_700Bold: require("@expo-google-fonts/space-grotesk/700Bold/SpaceGrotesk_700Bold.ttf"),
  }),
  serif: () => ({
    Lora_400Regular: require("@expo-google-fonts/lora/400Regular/Lora_400Regular.ttf"),
    Lora_500Medium: require("@expo-google-fonts/lora/500Medium/Lora_500Medium.ttf"),
    Lora_600SemiBold: require("@expo-google-fonts/lora/600SemiBold/Lora_600SemiBold.ttf"),
    Lora_700Bold: require("@expo-google-fonts/lora/700Bold/Lora_700Bold.ttf"),
  }),
  fantasy: () => ({
    Lora_400Regular: require("@expo-google-fonts/lora/400Regular/Lora_400Regular.ttf"),
    Lora_500Medium: require("@expo-google-fonts/lora/500Medium/Lora_500Medium.ttf"),
    Lora_600SemiBold: require("@expo-google-fonts/lora/600SemiBold/Lora_600SemiBold.ttf"),
    Cinzel_700Bold: require("@expo-google-fonts/cinzel/700Bold/Cinzel_700Bold.ttf"),
  }),
  pixel: () => ({ PixelifySans_700Bold: require("@expo-google-fonts/pixelify-sans/700Bold/PixelifySans_700Bold.ttf") }),
  hand: () => ({ Caveat_700Bold: require("@expo-google-fonts/caveat/700Bold/Caveat_700Bold.ttf") }),
  mono: () => ({
    JetBrainsMono_400Regular: require("@expo-google-fonts/jetbrains-mono/400Regular/JetBrainsMono_400Regular.ttf"),
    JetBrainsMono_500Medium: require("@expo-google-fonts/jetbrains-mono/500Medium/JetBrainsMono_500Medium.ttf"),
    JetBrainsMono_600SemiBold: require("@expo-google-fonts/jetbrains-mono/600SemiBold/JetBrainsMono_600SemiBold.ttf"),
    JetBrainsMono_700Bold: require("@expo-google-fonts/jetbrains-mono/700Bold/JetBrainsMono_700Bold.ttf"),
  }),
};
const loaded = new Set<ThemeFont>(["outfit", "system"]);

/** Faces of a theme font. The Global ones stand in until the requested family is ready. */
export function useFontFaces(font: ThemeFont): FontFaces {
  const [, refresh] = useState(0);
  useEffect(() => {
    if (loaded.has(font)) return;
    let active = true;
    void Font.loadAsync(sources[font]!()).then(
      () => {
        loaded.add(font);
        if (active) refresh((count) => count + 1);
      },
      () => {},
    );
    return () => {
      active = false;
    };
  }, [font]);
  return faces[loaded.has(font) ? font : "outfit"];
}
