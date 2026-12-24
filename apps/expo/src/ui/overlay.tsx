import { useEffect, useId, type PropsWithChildren, type ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { create } from "zustand";
import { ThemeProvider, useTheme } from "./theme";

const usePortals = create<{ layers: { id: string; node: ReactNode }[] }>(() => ({ layers: [] }));
/** Draws its children above every screen, keeping the theme of the place that opened them. */
export function Portal({ children }: PropsWithChildren) {
  const id = useId(), theme = useTheme();
  useEffect(() => {
    const node = <ThemeProvider theme={theme}>{children}</ThemeProvider>;
    usePortals.setState(({ layers }) => ({
      layers: layers.some((layer) => layer.id === id)
        ? layers.map((layer) => (layer.id === id ? { id, node } : layer))
        : [...layers, { id, node }],
    }));
  }, [children, id, theme]);
  useEffect(
    () => () => usePortals.setState(({ layers }) => ({ layers: layers.filter((layer) => layer.id !== id) })),
    [id],
  );
  return null;
}
/** Goes once, at the end of the root layout. */
export function PortalHost() {
  const layers = usePortals((state) => state.layers);
  return layers.map((layer) => (
    <View key={layer.id} pointerEvents="box-none" style={StyleSheet.absoluteFill}>
      {layer.node}
    </View>
  ));
}
