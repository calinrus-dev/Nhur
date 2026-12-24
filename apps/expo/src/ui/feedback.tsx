import { useEffect, useState, type PropsWithChildren, type ReactNode } from "react";
import { AccessibilityInfo, Platform, StyleSheet, View, type DimensionValue, type StyleProp, type ViewStyle } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, { FadeInUp, FadeOutUp, interpolate, useAnimatedStyle, useDerivedValue, useSharedValue, withSpring, withTiming } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { scheduleOnRN } from "react-native-worklets";
import { create } from "zustand";
import { levelProgress } from "@nhur/domain";
import { legible, mixHex, withAlpha } from "@nhur/ui";
import { useText } from "@/i18n";
import { Button, type ButtonProps } from "./button";
import { Glass } from "./glass";
import { Halo, useGlowClock } from "./glow";
import { accentGradient } from "./gradient";
import { haptics } from "./haptics";
import { Icon, type IconName } from "./icon";
import { durations, springs } from "./motion";
import { Portal } from "./overlay";
import { Press } from "./press";
import { Sheet } from "./sheet";
import { T } from "./text";
import { useLetterScale, useTheme } from "./theme";

// ── Toasts ──────────────────────────────────────────────────────────────────
interface ToastMessage { id: number; text: string; tone: "info" | "success" | "error"; action?: { label: string; run: () => void } }
const useToasts = create<{ current: ToastMessage | null }>(() => ({ current: null }));
let sequence = 0;
const push = (tone: ToastMessage["tone"]) => (text: string, action?: ToastMessage["action"]) => {
  if (tone === "success") haptics.success();
  if (tone === "error") haptics.warning();
  useToasts.setState({ current: { id: ++sequence, text, tone, action } });
};
/** Short confirmation. Errors that need reading belong next to the control that failed. */
export const toast = { info: push("info"), success: push("success"), error: push("error") };
const dismiss = (id: number) => useToasts.setState((state) => (state.current?.id === id ? { current: null } : state));
export function ToastHost() {
  const insets = useSafeAreaInsets();
  const current = useToasts((state) => state.current);
  useEffect(() => {
    if (!current) return;
    // Android and the browser read the live region below.
    if (Platform.OS === "ios") AccessibilityInfo.announceForAccessibility(current.text);
    const timer = setTimeout(dismiss, Math.max(current.action || current.tone === "error" ? 5200 : 2800, current.text.length * 65), current.id);
    return () => clearTimeout(timer);
  }, [current]);
  return (
    <View accessibilityLiveRegion="polite" pointerEvents="box-none" style={[StyleSheet.absoluteFill, { alignItems: "center", paddingTop: insets.top + 10, paddingHorizontal: 16 }]}>
      {current && <Toast key={current.id} message={current} />}
    </View>
  );
}
/** Follows the finger and leaves when it is thrown upwards. */
function Toast({ message }: { message: ToastMessage }) {
  const theme = useTheme();
  const drag = useSharedValue(0);
  const ink = message.tone === "error" ? theme.danger : message.tone === "success" ? theme.success : theme.accentInk;
  const pan = Gesture.Pan()
    .activeOffsetY([-6, 6])
    .onUpdate((event) => drag.set(event.translationY < 0 ? event.translationY : event.translationY * 0.18))
    .onEnd((event) => {
      if (event.translationY < -22 || event.velocityY < -500) {
        drag.set(withTiming(-160, { duration: durations.base }));
        scheduleOnRN(dismiss, message.id);
      } else drag.set(withSpring(0, springs.snappy));
    });
  const follow = useAnimatedStyle(() => ({ opacity: interpolate(drag.get(), [-110, -20], [0, 1], "clamp"), transform: [{ translateY: drag.get() }] }));
  return (
    <Animated.View entering={theme.motion ? FadeInUp.springify().damping(20).stiffness(360) : undefined} exiting={FadeOutUp.duration(130)} style={{ maxWidth: 480 }}>
      <GestureDetector gesture={pan}>
        <Animated.View style={follow}>
          <Glass overlay glow={0.35} tint={message.tone === "info" ? undefined : ink} radius={theme.radius.lg} style={{ flexDirection: "row", alignItems: "center", gap: 11, minHeight: 54, paddingLeft: 11, paddingRight: message.action ? 6 : 18 }}>
            <View style={{ width: 32, height: 32, borderRadius: theme.corners === "sharp" ? theme.radius.sm : 16, alignItems: "center", justifyContent: "center", backgroundColor: withAlpha(ink, 0.17) }}>
              <Icon name={message.tone === "error" ? "alert" : message.tone === "success" ? "check" : "info"} size={17} strokeWidth={2.4} color={ink} />
            </View>
            <T variant="callout" weight="medium" style={{ flexShrink: 1, paddingVertical: 12 }}>{message.text}</T>
            {message.action && (
              <Button
                variant="ghost"
                size="sm"
                onPress={() => {
                  message.action?.run();
                  dismiss(message.id);
                }}
              >
                {message.action.label}
              </Button>
            )}
          </Glass>
        </Animated.View>
      </GestureDetector>
    </Animated.View>
  );
}

