import { useState, type ReactNode } from "react";
import { useWindowDimensions, View } from "react-native";
import Animated, { FadeInDown, useAnimatedStyle, useDerivedValue, withSpring } from "react-native-reanimated";
import type { Block } from "@nhur/domain";
import { Icon, Press, ScrollRow, springs, T, useTheme } from "@/ui";

const text = (value: unknown) => (typeof value === "string" ? value : "");
type Draw = (blocks: Block[]) => ReactNode;

/** Arrow that turns when what is under it opens. */
export function FoldMark({ open }: { open: boolean }) {
  const theme = useTheme();
  const turn = useDerivedValue(() => withSpring(open ? 1 : 0, springs.snappy));
  const style = useAnimatedStyle(() => ({ transform: [{ rotate: `${turn.get() * 90}deg` }] }));
  return <Animated.View style={style}><Icon name="chevronRight" size={18} color={theme.accentInk} strokeWidth={2.4} /></Animated.View>;
}
export function Toggle({ block, children }: { block: Block; children: ReactNode }) {
  const theme = useTheme();
  const [open, setOpen] = useState(block.props.open === true);
  const title = text(block.props.title).trim() || "Más detalles";
  return (
    <View>
      <Press label={title} expanded={open} haptic="select" pressScale={0.99} hoverStyle={{ backgroundColor: theme.wash }} onPress={() => setOpen(!open)} style={{ minHeight: 44, flexDirection: "row", alignItems: "center", gap: 8, paddingVertical: 8, paddingHorizontal: 6, marginHorizontal: -6, borderRadius: theme.radius.sm }}>
        <FoldMark open={open} />
        <T variant="body" weight="semibold" style={{ flex: 1 }}>{title}</T>
      </Press>
      {open && (
        <Animated.View entering={theme.motion ? FadeInDown.duration(180) : undefined} style={{ gap: 14, marginLeft: 8, paddingLeft: 17, paddingTop: 6, paddingBottom: 4, borderLeftWidth: 1.5, borderLeftColor: theme.line }}>
          {children}
        </Animated.View>
      )}
    </View>
  );
}

export function TabBar({ titles, value, onChange, children }: { titles: string[]; value: number; onChange: (index: number) => void; /** After the last tab. */ children?: ReactNode }) {
  const theme = useTheme();
  return (
    <View accessibilityRole="tablist" style={{ borderBottomWidth: 1, borderBottomColor: theme.line }}>
      <ScrollRow label="Pestañas" bleed={0} gap={4}>
        {titles.map((title, index) => {
          const active = index === value;
          return (
            <Press key={index} role="tab" label={title || `Pestaña ${index + 1}`} selected={active} haptic="select" onPress={() => onChange(index)} style={{ minHeight: 44, justifyContent: "center", paddingHorizontal: 14, borderBottomWidth: 2.5, borderBottomColor: active ? theme.accent : "transparent" }}>
              <T variant="label" weight="semibold" tone={active ? "ink" : "muted"} numberOfLines={1}>{title || `Pestaña ${index + 1}`}</T>
            </Press>
          );
        })}
        {children}
      </ScrollRow>
    </View>
  );
}
export function Tabs({ block, draw }: { block: Block; draw: Draw }) {
  const theme = useTheme();
  const [chosen, setChosen] = useState(0), pane = block.children[Math.min(chosen, block.children.length - 1)];
  return (
    <View style={{ borderRadius: theme.radius.lg, borderCurve: "continuous", borderWidth: 1, borderColor: theme.line, backgroundColor: theme.glassFill, overflow: "hidden" }}>
      <TabBar titles={block.children.map((child) => text(child.props.title))} value={chosen} onChange={setChosen} />
      <Animated.View key={pane.id} entering={theme.motion ? FadeInDown.duration(180) : undefined} style={{ padding: 16, gap: 14 }}>{draw(pane.children)}</Animated.View>
    </View>
  );
}

const minimumColumn = 150;
/** Shares of each column, from 0 to 1. */
export const columnShares = ({ props, children }: Block): number[] => {
  const widths = Array.isArray(props.widths) && props.widths.length === children.length ? (props.widths as number[]) : children.map(() => 1);
  const total = widths.reduce((sum, width) => sum + width, 0);
  return widths.map((width) => width / total);
};
/** Side by side while the narrowest one can be read, and one under another when it cannot. */
export function ColumnRow({ block, children }: { block: Block; children: (pane: Block, index: number, beside: boolean) => ReactNode }) {
  const [width, setWidth] = useState(0), { fontScale } = useWindowDimensions();
  const shares = columnShares(block), gap = 18;
  const room = width - (shares.length - 1) * gap;
  const beside = room * Math.min(...shares) >= minimumColumn * Math.max(1, fontScale);
  return (
    <View onLayout={(event) => setWidth(event.nativeEvent.layout.width)} style={{ flexDirection: beside ? "row" : "column", gap: beside ? gap : 14 }}>
      {block.children.map((pane, index) => (
        <View key={pane.id} style={[{ minWidth: 0 }, beside && { width: Math.floor(room * shares[index]) }]}>{children(pane, index, beside)}</View>
      ))}
    </View>
  );
}
