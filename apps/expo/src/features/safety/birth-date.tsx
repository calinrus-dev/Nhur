import { useRef, useState } from "react";
import { View, type TextInput } from "react-native";
import { birthDateOf } from "@nhur/domain";
import { Field, T } from "@/ui";

const parts = [
  { key: "day", label: "Día", placeholder: "DD", length: 2, complete: "birthdate-day" },
  { key: "month", label: "Mes", placeholder: "MM", length: 2, complete: "birthdate-month" },
  { key: "year", label: "Año", placeholder: "AAAA", length: 4, complete: "birthdate-year" },
] as const;
/** Asks for a date without suggesting any and without telling what it is needed for being old enough. */
export function BirthDateField({ label = "Fecha de nacimiento", hint = "Solo la ves tú. Nadie más, ni los equipos de los Entornos.", editable = true, onChange }: {
  label?: string;
  hint?: string;
  editable?: boolean;
  /** `YYYY-MM-DD`, or null while it is not a real date. */
  onChange: (birthDate: string | null) => void;
}) {
  const [text, setText] = useState({ day: "", month: "", year: "" });
  const month = useRef<TextInput>(null), year = useRef<TextInput>(null);
  const full = text.day !== "" && text.month !== "" && text.year.length === 4;
  const wrong = full && !birthDateOf(Number(text.day), Number(text.month), Number(text.year));
  const write = (key: keyof typeof text, value: string, length: number) => {
    const digits = value.replace(/\D/g, "").slice(0, length), next = { ...text, [key]: digits };
    setText(next);
    onChange(next.year.length === 4 ? birthDateOf(Number(next.day), Number(next.month), Number(next.year)) : null);
    if (digits.length === length && digits !== text[key]) (key === "day" ? month : key === "month" ? year : null)?.current?.focus();
  };
  return (
    <View accessibilityLabel={label} style={{ gap: 7 }}>
      <T variant="label" tone="muted">{label}</T>
      <View style={{ flexDirection: "row", gap: 8 }}>
        {parts.map(({ key, label: name, placeholder, length, complete }) => (
          <Field
            key={key}
            ref={key === "month" ? month : key === "year" ? year : undefined}
            accessibilityLabel={`${label}: ${name}`}
            placeholder={placeholder}
            keyboardType="number-pad"
            autoComplete={complete}
            maxLength={length}
            editable={editable}
            value={text[key]}
            onChangeText={(value) => write(key, value, length)}
            style={{ flex: key === "year" ? 1.5 : 1 }}
          />
        ))}
      </View>
      <T variant="caption" tone={wrong ? "danger" : "faint"} accessibilityLiveRegion={wrong ? "polite" : "none"}>{wrong ? "Esa fecha no existe." : hint}</T>
    </View>
  );
}
