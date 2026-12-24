import Svg, { Path } from "react-native-svg";
import { Text, View } from "react-native";
import { colors, typography } from "@nhur/ui";
export function Brand({
  compact = false,
  size = 32,
}: {
  compact?: boolean;
  size?: number;
}) {
  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel="Nhur"
      style={{ flexDirection: "row", alignItems: "center", gap: 12 }}
    >
      <Svg
        width={size}
        height={size}
        viewBox="0 0 32 32"
        fill="none"
        aria-hidden
      >
        <Path
          d="M4 27V5h7l10 15V5h7v22h-7L11 12v15H4Z"
          fill={colors.text.primary}
        />
        <Path
          d="M4 5h7l17 22h-7L4 5Z"
          fill={colors.background.base}
          stroke={colors.text.primary}
          strokeWidth="1.3"
        />
      </Svg>
      {!!!compact && (
        <Text
          style={{
            ...typography.title,
            fontSize: 30,
            lineHeight: 36,
            letterSpacing: -1.7,
            color: colors.text.primary,
          }}
        >
          nhur.
        </Text>
      )}
    </View>
  );
}
