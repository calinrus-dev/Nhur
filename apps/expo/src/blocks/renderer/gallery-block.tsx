import { View } from "react-native";
import { Veil } from "@/features/safety";
import { gradient, Picture, Press, T, useTheme } from "@/ui";
import { pictureVeil, type EntryPicture } from "./pictures";

/** Pictures in rows of one to three. With `max`, the last one tells how many are left. */
export function PictureMosaic({ pictures, onOpen, max = pictures.length, height = 190, captions = false }: {
  pictures: EntryPicture[];
  onOpen: (index: number) => void;
  max?: number;
  height?: number;
  captions?: boolean;
}) {
  const theme = useTheme();
  const shown = pictures.slice(0, max), left = pictures.length - shown.length;
  const rows: number[][] = [];
  for (let index = 0; index < shown.length; ) {
    const rest = shown.length - index;
    const size = rest === 1 ? 1 : rest === 3 && index === 0 ? 1 : rest === 5 ? 3 : 2;
    rows.push(Array.from({ length: size }, (_, offset) => index + offset));
    index += size;
  }
  const heightOf = (count: number) => height * (count === 1 ? 1.15 : count === 2 ? 0.85 : 0.62);
  return (
    <View style={{ gap: 6 }}>
      {rows.map((row) => (
        <View key={row[0]} style={{ flexDirection: "row", gap: 6 }}>
          {row.map((index) => (
            <Veil
              key={index}
              over
              small
              id={pictureVeil(shown[index].source)}
              rating={shown[index].rating}
              style={{ flex: 1, height: heightOf(row.length) }}
            >
              <Press
                label={shown[index].alt ? `Ver imagen: ${shown[index].alt}` : `Ver imagen ${index + 1}`}
                pressScale={0.98}
                onPress={() => onOpen(index)}
                style={{ flex: 1, height: heightOf(row.length), borderRadius: theme.radius.md, borderCurve: "continuous", overflow: "hidden" }}
              >
                <Picture source={shown[index].source} style={{ flex: 1 }} />
                {captions && !!shown[index].caption && (
                  <View pointerEvents="none" style={[{ position: "absolute", left: 0, right: 0, bottom: 0, paddingHorizontal: 12, paddingTop: 26, paddingBottom: 10 }, gradient("linear-gradient(180deg, rgba(0, 0, 0, 0), rgba(0, 0, 0, 0.72))")]}>
                    <T variant="caption" color="#FFFFFF" numberOfLines={2}>{shown[index].caption}</T>
                  </View>
                )}
                {left > 0 && index === shown.length - 1 && (
                  <View pointerEvents="none" style={{ position: "absolute", inset: 0, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(0, 0, 0, 0.52)" }}>
                    <T variant="title" color="#FFFFFF">+{left}</T>
                  </View>
                )}
              </Press>
            </Veil>
          ))}
        </View>
      ))}
    </View>
  );
}
