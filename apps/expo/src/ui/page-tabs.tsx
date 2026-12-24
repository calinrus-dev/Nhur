import { useState } from "react";
import { View } from "react-native";
import Animated, { useAnimatedStyle, useDerivedValue, withSpring } from "react-native-reanimated";
import { withAlpha } from "@nhur/ui";
import { Counter } from "./button";
import { accentGradient } from "./gradient";
import { Icon, type IconName } from "./icon";
import { springs } from "./motion";
import { Press } from "./press";
import { ScrollRow } from "./scroll-row";
import { T } from "./text";
import { useTheme } from "./theme";

const GAP = 2;
/** Tabs of a page. Give it to `Screen` as `sticky` so it stays under the header while the content scrolls. */
export function PageTabs<V extends string>({ options, value, onChange, label }: { options: readonly { value: V; label: string; icon?: IconName; badge?: number }[]; value: V; onChange: (value: V) => void; label: string }) {
  const theme = useTheme();
  const [widths, setWidths] = useState<Partial<Record<V, number>>>({});
  const index = options.findIndex((option) => option.value === value);
  const known = index >= 0 && options.slice(0, index + 1).every((option) => widths[option.value]);
  const x = known ? options.slice(0, index).reduce((sum, option) => sum + widths[option.value]! + GAP, 0) : 0;
  const width = known ? widths[value]! : 0;
  return (
    <ScrollRow label={label} focus={known ? { x: x + 16, width } : null}>
      <View accessibilityRole="tablist" accessibilityLabel={label} style={{ flexDirection: "row", gap: GAP }}>
        {known && <Marker x={x} width={width} />}
        {options.map((option) => {
          const active = option.value === value;
          return (
            <Press
              key={option.value}
              role="tab"
              label={option.badge ? `${option.label}, ${option.badge}` : option.label}
              selected={active}
              haptic="select"
              onPress={() => onChange(option.value)}
              hoverStyle={active ? {} : { backgroundColor: theme.fill }}
              style={{ borderRadius: theme.radius.pill }}
            >
              {/* Measured inside, where the scale of a press does not count. */}
              <View
                onLayout={({ nativeEvent: { layout } }) => setWidths((all) => (all[option.value] === layout.width ? all : { ...all, [option.value]: layout.width }))}
                style={{ flexDirection: "row", alignItems: "center", gap: 7, height: 44, paddingHorizontal: 15 }}
              >
                {option.icon && <Icon name={option.icon} size={17} color={active ? theme.accentInk : theme.inkMuted} strokeWidth={active ? 2.2 : 1.8} />}
                <T variant="label" weight="semibold" tone={active ? "ink" : "muted"} numberOfLines={1}>{option.label}</T>
                {!!option.badge && <Counter value={option.badge} />}
              </View>
            </Press>
          );
        })}
      </View>
    </ScrollRow>
  );
}
/** Light that slides to the open tab, stretching on the way. */
function Marker({ x, width }: { x: number; width: number }) {
  const theme = useTheme();
  const left = useDerivedValue(() => withSpring(x, springs.smooth)), size = useDerivedValue(() => withSpring(width, springs.smooth));
  const slide = useAnimatedStyle(() => ({ width: size.get(), transform: [{ translateX: left.get() }] }));
  return (
    <Animated.View style={[{ position: "absolute", left: 0, top: 0, bottom: 0, alignItems: "center", justifyContent: "flex-end", pointerEvents: "none" }, slide]}>
      <View style={{ position: "absolute", top: 4, bottom: 4, left: 0, right: 0, borderRadius: theme.radius.pill, borderCurve: "continuous", backgroundColor: theme.wash }} />
      <View style={[{ width: "46%", height: 3, borderRadius: 3, backgroundColor: theme.accent, boxShadow: theme.glow ? `0 0 ${Math.round(8 + 12 * theme.glow)}px ${withAlpha(theme.accent, 0.8 * theme.glow)}` : undefined }, accentGradient(theme, 90)]} />
    </Animated.View>
  );
}
