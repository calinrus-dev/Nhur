import { useState } from "react";
import { View } from "react-native";
import { ratingText, type ContentRating } from "@nhur/domain";
import { RatingField, useAge } from "@/features/safety";
import { useSocialStatus } from "@/features/social/social-context";
import { Button, Chip, Field, Sheet, T } from "@/ui";

export interface MessageOptions { expiresIn?: number; maxViews?: number; unlockPrice?: number; /** Who it is for. */ rating?: ContentRating }
const times = [{ value: 60, label: "1 min" }, { value: 3600, label: "1 h" }, { value: 86_400, label: "1 día" }, { value: 604_800, label: "1 semana" }];
const views = [{ value: 1, label: "Una vez" }, { value: 2, label: "Dos veces" }, { value: 5, label: "Cinco veces" }];
export const optionLabels = ({ expiresIn, maxViews, unlockPrice, rating }: MessageOptions) => [
  ...(rating ? [{ key: "rating" as const, icon: "eyeOff" as const, text: `Tapado: ${ratingText(rating)}` }] : []),
  ...(expiresIn ? [{ key: "expiresIn" as const, icon: "timer" as const, text: `Se borra en ${times.find((time) => time.value === expiresIn)!.label}` }] : []),
  ...(maxViews ? [{ key: "maxViews" as const, icon: "eye" as const, text: views.find((view) => view.value === maxViews)!.label }] : []),
  ...(unlockPrice ? [{ key: "unlockPrice" as const, icon: "gem" as const, text: `${unlockPrice} LX` }] : []),
];

/** Rules of the next message only. */
export function SendOptionsSheet({ open, value, onChange, onClose }: { open: boolean; value: MessageOptions; onChange: (value: MessageOptions) => void; onClose: () => void }) {
  const [price, setPrice] = useState(""), { demo } = useSocialStatus(), { minor } = useAge();
  const choice = (key: "expiresIn" | "maxViews", list: { value: number; label: string }[]) => (
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
      <Chip selected={!value[key]} onPress={() => onChange({ ...value, [key]: undefined })}>Siempre</Chip>
      {list.map((item) => (
        <Chip key={item.value} selected={value[key] === item.value} onPress={() => onChange({ ...value, [key]: item.value })}>{item.label}</Chip>
      ))}
    </View>
  );
  return (
    <Sheet open={open} onClose={onClose} title="Opciones de envío" subtitle="Solo para el próximo mensaje" footer={<Button full onPress={onClose}>Listo</Button>}>
      <RatingField value={value.rating} onChange={(rating) => onChange({ ...value, rating })} />
      {/* The server does not keep the rest yet. */}
      {demo && (
        <>
          <T variant="label" tone="muted">Cuánto dura</T>
          {choice("expiresIn", times)}
          <T variant="label" tone="muted">Cuántas veces se abre</T>
          {choice("maxViews", views)}
        </>
      )}
      {demo && !minor && <Field
        label="Precio para abrirlo"
        icon="gem"
        hint="En LX, el saldo de esta demostración. Déjalo vacío para que sea gratis."
        keyboardType="number-pad"
        maxLength={4}
        value={value.unlockPrice ? String(value.unlockPrice) : price}
        onChangeText={(text) => {
          const digits = text.replace(/\D/g, "");
          setPrice(digits);
          onChange({ ...value, unlockPrice: Number(digits) || undefined });
        }}
      />}
    </Sheet>
  );
}
