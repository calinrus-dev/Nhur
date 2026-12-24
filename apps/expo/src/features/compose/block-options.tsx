import type { ReactNode } from "react";
import { View } from "react-native";
import { ScrollRow } from "@/ui";
import { useCompose } from "./composer";

/** Settings of one block, under it and only while it is the one with the cursor. */
export function BlockOptions({ id, label = "Ajustes del bloque", children }: { id: string; label?: string; children: ReactNode }) {
  const active = useCompose((s) => s.active === id && !s.picked.length);
  return active ? <View style={{ paddingTop: 2 }}><ScrollRow label={label} bleed={0}>{children}</ScrollRow></View> : null;
}
