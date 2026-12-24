import { useState, type ReactNode } from "react";
import { View } from "react-native";
import { Icon, Press, Row, Switch, T, useTheme, type IconName } from "@/ui";

/** Options that one person in a hundred opens. */
export function Fold({ title, detail, children }: { title: string; detail?: string; children: ReactNode }) {
  const theme = useTheme();
  const [open, setOpen] = useState(false);
  return (
    <View style={{ borderRadius: theme.radius.md, borderCurve: "continuous", borderWidth: 1, borderColor: theme.line }}>
      <Press label={title} expanded={open} haptic="select" pressScale={0.99} onPress={() => setOpen(!open)} style={{ minHeight: 50, flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 14, paddingVertical: 8 }}>
        <View style={{ flex: 1, gap: 1 }}>
          <T variant="label" weight="semibold">{title}</T>
          {!!detail && <T variant="caption" tone="muted" numberOfLines={1}>{detail}</T>}
        </View>
        <Icon name={open ? "chevronUp" : "chevronDown"} size={18} color={theme.inkFaint} />
      </Press>
      {open && <View style={{ padding: 6, paddingTop: 0, gap: 2 }}>{children}</View>}
    </View>
  );
}
export function Toggle({ title, detail, icon, value, onChange }: { title: string; detail?: string; icon?: IconName; value: boolean; onChange: (value: boolean) => void }) {
  return <Row icon={icon} title={title} subtitle={detail} right={<Switch label={title} value={value} onChange={onChange} />} />;
}
export function Lines({ title, items, icon }: { title?: string; items: readonly string[]; icon: IconName }) {
  const theme = useTheme();
  if (!items.length) return null;
  return (
    <View style={{ gap: 6 }}>
      {!!title && <T variant="label" tone="muted">{title}</T>}
      {items.map((item, index) => (
        <View key={index} style={{ flexDirection: "row", gap: 9 }}>
          <View style={{ paddingTop: 3 }}><Icon name={icon} size={15} color={theme.accentInk} /></View>
          <T variant="callout" style={{ flex: 1 }}>{item}</T>
        </View>
      ))}
    </View>
  );
}
/** Bytes in the words people use. */
export const weight = (bytes: number) =>
  bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024)).toLocaleString("es-ES")} KB`
    : bytes < 1024 ** 3 ? `${(bytes / 1024 ** 2).toLocaleString("es-ES", { maximumFractionDigits: 1 })} MB` : `${(bytes / 1024 ** 3).toLocaleString("es-ES", { maximumFractionDigits: 1 })} GB`;
export const many = (count: number, one: string, several: string) => `${count.toLocaleString("es-ES")} ${count === 1 ? one : several}`;
