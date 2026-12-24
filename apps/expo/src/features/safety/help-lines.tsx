import { Linking, View } from "react-native";
import type { ReportCategory } from "@nhur/domain";
import { Row, toast } from "@/ui";

type Line = "112" | "024" | "116111" | "017";
const lines: Record<Line, { name: string; detail: string }> = {
  "112": { name: "112 · Emergencias", detail: "Si alguien corre peligro ahora mismo. A cualquier hora." },
  "024": { name: "024 · Conducta suicida", detail: "Si tú u otra persona estáis pensando en haceros daño." },
  "116111": { name: "116 111 · Infancia y adolescencia", detail: "Si eres menor y algo te preocupa, o te preocupa un menor." },
  "017": { name: "017 · Problemas en internet", detail: "Chantaje, fotos íntimas, engaños o cuentas robadas." },
};
export const allLines = Object.keys(lines) as Line[];
const urgent: Partial<Record<ReportCategory, Line[]>> = {
  minor_risk: ["112", "116111", "017"], self_harm: ["112", "024", "116111"], threat: ["112", "017"], illegal: ["112", "017"],
};
/** Who can help right now, for the reports that should not wait. */
export const urgentLines = (category: ReportCategory) => urgent[category];
/** Telephones of Spain. */
export function HelpLines({ only = allLines }: { only?: Line[] }) {
  return (
    <View style={{ marginHorizontal: -8 }}>
      {only.map((line) => (
        <Row key={line} icon="phone" title={lines[line].name} subtitle={lines[line].detail} onPress={() => void Linking.openURL(`tel:${line}`).catch(() => toast.info(`Marca ${lines[line].name.split(" · ")[0]} en tu teléfono.`))} />
      ))}
    </View>
  );
}