// ── Confirmation ────────────────────────────────────────────────────────────
interface Question { title: string; body: string; action: string; cancel?: string; danger?: boolean }
const useQuestion = create<{ question: Question | null; open: boolean; answer: (value: boolean) => void }>(() => ({ question: null, open: false, answer: () => {} }));
/** Asks before something hard to undo. Resolves to true only when the person accepts. */
export const confirm = (question: Question) =>
  new Promise<boolean>((resolve) =>
    useQuestion.setState({
      question,
      open: true,
      answer: (value) => {
        useQuestion.setState({ open: false });
        resolve(value);
      },
    }),
  );
export function ConfirmHost() {
  const { question, open, answer } = useQuestion(), { kit } = useText();
  if (!question) return null;
  return (
    <Sheet open={open} onClose={() => answer(false)} title={question.title}>
      <T tone="muted">{question.body}</T>
      <Button full variant={question.danger ? "danger" : "primary"} onPress={() => answer(true)}>{question.action}</Button>
      <Button full variant="glass" onPress={() => answer(false)}>{question.cancel ?? kit.cancel}</Button>
    </Sheet>
  );
}

// ── States ──────────────────────────────────────────────────────────────────
export function Skeleton({ width = "100%", height = 16, radius }: { width?: DimensionValue; height?: DimensionValue; radius?: number }) {
  const theme = useTheme(), { breath } = useGlowClock();
  const pulse = useAnimatedStyle(() => ({ opacity: 0.45 + breath.get() * 0.45 }));
  return <Animated.View aria-hidden style={[{ width, height, borderRadius: radius ?? theme.radius.xs, backgroundColor: theme.fill }, pulse]} />;
}
export function Empty({ icon, title, body, action }: { icon: IconName; title: string; body: string; action?: Pick<ButtonProps, "children" | "onPress" | "href" | "icon"> }) {
  const theme = useTheme();
  return (
    <View style={{ alignItems: "center", gap: 10, paddingVertical: 44, paddingHorizontal: 24 }}>
      <View style={{ width: 84, height: 84, alignItems: "center", justifyContent: "center", marginBottom: 6 }}>
        <Halo size={170} />
        <Glass radius={theme.radius.lg} style={{ width: 72, height: 72, alignItems: "center", justifyContent: "center" }}>
          <Icon name={icon} size={30} color={theme.accentInk} />
        </Glass>
      </View>
      <T variant="heading" align="center">{title}</T>
      <T variant="callout" tone="muted" align="center" style={{ maxWidth: 320 }}>{body}</T>
      {action && <Button {...action} style={{ alignSelf: "center", marginTop: 8 }} />}
    </View>
  );
}
export function Notice({ children, tone = "info", icon }: { children: ReactNode; tone?: "info" | "warning" | "danger" | "success"; icon?: IconName }) {
  const theme = useTheme();
  const ink = tone === "info" ? theme.accentInk : theme[tone];
  return (
    <View style={{ flexDirection: "row", gap: 10, padding: 13, borderRadius: theme.radius.md, borderWidth: 1, borderColor: withAlpha(tone === "info" ? theme.accent : theme[tone], 0.34), backgroundColor: withAlpha(tone === "info" ? theme.accent : theme[tone], 0.11) }}>
      <Icon name={icon ?? (tone === "danger" || tone === "warning" ? "alert" : tone === "success" ? "circleCheck" : "info")} size={18} color={ink} />
      <T variant="callout" style={{ flex: 1 }} accessibilityLiveRegion="polite">{children}</T>
    </View>
  );
}
export function Badge({ children, color, icon, style }: { children: ReactNode; color?: string; icon?: IconName; style?: StyleProp<ViewStyle> }) {
  const theme = useTheme();
  // White is asked for on pictures, where the canvas says nothing about what is behind.
  const ink = color === "#FFFFFF" ? color : color ? legible(color, [theme.raised, mixHex(theme.raised, color, 0.16)], 4.5) : theme.accentInk;
  return (
    <View style={[{ flexDirection: "row", alignItems: "center", alignSelf: "flex-start", gap: 4, minHeight: 21, paddingHorizontal: 8, borderRadius: theme.radius.xs, borderWidth: 1, borderColor: withAlpha(color ?? theme.accent, 0.5), backgroundColor: withAlpha(color ?? theme.accent, 0.16) }, style]}>
      {icon && <Icon name={icon} size={11} color={ink} strokeWidth={2.2} />}
      <T variant="micro" weight="semibold" color={ink} numberOfLines={1}>{children}</T>
    </View>
  );
}
export function Progress({ ratio, height = 7, label }: { ratio: number; height?: number; label: string }) {
  const [width, setWidth] = useState(0);
  const theme = useTheme();
  const filled = useDerivedValue(() => withSpring(Math.min(1, Math.max(0, ratio)) * width, springs.smooth));
  const bar = useAnimatedStyle(() => ({ width: Math.max(0, filled.get()) }));
  return (
    <View accessible role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(ratio * 100)} onLayout={(event) => setWidth(event.nativeEvent.layout.width)} style={{ height, borderRadius: height / 2, overflow: "hidden", backgroundColor: theme.fill }}>
      <Animated.View style={[{ height: "100%", borderRadius: height / 2 }, accentGradient(theme, 90), bar]} />
    </View>
  );
}
export function LevelBadge({ reputation, name, compact = false }: { reputation: number; name?: string; compact?: boolean }) {
  const { level } = levelProgress(reputation), { kit } = useText();
  return <Badge icon="star">{compact ? level : kit.level(level, name)}</Badge>;
}

