import { useState } from "react";
import { View } from "react-native";
import { Button, Chip, IconButton, Press, Sheet, Slider, T, useTheme } from "@/ui";

const two = (value: number) => String(value).padStart(2, "0");
export const dayText = (date: Date) => `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`;
const names = ["L", "M", "X", "J", "V", "S", "D"];

/** Chooses a day, and an hour if `time` is on. */
export function DateSheet({ open, value, time = false, title, onClose, onPick }: { open: boolean; value: Date | null; time?: boolean; title: string; onClose: () => void; onPick: (date: Date | null) => void }) {
  return (
    <Sheet open={open} onClose={onClose} title={title}>
      {open && <Calendar value={value} time={time} onPick={(date) => { onPick(date); onClose(); }} />}
    </Sheet>
  );
}
function Calendar({ value, time, onPick }: { value: Date | null; time: boolean; onPick: (date: Date | null) => void }) {
  const theme = useTheme();
  const [today] = useState(() => new Date());
  const [chosen, setChosen] = useState(() => value ?? new Date(today.getFullYear(), today.getMonth(), today.getDate() + (time ? 1 : 0), 18));
  const [month, setMonth] = useState(() => new Date(chosen.getFullYear(), chosen.getMonth(), 1));
  const lead = (month.getDay() + 6) % 7, days = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
  const turn = (by: number) => setMonth(new Date(month.getFullYear(), month.getMonth() + by, 1));
  const choose = (date: Date) => {
    const next = new Date(date.getFullYear(), date.getMonth(), date.getDate(), chosen.getHours(), chosen.getMinutes());
    if (!time) return onPick(next);
    setChosen(next);
    setMonth(new Date(next.getFullYear(), next.getMonth(), 1));
  };
  const after = (count: number) => new Date(today.getFullYear(), today.getMonth(), today.getDate() + count);
  return (
    <View style={{ gap: 14 }}>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        <Chip onPress={() => choose(after(0))}>Hoy</Chip>
        <Chip onPress={() => choose(after(1))}>Mañana</Chip>
        <Chip onPress={() => choose(after(7))}>En una semana</Chip>
        {!!value && !time && <Chip icon="close" onPress={() => onPick(null)}>Sin fecha</Chip>}
      </View>
      <View style={{ flexDirection: "row", alignItems: "center" }}>
        <IconButton icon="chevronLeft" label="Mes anterior" onPress={() => turn(-1)} />
        <T variant="label" weight="semibold" align="center" style={{ flex: 1 }}>{month.toLocaleDateString("es-ES", { month: "long", year: "numeric" })}</T>
        <IconButton icon="chevronRight" label="Mes siguiente" onPress={() => turn(1)} />
      </View>
      <View style={{ flexDirection: "row", flexWrap: "wrap" }}>
        {names.map((name) => <View key={name} style={{ width: `${100 / 7}%`, alignItems: "center", paddingBottom: 6 }}><T variant="micro" tone="faint">{name}</T></View>)}
        {Array.from({ length: lead }, (_, index) => <View key={`lead-${index}`} style={{ width: `${100 / 7}%` }} />)}
        {Array.from({ length: days }, (_, index) => {
          const date = new Date(month.getFullYear(), month.getMonth(), index + 1), on = (value || time) && dayText(date) === dayText(chosen), now = dayText(date) === dayText(today);
          return (
            <View key={index} style={{ width: `${100 / 7}%`, alignItems: "center" }}>
              <Press label={date.toLocaleDateString("es-ES", { day: "numeric", month: "long" })} selected={!!on} haptic="select" onPress={() => choose(date)} style={{ width: 42, height: 42, borderRadius: 21, alignItems: "center", justifyContent: "center", backgroundColor: on ? theme.accent : now ? theme.wash : "transparent" }}>
                <T variant="label" tone={on ? "onAccent" : "ink"}>{index + 1}</T>
              </Press>
            </View>
          );
        })}
      </View>
      {time && (
        <>
          <Slider label="Hora" min={0} max={23} step={1} value={chosen.getHours()} format={(hour) => `${two(hour)}:${two(chosen.getMinutes())}`} onChange={(hour) => setChosen(new Date(new Date(chosen).setHours(hour)))} />
          <Slider label="Minutos" min={0} max={55} step={5} value={chosen.getMinutes()} format={two} onChange={(minutes) => setChosen(new Date(new Date(chosen).setMinutes(minutes)))} />
          <Button full onPress={() => onPick(chosen)}>Usar esta fecha</Button>
        </>
      )}
    </View>
  );
}
