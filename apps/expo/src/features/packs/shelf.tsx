import { useState, type ReactNode } from "react";
import { View } from "react-native";
import { decodePack, housePacks, type Pack } from "@nhur/domain";
import { Icon, Press, ScrollRow, T, useTheme } from "@/ui";
import { outside } from "./land";
import { PackCard } from "./parts";
import { arrivedPack } from "./pack-sheet";
import { openBringSheet, openPack, showPackView } from "./sheets";
import { useOwnPacks } from "./use-pieces";

const CARD = 212;
/** Own packs and the ones of the house in a row. Touching one opens it, unless `onPick` does something else. */
export function PackShelf({ onPick, bleed }: { onPick?: (pack: Pack) => void; bleed?: number }) {
  const theme = useTheme(), own = useOwnPacks();
  return (
    <ScrollRow label="Packs" gap={12} snap={CARD + 12} bleed={bleed}>
      {[...own.toReversed(), ...housePacks()].map((pack) => <View key={pack.id} style={{ width: CARD }}><PackCard pack={pack} onPress={() => (onPick ? onPick(pack) : openPack(pack.id))} /></View>)}
      {!onPick && (
        <Press label="Traer un pack con un código o un fichero" onPress={() => openBringSheet()} style={{ width: 132, alignItems: "center", justifyContent: "center", gap: 8, padding: 14, borderRadius: theme.radius.lg, borderCurve: "continuous", borderWidth: 1, borderStyle: "dashed", borderColor: theme.lineStrong }}>
          <Icon name="download" size={24} color={theme.accentInk} />
          <T variant="caption" align="center">Traer un pack</T>
        </Press>
      )}
    </ScrollRow>
  );
}
/** A pack inside an Entry, from its code. A code that cannot be read draws `fallback`. */
export function PackCodeCard({ code, fallback = null }: { code: string; fallback?: ReactNode }) {
  const [pack] = useState(() => {
    const read = decodePack(code, outside);
    return read.ok ? arrivedPack(read.value) : null;
  });
  return pack ? <PackCard pack={pack} onPress={() => showPackView({ name: "arrived", pack })} /> : fallback;
}