// ── Structure ───────────────────────────────────────────────────────────────
export function Card({ children, onPress, label, glow, padded = true, style }: PropsWithChildren<{ onPress?: () => void; label?: string; glow?: number; padded?: boolean; style?: StyleProp<ViewStyle> }>) {
  const body = <Glass glow={glow} style={[{ gap: 12, overflow: "hidden" }, padded && { padding: 16 }, style]}>{children}</Glass>;
  return onPress ? <Press onPress={onPress} label={label} pressScale={0.98}>{body}</Press> : body;
}
export function Section({ title, subtitle, action, children }: PropsWithChildren<{ title: string; subtitle?: string; action?: ReactNode }>) {
  return (
    <View style={{ gap: 12 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12, minHeight: 34 }}>
        <View style={{ flex: 1, gap: 1 }}>
          <T variant="heading">{title}</T>
          {!!subtitle && <T variant="caption" tone="muted">{subtitle}</T>}
        </View>
        {action}
      </View>
      {children}
    </View>
  );
}
export interface RowProps {
  title: string;
  subtitle?: string;
  icon?: IconName;
  /** Replaces the icon. */
  left?: ReactNode;
  /** Replaces the chevron. `null` leaves nothing. */
  right?: ReactNode;
  onPress?: () => void;
  onLongPress?: () => void;
  danger?: boolean;
  selected?: boolean;
  disabled?: boolean;
}
export function Row({ title, subtitle, icon, left, right, onPress, onLongPress, danger = false, selected, disabled }: RowProps) {
  // With large letters what goes at the end moves under the text instead of squeezing it.
  const theme = useTheme(), large = useLetterScale() >= 1.3;
  const ink = danger ? theme.danger : theme.ink;
  const style: ViewStyle = { flexDirection: "row", flexWrap: large && right ? "wrap" : "nowrap", alignItems: "center", gap: 13, minHeight: 54, paddingVertical: 8, paddingHorizontal: 12, borderRadius: theme.radius.md, ...(selected ? { backgroundColor: theme.wash } : {}) };
  const body = (
    <>
      {left ?? (icon && (
        <View style={{ width: 38, height: 38, borderRadius: theme.radius.sm, alignItems: "center", justifyContent: "center", backgroundColor: danger ? withAlpha(theme.danger, 0.14) : theme.wash }}>
          <Icon name={icon} size={19} color={danger ? theme.danger : theme.accentInk} />
        </View>
      ))}
      <View style={[{ flex: 1, minWidth: 0, gap: 1 }, large && !!right && { flexBasis: "60%" }]}>
        <T variant="label" color={ink} numberOfLines={large ? undefined : 3}>{title}</T>
        {!!subtitle && <T variant="caption" tone="muted" numberOfLines={large ? undefined : 4}>{subtitle}</T>}
      </View>
      {right === undefined ? onPress && <Icon name="chevronRight" size={18} color={theme.inkFaint} /> : right}
    </>
  );
  return onPress || onLongPress ? (
    <Press onPress={onPress} onLongPress={onLongPress} label={subtitle ? `${title}. ${subtitle}` : title} selected={selected} disabled={disabled} pressScale={0.985} hoverStyle={{ backgroundColor: theme.wash }} style={style}>
      {body}
    </Press>
  ) : (
    <View style={style}>{body}</View>
  );
}
export function Divider({ label }: { label?: string }) {
  const theme = useTheme();
  const line = <View style={{ flex: 1, height: StyleSheet.hairlineWidth, backgroundColor: theme.lineStrong }} />;
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
      {line}
      {!!label && <T variant="caption" tone="faint">{label}</T>}
      {!!label && line}
    </View>
  );
}

export interface MenuAction { label: string; icon: IconName; onPress: () => void; danger?: boolean; hint?: string; disabled?: boolean }
/** Sheet with a list of actions about one thing. */
export function ActionSheet({ open, onClose, title, subtitle, actions, children }: PropsWithChildren<{ open: boolean; onClose: () => void; title?: string; subtitle?: string; actions: (MenuAction | false | null | undefined)[] }>) {
  return (
    <Sheet open={open} onClose={onClose} title={title} subtitle={subtitle}>
      {children}
      <View style={{ marginHorizontal: -8 }}>
        {actions.map((action) => action && (
          <Row key={action.label} title={action.label} subtitle={action.hint} icon={action.icon} danger={action.danger} disabled={action.disabled} right={null} onPress={() => { onClose(); action.onPress(); }} />
        ))}
      </View>
    </Sheet>
  );
}
export { Portal };
