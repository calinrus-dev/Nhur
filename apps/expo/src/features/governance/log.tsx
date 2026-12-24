import { useState } from "react";
import { View } from "react-native";
import type { LogLine, SocialSpace } from "@nhur/domain";
import { Badge, Button, Empty, Icon, T, useTheme } from "@/ui";
import { longDate, measureInfo } from "./labels";
import { useLog } from "./queries";

const PAGE = 30;
const lasts = ({ days }: LogLine) => (days === null ? "sin fecha de fin" : days ? `${days} ${days === 1 ? "día" : "días"}` : "");
/** What the team decides and with which rule. It never names the person. */
export function MeasureLog({ space }: { space: SocialSpace }) {
  const theme = useTheme(), lines = useLog(space.id);
  const [shown, setShown] = useState(PAGE);
  if (!lines.length) return <Empty icon="history" title="Todo en calma" body="Cuando el equipo tome una medida, aquí verás cuál y con qué norma." />;
  return (
    <View style={{ gap: 4 }}>
      <T variant="callout" tone="muted" style={{ paddingBottom: 8 }}>Qué medidas se toman y con qué norma. Nunca decimos sobre quién.</T>
      {lines.slice(0, shown).map((line) => (
        <View key={line.id} style={{ flexDirection: "row", gap: 13, paddingVertical: 11, borderBottomWidth: 1, borderBottomColor: theme.line }}>
          <Icon name={measureInfo[line.kind].icon} size={19} color={theme.accentInk} />
          <View style={{ flex: 1, gap: 2 }}>
            <T variant="label">{[measureInfo[line.kind].name === "Solo retirar" ? "Contenido retirado" : measureInfo[line.kind].name, lasts(line)].filter(Boolean).join(", ")}</T>
            <T variant="caption" tone="muted">{line.ruleTitle || "Sin una norma escrita que lo recoja"}</T>
          </View>
          <View style={{ alignItems: "flex-end", gap: 4 }}>
            <T variant="caption" tone="faint">{longDate(`${line.day}T12:00:00`)}</T>
            {line.outcome !== "standing" && <Badge>{line.outcome === "lifted" ? "Se retiró" : "Se rebajó"}</Badge>}
          </View>
        </View>
      ))}
      {lines.length > shown && <Button variant="glass" full onPress={() => setShown(shown + PAGE)}>Ver más</Button>}
    </View>
  );
}
