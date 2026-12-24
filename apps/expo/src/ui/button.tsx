import type { ReactNode } from "react";
import { ActivityIndicator, View, type StyleProp, type ViewStyle } from "react-native";
import type { Href } from "expo-router";
import { withAlpha } from "@nhur/ui";
import { useText } from "@/i18n";
import { Glass, glowShadow } from "./glass";
import { AccentFlow } from "./glow";
import { accentGradient } from "./gradient";
import { Icon, type IconName } from "./icon";
import { Press, type PressProps } from "./press";
import { T } from "./text";
import { useTheme } from "./theme";

const heights = { sm: 36, md: 46, lg: 54 } as const;
export interface ButtonProps extends Pick<PressProps, "onPress" | "onLongPress" | "disabled" | "hint" | "haptic" | "testID"> {
  children: string;
  variant?: "primary" | "glass" | "ghost" | "danger";
  size?: keyof typeof heights;
  icon?: IconName;
  iconRight?: IconName;
  loading?: boolean;
  full?: boolean;
  href?: Href;
  style?: StyleProp<ViewStyle>;
}
export function Button({ children, variant = "primary", size = "md", icon, iconRight, loading = false, full = false, disabled, style, ...press }: ButtonProps) {
  const theme = useTheme();
  const height = heights[size], radius = theme.corners === "sharp" ? theme.radius.md : height / 2;
  const ink = variant === "primary" ? theme.onAccent : variant === "danger" ? theme.danger : variant === "ghost" ? theme.accentInk : theme.ink;
  // The label keeps its room while loading, so the button does not change size.
  const content = loading ? "transparent" : ink;
  return (
    <Press
      {...press}
      label={children}
      disabled={disabled || loading}
      busy={loading}
      shine={variant === "primary" ? radius : undefined}
      style={[
        {
          minHeight: height,
          minWidth: height,
          paddingVertical: 4,
          borderRadius: radius,
          borderCurve: "continuous",
          paddingHorizontal: size === "sm" ? 14 : size === "md" ? 20 : 26,
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "center",
          gap: size === "sm" ? 6 : 9,
          alignSelf: full ? "stretch" : "flex-start",
        },
        variant === "primary" && [accentGradient(theme), { backgroundColor: theme.accent, boxShadow: theme.light === "reduced" ? undefined : `${glowShadow(theme, 0.7) || "0 0 0 transparent"}, inset 0 1px 0 rgba(255, 255, 255, 0.45), inset 0 -8px 16px rgba(255, 255, 255, 0.12)` }],
        variant === "danger" && { backgroundColor: withAlpha(theme.danger, 0.14), borderWidth: 1, borderColor: withAlpha(theme.danger, 0.36) },
        style,
      ]}
    >
      {variant === "primary" && <AccentFlow radius={radius} />}
      {variant === "glass" && <Glass radius={radius} lit={false} style={{ position: "absolute", inset: 0 }} />}
      {icon && <Icon name={icon} size={size === "sm" ? 15 : 18} color={content} strokeWidth={2.1} />}
      <T variant={size === "sm" ? "caption" : "label"} weight="semibold" color={content} align="center" numberOfLines={3} style={[{ flexShrink: 1 }, size === "lg" && { fontSize: 16 }]}>
        {children}
      </T>
      {iconRight && <Icon name={iconRight} size={size === "sm" ? 15 : 18} color={content} strokeWidth={2.1} />}
      {loading && <ActivityIndicator color={ink} style={{ position: "absolute", inset: 0 }} />}
    </Press>
  );
}

export interface IconButtonProps extends Omit<PressProps, "children" | "label"> {
  icon: IconName;
  label: string;
  size?: "sm" | "md" | "lg";
  variant?: "plain" | "glass" | "primary";
  color?: string;
  filled?: boolean;
  /** Small counter over the icon. */
  badge?: number;
}
export function IconButton({ icon, size = "md", variant = "plain", color, filled, selected, badge = 0, style, ...press }: IconButtonProps) {
  const theme = useTheme();
  const box = size === "sm" ? 34 : size === "md" ? 42 : 52;
  const ink = color ?? (variant === "primary" ? theme.onAccent : selected ? theme.accentInk : theme.ink);
  return (
    <Press
      hitSlop={size === "sm" ? 8 : 4}
      {...press}
      selected={selected}
      pressScale={0.88}
      shine={variant === "plain" ? undefined : box / 2}
      // The usual hover is a filter, and under one the glass stops blurring.
      hoverStyle={variant === "glass" ? { boxShadow: `0 0 18px ${theme.washStrong}` } : undefined}
      style={[
        { width: box, height: box, borderRadius: theme.corners === "sharp" ? theme.radius.md : box / 2, alignItems: "center", justifyContent: "center" },
        selected && variant === "plain" && { backgroundColor: theme.wash },
        variant === "primary" && [accentGradient(theme), { backgroundColor: theme.accent, boxShadow: theme.light === "reduced" ? undefined : `${glowShadow(theme, 0.8) || "0 0 0 transparent"}, inset 0 1px 0 rgba(255, 255, 255, 0.45)` }],
        style,
      ]}
    >
      {variant === "primary" && <AccentFlow radius={box / 2} />}
      {variant === "glass" && <Glass overlay radius={box / 2} lit={false} style={{ position: "absolute", inset: 0 }} />}
      <Icon name={icon} size={size === "sm" ? 17 : size === "md" ? 21 : 25} color={ink} filled={filled} />
      {badge > 0 && <Counter value={badge} style={{ position: "absolute", top: 1, right: 0 }} />}
    </Press>
  );
}
export function Counter({ value, style }: { value: number; style?: StyleProp<ViewStyle> }) {
  const theme = useTheme();
  return (
    <View style={[{ minWidth: 18, height: 18, borderRadius: 9, paddingHorizontal: 5, alignItems: "center", justifyContent: "center", backgroundColor: theme.accent }, accentGradient(theme), style]}>
      <T variant="micro" weight="display" tone="onAccent" allowFontScaling={false}>
        {value > 99 ? "99+" : value}
      </T>
    </View>
  );
}

export function Chip({ children, icon, selected = false, onPress, onRemove, color, style }: { children: ReactNode; icon?: IconName; selected?: boolean; onPress?: () => void; onRemove?: () => void; color?: string; style?: StyleProp<ViewStyle> }) {
  const theme = useTheme(), { kit } = useText();
  const ink = color ?? (selected ? theme.accentInk : theme.inkMuted);
  const box: ViewStyle = {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    minHeight: 36,
    paddingVertical: 4,
    paddingHorizontal: 14,
    borderRadius: theme.radius.pill,
    borderWidth: 1,
    borderColor: selected ? withAlpha(theme.accent, 0.6) : theme.line,
    backgroundColor: selected ? theme.wash : theme.glassFill,
  };
  const content = (
    <>
      {icon && <Icon name={icon} size={15} color={ink} />}
      <T variant="caption" weight="medium" color={ink} numberOfLines={2} style={{ flexShrink: 1 }}>
        {children}
      </T>
      {onRemove && <IconButton icon="close" label={kit.remove} size="sm" onPress={onRemove} style={{ width: 20, height: 20, marginRight: -6 }} color={ink} />}
    </>
  );
  return onPress ? (
    <Press onPress={onPress} selected={selected} hitSlop={{ top: 5, bottom: 5 }} style={[box, style]}>
      {content}
    </Press>
  ) : (
    <View style={[box, style]}>{content}</View>
  );
}
