import type { StyleProp, ViewStyle } from "react-native";
import { View } from "react-native";
import { Counter, useTheme } from "@/ui";
import type { Signal } from "./unread";

/** Number when someone speaks to you, dot when there is only something new. */
export function SignalMark({ signal, style }: { signal?: Signal; style?: StyleProp<ViewStyle> }) {
  const theme = useTheme();
  if (!signal?.fresh) return null;
  if (signal.calls) return <Counter value={signal.calls} style={style} />;
  return <View style={[{ width: 12, height: 12, borderRadius: 6, borderWidth: 2, borderColor: theme.surface, backgroundColor: theme.accentInk }, style]} />;
}
