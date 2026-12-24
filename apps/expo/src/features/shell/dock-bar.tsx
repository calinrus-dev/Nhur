import { useEffect, useState, type ReactNode } from "react";
import { View } from "react-native";
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { withAlpha } from "@nhur/ui";
import { accentGradient, Glass, glowShadow, gradient, Icon, Press, springs, T, useTheme, type IconName } from "@/ui";
import { SignalMark } from "./signal-mark";
import type { Signal } from "./unread";

export interface DockItem {
  key: string;
  icon: IconName;
  /** Replaces the icon with a picture of where it leads. */
  picture?: ReactNode;
  label: string;
  active: boolean;
  signal?: Signal;
  /** What the mark means, said next to the name. */
  news?: string;
  onPress: () => void;
  /** Said by screen readers next to the name, because nothing on screen tells it. */
  hint?: string;
  onLongPress?: () => void;
}
const HEIGHT = 64;
/** Each screen of a Space mounts its own bar: the light starts where the previous one left it. */
const lastSlot = new Map<string, number>();
/** Floating bar with two destinations at each side of the Create button. The light travels to the active one. */
export function DockBar({ items, onCreate, label }: { items: DockItem[]; onCreate: () => void; label: string }) {
  const theme = useTheme(), insets = useSafeAreaInsets();
  const [width, setWidth] = useState(0);
  const cell = width / 5;
  const active = items.findIndex((item) => item.active);
  const slot = active < 2 ? active : active + 1;
  const [from] = useState(() => lastSlot.get(label) ?? slot);
  const travelled = useSharedValue(from);
  useEffect(() => {
    lastSlot.set(label, slot);
    travelled.set(withSpring(slot, springs.smooth));
  }, [label, slot, travelled]);
  const light = useAnimatedStyle(() => ({ transform: [{ translateX: travelled.get() * cell }] }));
  const cells = [items[0], items[1], null, items[2], items[3]];
  return (
    <View pointerEvents="box-none" style={{ alignItems: "center", paddingHorizontal: 14, paddingBottom: Math.max(10, insets.bottom + 4) }}>
      <Glass
        overlay
        role="navigation"
        accessibilityLabel={label}
        radius={theme.corners === "sharp" ? theme.radius.lg : HEIGHT / 2}
        onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
        style={{ width: "100%", maxWidth: 430, height: HEIGHT, flexDirection: "row", alignItems: "center" }}
      >
        {cell > 0 && active >= 0 && (
          <Animated.View pointerEvents="none" style={[{ position: "absolute", left: 0, top: 0, bottom: 0, width: cell, alignItems: "center", justifyContent: "center" }, light]}>
            <View
              style={[
                { position: "absolute", width: 86, height: 86, borderRadius: 43 },
                gradient(`radial-gradient(circle at 50% 50%, ${withAlpha(theme.accent, 0.5 * theme.glow)} 0%, ${withAlpha(theme.accent, 0)} 70%)`),
              ]}
            />
            <View style={{ width: 50, height: 50, borderRadius: theme.corners === "sharp" ? theme.radius.md : 25, backgroundColor: theme.wash }} />
          </Animated.View>
        )}
        {cells.map((item) =>
          item ? (
            <Press
              key={item.key}
              label={item.news ? `${item.label}, ${item.news}` : item.label}
              role="tab"
              selected={item.active}
              haptic="select"
              pressScale={0.88}
              hint={item.hint}
              onPress={item.onPress}
              onLongPress={item.onLongPress}
              style={{ flex: 1, height: HEIGHT, alignItems: "center", justifyContent: "center", gap: 2 }}
            >
              <View>
                {item.picture ?? <Icon name={item.icon} size={22} color={item.active ? theme.accentInk : theme.inkMuted} strokeWidth={item.active ? 2.3 : 1.8} />}
                <SignalMark signal={item.signal} style={{ position: "absolute", ...(item.signal?.calls ? { top: -8, left: 13 } : { top: -4, right: -6 }) }} />
              </View>
              <T variant="micro" color={item.active ? theme.ink : theme.inkFaint} numberOfLines={1} maxFontSizeMultiplier={1.2}>
                {item.label}
              </T>
            </Press>
          ) : (
            <View key="create" style={{ flex: 1, alignItems: "center" }}>
              <Press
                label="Crear"
                haptic="press"
                pressScale={0.86}
                onPress={onCreate}
                style={[
                  { width: 50, height: 50, borderRadius: theme.corners === "sharp" ? theme.radius.md : 25, alignItems: "center", justifyContent: "center", backgroundColor: theme.accent },
                  accentGradient(theme),
                  { boxShadow: `${glowShadow(theme, 1) || "0 0 0 transparent"}, inset 0 1px 0 rgba(255, 255, 255, 0.4)` },
                ]}
              >
                <Icon name="plus" size={25} color={theme.onAccent} strokeWidth={2.4} />
              </Press>
            </View>
          ),
        )}
      </Glass>
    </View>
  );
}
