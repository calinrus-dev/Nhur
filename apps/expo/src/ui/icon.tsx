import { icons, type IconName } from "./icons";
import { useTheme } from "./theme";

export type { IconName };
/** On web an unpositioned drawing would sit under the glass that fills its button. */
const layer = { position: "relative" } as const;
export function Icon({
  name,
  size = 20,
  color,
  strokeWidth = 1.8,
  filled = false,
}: {
  name: IconName;
  size?: number;
  color?: string;
  strokeWidth?: number;
  filled?: boolean;
}) {
  const theme = useTheme();
  const Glyph = icons[name];
  const ink = color ?? theme.inkMuted;
  return <Glyph size={size} color={ink} strokeWidth={strokeWidth} fill={filled ? ink : "none"} style={layer} />;
}
