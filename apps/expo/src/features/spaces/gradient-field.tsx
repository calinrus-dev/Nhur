import { useState } from "react";
import { View } from "react-native";
import { contrastRatio, mixHex, validHex } from "@nhur/ui";
import { ColorPicker, Field, gradient, IconButton, Press, ScrollRow, Segmented, T, useTheme } from "@/ui";

export interface ColorPair { from: string; to: string }
export const readyPairs: readonly ColorPair[] = [
  { from: "#8B5CF6", to: "#22D3EE" }, { from: "#F472B6", to: "#7C3AED" }, { from: "#FACC15", to: "#F97316" }, { from: "#34D399", to: "#0EA5E9" },
  { from: "#FB7185", to: "#FDBA74" }, { from: "#38BDF8", to: "#1D4ED8" }, { from: "#A3E635", to: "#15803D" }, { from: "#EF4444", to: "#7F1D1D" },
  { from: "#FDE68A", to: "#B45309" }, { from: "#E2E8F0", to: "#64748B" }, { from: "#C084FC", to: "#F9A8D4" }, { from: "#2DD4BF", to: "#4338CA" },
];
/** Takes what people paste: with or without `#`, and the short form of three digits. */
export function readHex(text: string): string | null {
  const digits = text.trim().replace(/^#/, "");
  const full = digits.length === 3 ? [...digits].map((digit) => digit + digit).join("") : digits;
  return validHex(`#${full}`) ? `#${full.toUpperCase()}` : null;
}
export function HexField({ label, value, onChange }: { label: string; value: string; onChange: (hex: string) => void }) {
  const theme = useTheme();
  const [text, setText] = useState<string | null>(null);
  // A short code may be the start of a long one, so it only counts once the field is left.
  const leave = () => {
    const hex = text === null ? null : readHex(text);
    if (hex && hex !== value.toUpperCase()) onChange(hex);
    setText(null);
  };
  return (
    <Field
      label={label}
      accessibilityLabel={`${label}, código hexadecimal`}
      value={text ?? value.toUpperCase()}
      maxLength={9}
      autoCapitalize="characters"
      autoCorrect={false}
      selectTextOnFocus
      onChangeText={(next) => {
        setText(next);
        const hex = readHex(next);
        if (hex && next.trim().replace(/^#/, "").length === 6) onChange(hex);
      }}
      onBlur={leave}
      onSubmitEditing={leave}
      right={<View style={{ width: 20, height: 20, borderRadius: 7, backgroundColor: value, borderWidth: 1, borderColor: theme.lineStrong }} />}
      style={{ flex: 1, minWidth: 0 }}
    />
  );
}

/** Gradient of two colours: codes to paste, ready pairs and a picker to adjust each end. */
export function GradientField({ value, onChange, names = ["Principal", "Segundo"], sample }: { value: ColorPair; onChange: (pair: ColorPair, key: string) => void; names?: readonly [string, string]; sample?: string }) {
  const theme = useTheme();
  const [end, setEnd] = useState<keyof ColorPair>("from");
  const middle = mixHex(value.from, value.to, 0.5);
  const ink = contrastRatio("#FFFFFF", middle) >= contrastRatio("#0A0812", middle) ? "#FFFFFF" : "#0A0812";
  return (
    <View style={{ gap: 14 }}>
      <View style={[{ height: 52, borderRadius: theme.radius.md, borderCurve: "continuous", alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: theme.lineStrong, backgroundColor: value.from }, gradient(`linear-gradient(100deg, ${value.from}, ${value.to})`)]}>
        {!!sample && <T variant="label" weight="semibold" color={ink}>{sample}</T>}
      </View>
      <View style={{ flexDirection: "row", alignItems: "flex-end", gap: 6 }}>
        <HexField label={names[0]} value={value.from} onChange={(from) => onChange({ ...value, from }, "from")} />
        <IconButton icon="sort" label="Intercambiar los dos colores" style={{ marginBottom: 4 }} onPress={() => onChange({ from: value.to, to: value.from }, "swap")} />
        <HexField label={names[1]} value={value.to} onChange={(to) => onChange({ ...value, to }, "to")} />
      </View>
      <ScrollRow label="Degradados preparados" gap={10}>
        {readyPairs.map((pair) => {
          const selected = pair.from === value.from.toUpperCase() && pair.to === value.to.toUpperCase();
          return (
            <Press
              key={pair.from}
              label={`Degradado de ${pair.from} a ${pair.to}`}
              selected={selected}
              haptic="select"
              onPress={() => onChange(pair, `pair:${pair.from}`)}
              style={[{ width: 56, height: 44, borderRadius: theme.radius.sm, borderCurve: "continuous", borderWidth: 2, borderColor: selected ? theme.ink : theme.line, backgroundColor: pair.from }, gradient(`linear-gradient(120deg, ${pair.from}, ${pair.to})`)]}
            />
          );
        })}
      </ScrollRow>
      <Segmented label="Color que ajustas" options={[{ value: "from", label: names[0] }, { value: "to", label: names[1] }]} value={end} onChange={setEnd} />
      <ColorPicker key={end} label={names[end === "from" ? 0 : 1]} value={value[end]} onChange={(color) => onChange({ ...value, [end]: color }, end)} />
    </View>
  );
}
