import { useEffect, useRef, useState, type ReactNode, type Ref } from "react";
import { Platform, ScrollView, StyleSheet, TextInput, View, type StyleProp, type TextInputProps, type ViewStyle } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, { useAnimatedStyle, useDerivedValue, useSharedValue, withSpring, withTiming } from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";
import { contrastInk, hexHsv, hsvHex, hueColor, validHex, withAlpha, type Hsv } from "@nhur/ui";
import { useText } from "@/i18n";
import { IconButton } from "./button";
import { accentGradient, gradient } from "./gradient";
import { Icon, type IconName } from "./icon";
import { durations, springs } from "./motion";
import { Press } from "./press";
import { T } from "./text";
import { useSheetDrag } from "./sheet";
import { useFonts, useLetterScale, useTextScale, useTheme } from "./theme";

const web = Platform.OS === "web";
/** Keyboard handler for browsers. Returns nothing elsewhere, where the prop does not exist. */
const onKeys = (handler: (key: string, event: KeyboardEvent) => boolean): object =>
  web
    ? {
        onKeyDown: (event: KeyboardEvent) => {
          if (handler(event.key, event)) event.preventDefault();
        },
      }
    : {};

/** Safari zooms the page when a focused field has text under 16 points. */
const FIELD_TEXT = 16;

export interface FieldProps extends Omit<TextInputProps, "style"> {
  label?: string;
  /** Read by screen readers when there is no visible label. */
  accessibilityLabel?: string;
  hint?: string;
  error?: string;
  icon?: IconName;
  right?: ReactNode;
  counter?: boolean;
  ref?: Ref<TextInput>;
  style?: StyleProp<ViewStyle>;
}
export function Field({ label, hint, error, icon, right, counter, multiline, style, onFocus, onBlur, ref, ...input }: FieldProps) {
  const theme = useTheme(), fonts = useFonts(), textScale = useTextScale();
  const focus = useSharedValue(0);
  const [focused, setFocused] = useState(false);
  const light = useAnimatedStyle(() => ({ opacity: focus.get() }));
  return (
    <View style={[{ gap: 7 }, style]}>
      {!!label && <T variant="label" tone="muted">{label}</T>}
      <View
        style={{
          flexDirection: "row",
          alignItems: multiline ? "flex-start" : "center",
          gap: 10,
          minHeight: 50,
          paddingHorizontal: 14,
          borderRadius: theme.radius.md,
          borderCurve: "continuous",
          borderWidth: 1,
          borderColor: error ? withAlpha(theme.danger, 0.7) : theme.line,
          backgroundColor: withAlpha(theme.scheme === "dark" ? theme.canvas : theme.raised, theme.scheme === "dark" ? 0.42 : 0.7),
        }}
      >
        <Animated.View
          style={[
            StyleSheet.absoluteFill,
            // Over the resting edge, so writing changes its colour and never draws a second one.
            { pointerEvents: "none", margin: -1, borderRadius: theme.radius.md, borderCurve: "continuous", borderWidth: 1, borderColor: withAlpha(error ? theme.danger : theme.accentInk, 0.62), backgroundColor: withAlpha(error ? theme.danger : theme.accent, 0.05), boxShadow: theme.glow ? `0 0 ${Math.round(20 * theme.glow)}px ${withAlpha(error ? theme.danger : theme.accent, 0.2 * theme.glow)}` : undefined },
            light,
          ]}
        />
        {icon && <View style={multiline && { paddingTop: 14 }}><Icon name={icon} size={18} color={focused ? theme.accentInk : theme.inkMuted} /></View>}
        <TextInput
          ref={ref}
          accessibilityLabel={input.accessibilityLabel ?? label}
          aria-invalid={error ? true : undefined}
          placeholderTextColor={theme.inkFaint}
          selectionColor={theme.accent}
          keyboardAppearance={theme.scheme}
          multiline={multiline}
          {...input}
          onFocus={(event) => {
            setFocused(true);
            focus.set(withTiming(1, { duration: durations.base }));
            onFocus?.(event);
          }}
          onBlur={(event) => {
            setFocused(false);
            focus.set(withTiming(0, { duration: durations.base }));
            onBlur?.(event);
          }}
          style={[
            { flex: 1, minWidth: 0, color: theme.ink, fontSize: FIELD_TEXT * textScale, lineHeight: 23 * textScale, paddingVertical: 12, fontFamily: fonts.regular },
            multiline && { minHeight: 96, textAlignVertical: "top" },
            web && ({ outlineStyle: "none", ...(multiline && { fieldSizing: "content", maxHeight: 420 }) } as object),
          ]}
        />
        {right}
      </View>
      {(!!error || !!hint || (counter && !!input.maxLength)) && (
        <View style={{ flexDirection: "row", gap: 12 }}>
          {!!error && <Icon name="alert" size={15} color={theme.danger} />}
          <T variant="caption" tone={error ? "danger" : "faint"} style={{ flex: 1 }} accessibilityLiveRegion={error ? "polite" : "none"}>
            {error || hint}
          </T>
          {counter && !!input.maxLength && (
            <T variant="caption" tone={(input.value ?? "").length >= input.maxLength * 0.9 ? "warning" : "faint"}>
              {(input.value ?? "").length}/{input.maxLength}
            </T>
          )}
        </View>
      )}
    </View>
  );
}
export function SearchField({ value, onChangeText, placeholder, ...input }: Omit<FieldProps, "icon" | "right" | "label">) {
  const { kit } = useText(), asks = placeholder ?? kit.search;
  return (
    <Field
      {...input}
      icon="search"
      accessibilityLabel={asks}
      placeholder={asks}
      value={value}
      onChangeText={onChangeText}
      autoCapitalize="none"
      returnKeyType="search"
      right={value ? <IconButton icon="close" label={kit.clearSearch} size="sm" onPress={() => onChangeText?.("")} /> : undefined}
    />
  );
}

export function Switch({ value, onChange, label, disabled }: { value: boolean; onChange: (value: boolean) => void; label: string; disabled?: boolean }) {
  const theme = useTheme();
  const on = useDerivedValue(() => withSpring(value ? 1 : 0, springs.snappy));
  // The knob stretches halfway, as if it had weight.
  const knob = useAnimatedStyle(() => {
    const at = on.get();
    return { transform: [{ translateX: at * 20 }, { scaleX: 1 + Math.max(0, Math.sin(at * Math.PI)) * 0.2 }] };
  });
  const light = useAnimatedStyle(() => ({ opacity: Math.min(1, Math.max(0, on.get())) }));
  return (
    <Press
      label={label}
      role="switch"
      haptic="select"
      selected={value}
      disabled={disabled}
      pressScale={0.94}
      hitSlop={8}
      onPress={() => onChange(!value)}
      style={{ width: 50, height: 30, borderRadius: 15, padding: 3, backgroundColor: theme.fill, boxShadow: `inset 0 0 0 1px ${theme.lineStrong}` }}
    >
      <Animated.View style={[StyleSheet.absoluteFill, { borderRadius: 15, boxShadow: `0 0 ${Math.round(16 * theme.glow)}px ${withAlpha(theme.accent, 0.5 * theme.glow)}` }, accentGradient(theme), light]} />
      <Animated.View style={[{ width: 24, height: 24, borderRadius: 12, backgroundColor: "#FFFFFF", boxShadow: "0 2px 6px rgba(0, 0, 0, 0.35)" }, knob]} />
    </Press>
  );
}

const SEGMENT = 74;
/** Room that a letter takes in a cell, on average. */
const LETTER = 7.6;
/** Mounted once the widths are known, so it opens in its place and only travels when the choice changes. */
function Pill({ index, cell }: { index: number; cell: number }) {
  const theme = useTheme();
  const position = useDerivedValue(() => withSpring(index, springs.smooth));
  const slide = useAnimatedStyle(() => ({ transform: [{ translateX: position.get() * cell }] }));
  return (
    <Animated.View
      style={[
        { position: "absolute", top: 0, bottom: 0, left: 0, width: cell, borderRadius: Math.max(2, theme.radius.md - 4), borderCurve: "continuous", backgroundColor: theme.washStrong, borderWidth: 1, borderColor: withAlpha(theme.accent, 0.5), boxShadow: `inset 0 1px 0 ${theme.glassHighlight}, 0 0 ${Math.round(16 * theme.glow)}px ${withAlpha(theme.accent, 0.28 * theme.glow)}` },
        slide,
      ]}
    />
  );
}
/** One choice among a few. When they do not fit, the row scrolls instead of cutting the names. */
export function Segmented<V extends string>({ options, value, onChange, label }: { options: readonly { value: V; label: string; icon?: IconName }[]; value: V; onChange: (value: V) => void; label: string }) {
  const theme = useTheme(), letters = useLetterScale();
  // Every cell has room for the longest name. If they do not fit together, the row scrolls.
  const least = Math.max(SEGMENT, Math.max(...options.map((option) => option.label.length)) * LETTER * letters + 18);
  const scroller = useRef<ScrollView>(null), row = useRef<View>(null);
  const [frame, setFrame] = useState(0), [content, setContent] = useState(0);
  const index = Math.max(0, options.findIndex((option) => option.value === value));
  const cell = content / options.length, overflows = content > frame + 1;
  useEffect(() => {
    if (overflows) scroller.current?.scrollTo({ x: index * cell - (frame - cell) / 2, animated: true });
  }, [cell, frame, index, overflows]);
  const move = (key: string) => {
    const last = options.length - 1;
    const next = key === "ArrowRight" ? (index === last ? 0 : index + 1) : key === "ArrowLeft" ? (index === 0 ? last : index - 1) : key === "Home" ? 0 : key === "End" ? last : null;
    if (next === null) return false;
    onChange(options[next].value);
    (row.current as unknown as HTMLElement).querySelectorAll<HTMLElement>('[role="tab"]')[next].focus();
    return true;
  };
  return (
    <View style={{ borderRadius: theme.radius.md, borderCurve: "continuous", backgroundColor: theme.scheme === "dark" ? withAlpha(theme.canvas, 0.5) : theme.fill, borderWidth: 1, borderColor: theme.line, overflow: "hidden" }}>
      <ScrollView
        ref={scroller}
        horizontal
        scrollEnabled={overflows}
        nestedScrollEnabled={overflows}
        showsHorizontalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        onLayout={(event) => setFrame(event.nativeEvent.layout.width - 6)}
        contentContainerStyle={{ flexGrow: 1, padding: 3 }}
      >
        <View
          ref={row}
          accessibilityRole="tablist"
          accessibilityLabel={label}
          onLayout={(event) => setContent(event.nativeEvent.layout.width)}
          style={{ flexGrow: 1, flexDirection: "row" }}
          // eslint-disable-next-line react-hooks/refs -- the ref is read when a key is pressed
          {...onKeys(move)}
        >
          {cell > 0 && <Pill index={index} cell={cell} />}
          {options.map((option) => {
            const active = option.value === value;
            return (
              <Press key={option.value} role="tab" selected={active} focusable={active} label={option.label} onPress={() => onChange(option.value)} style={{ flexGrow: 1, flexBasis: 0, minWidth: least, minHeight: 40, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, paddingHorizontal: 6 }}>
                {/* With large text the words need the room. */}
                {option.icon && letters === 1 && frame / options.length >= least + 22 && <Icon name={option.icon} size={16} color={active ? theme.ink : theme.inkMuted} />}
                <T variant="caption" weight="semibold" tone={active ? "ink" : "muted"} numberOfLines={1} style={{ flexShrink: 1 }}>
                  {option.label}
                </T>
              </Press>
            );
          })}
        </View>
      </ScrollView>
    </View>
  );
}

const THUMB = 26;
export function Slider({ value, onChange, min = 0, max = 1, step = 0.01, label, track, format }: { value: number; onChange: (value: number) => void; min?: number; max?: number; step?: number; label: string; track?: string; format?: (value: number) => string }) {
  const theme = useTheme();
  const [width, setWidth] = useState(0);
  const usable = Math.max(1, width - THUMB);
  const ratio = Math.min(1, Math.max(0, (value - min) / (max - min || 1)));
  // While held, the thumb follows the finger. The value catches up in steps on its own.
  const held = useSharedValue(0), finger = useSharedValue(0), sent = useSharedValue(Number.NaN);
  const at = useDerivedValue(() => (held.get() > 0 ? finger.get() : withTiming(ratio, { duration: durations.fast })));
  const send = (x: number) => {
    "worklet";
    const spot = Math.min(1, Math.max(0, (x - THUMB / 2) / usable));
    finger.set(spot);
    const next = Math.min(max, Math.max(min, Number((Math.round((min + spot * (max - min)) / step) * step).toFixed(6))));
    if (next === sent.get()) return;
    sent.set(next);
    scheduleOnRN(onChange, next);
  };
  const pan = Gesture.Pan()
    .activeOffsetX([-3, 3])
    .failOffsetY([-14, 14])
    .onStart((event) => {
      sent.set(value);
      send(event.x);
      held.set(1);
    })
    .onUpdate((event) => send(event.x))
    .onFinalize(() => held.set(0));
  const tap = Gesture.Tap().onEnd((event) => {
    sent.set(value);
    send(event.x);
  });
  const grown = useDerivedValue(() => withSpring(held.get(), springs.snappy));
  const thumb = useAnimatedStyle(() => ({ transform: [{ translateX: at.get() * usable }, { scale: 1 + grown.get() * 0.18 }] }));
  const filled = useAnimatedStyle(() => ({ width: at.get() * usable + THUMB / 2 }));
  const set = (next: number) => onChange(Math.min(max, Math.max(min, Number((Math.round(next / step) * step).toFixed(6)))));
  const stride = Math.max(step, (max - min) / 20);
  const keys = (key: string, event: KeyboardEvent) => {
    const small = event.shiftKey ? stride : step >= (max - min) / 40 ? step : stride / 5;
    if (key === "ArrowRight" || key === "ArrowUp") set(value + Math.max(step, small));
    else if (key === "ArrowLeft" || key === "ArrowDown") set(value - Math.max(step, small));
    else if (key === "PageUp") set(value + stride * 2);
    else if (key === "PageDown") set(value - stride * 2);
    else if (key === "Home") set(min);
    else if (key === "End") set(max);
    else return false;
    return true;
  };
  // Assistive technology on phones only takes whole numbers.
  const spoken = web ? { min, max, now: value } : { min: Math.round(min * 100), max: Math.round(max * 100), now: Math.round(value * 100) };
  return (
    <View style={{ gap: 4 }}>
      <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 12 }}>
        <T variant="label" tone="muted" style={{ flexShrink: 1 }}>{label}</T>
        {format && <T variant="caption" weight="semibold" style={{ fontVariant: ["tabular-nums"] }}>{format(value)}</T>}
      </View>
      <GestureDetector gesture={Gesture.Race(pan, tap)} touchAction="pan-y">
        <View
          accessible
          role="slider"
          tabIndex={0}
          aria-label={label}
          aria-valuemin={spoken.min}
          aria-valuemax={spoken.max}
          aria-valuenow={spoken.now}
          aria-valuetext={format?.(value)}
          accessibilityActions={[{ name: "increment" }, { name: "decrement" }]}
          onAccessibilityAction={(event) => set(value + (event.nativeEvent.actionName === "increment" ? stride : -stride))}
          onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
          style={[{ height: 44, justifyContent: "center", borderRadius: 14 }, web && ({ cursor: "pointer" } as ViewStyle)]}
          {...onKeys(keys)}
        >
          <View style={[{ height: 10, borderRadius: 5, overflow: "hidden", backgroundColor: theme.fill, boxShadow: `inset 0 0 0 1px ${theme.line}` }, !!track && gradient(track)]}>
            {!track && <Animated.View style={[{ height: "100%", borderRadius: 5 }, accentGradient(theme, 90), filled]} />}
          </View>
          <Animated.View
            style={[
              { position: "absolute", left: 0, width: THUMB, height: THUMB, borderRadius: THUMB / 2, backgroundColor: "#FFFFFF", pointerEvents: "none", boxShadow: `0 2px 10px rgba(0, 0, 0, 0.45), 0 0 ${Math.round(18 * theme.glow)}px ${withAlpha(theme.accent, 0.5 * theme.glow)}` },
              thumb,
            ]}
          />
        </View>
      </GestureDetector>
    </View>
  );
}

const swatches = ["#8B5CF6", "#6366F1", "#3B82F6", "#06B6D4", "#14B8A6", "#22C55E", "#A3E635", "#FACC15", "#F97316", "#EF4444", "#EC4899", "#D946EF"];
/** Square of saturation and brightness, hue, code and quick swatches. Works with `#RRGGBB`. */
export function ColorPicker({ value, onChange, label, presets = swatches }: { value: string; onChange: (hex: string) => void; label: string; presets?: string[] }) {
  const theme = useTheme(), { color } = useText().kit;
  const [text, setText] = useState<string | null>(null);
  // Greys have no hue of their own, so the last one chosen is kept while the colour goes through them.
  const [picked, setPicked] = useState(() => ({ hex: value.toUpperCase(), hsv: hexHsv(value) }));
  if (picked.hex !== value.toUpperCase()) {
    const next = hexHsv(value);
    setPicked({ hex: value.toUpperCase(), hsv: next.saturation && next.value ? next : { ...next, hue: picked.hsv.hue } });
  }
  const { hsv } = picked;
  const pick = (next: Hsv) => {
    const hex = hsvHex(next);
    setPicked({ hex, hsv: next });
    if (hex !== value.toUpperCase()) onChange(hex);
  };
  return (
    <View style={{ gap: 14 }}>
      <Shade label={label} hsv={hsv} onChange={(saturation, brightness) => pick({ ...hsv, saturation, value: brightness })} />
      <Slider label={color.hue} value={Math.round(hsv.hue)} min={0} max={359} step={1} onChange={(hue) => pick({ ...hsv, hue })} format={(hue) => `${Math.round(hue)}°`} track={`linear-gradient(90deg, ${[0, 60, 120, 180, 240, 300, 359].map((h) => hueColor(h, 0.9, 0.56)).join(", ")})`} />
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
        <View style={{ width: 50, height: 50, borderRadius: theme.radius.sm, borderCurve: "continuous", backgroundColor: value, borderWidth: 1, borderColor: theme.lineStrong, boxShadow: `0 0 ${Math.round(20 * theme.glow)}px ${withAlpha(value, 0.6 * theme.glow)}` }} />
        <Field
          accessibilityLabel={color.code(label)}
          value={text ?? value.toUpperCase()}
          maxLength={7}
          autoCapitalize="characters"
          autoCorrect={false}
          onChangeText={(next) => {
            const hex = next && !next.startsWith("#") ? `#${next}`.slice(0, 7) : next;
            setText(hex);
            if (validHex(hex)) onChange(hex.toUpperCase());
          }}
          onBlur={() => setText(null)}
          style={{ flex: 1 }}
        />
      </View>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
        {presets.map((preset) => {
          const active = preset.toUpperCase() === value.toUpperCase();
          return (
            <Press key={preset} label={color.use(preset)} selected={active} hitSlop={5} onPress={() => onChange(preset.toUpperCase())} style={{ width: 36, height: 36, borderRadius: 18, alignItems: "center", justifyContent: "center", backgroundColor: preset, borderWidth: 2, borderColor: active ? theme.ink : withAlpha("#000000", 0.12) }}>
              {active && <Icon name="check" size={17} strokeWidth={3} color={contrastInk("#FFFFFF", preset)} />}
            </Press>
          );
        })}
      </View>
    </View>
  );
}
const SHADE = 172;
/** Saturation goes across and brightness goes up. */
function Shade({ label, hsv, onChange }: { label: string; hsv: Hsv; onChange: (saturation: number, value: number) => void }) {
  const theme = useTheme(), sheet = useSheetDrag(), { color } = useText().kit;
  const [width, setWidth] = useState(0);
  const held = useSharedValue(0), x = useSharedValue(0), y = useSharedValue(0);
  const across = useDerivedValue(() => (held.get() > 0 ? x.get() : withTiming(hsv.saturation, { duration: durations.fast })));
  const down = useDerivedValue(() => (held.get() > 0 ? y.get() : withTiming(1 - hsv.value, { duration: durations.fast })));
  const follow = (touchX: number, touchY: number) => {
    "worklet";
    x.set(Math.min(1, Math.max(0, touchX / Math.max(1, width))));
    y.set(Math.min(1, Math.max(0, touchY / SHADE)));
    scheduleOnRN(onChange, x.get(), 1 - y.get());
  };
  const hold = Gesture.Pan()
    .minDistance(0)
    .onStart((event) => {
      follow(event.x, event.y);
      held.set(1);
    })
    .onUpdate((event) => follow(event.x, event.y))
    .onFinalize(() => held.set(0));
  const gesture = sheet ? hold.blocksExternalGesture(sheet) : hold;
  const grown = useDerivedValue(() => withSpring(held.get(), springs.snappy));
  const thumb = useAnimatedStyle(() => ({ transform: [{ translateX: across.get() * width }, { translateY: down.get() * SHADE }, { scale: 1 + grown.get() * 0.3 }] }));
  const nudge = (saturation: number, brightness: number) =>
    onChange(Math.min(1, Math.max(0, hsv.saturation + saturation)), Math.min(1, Math.max(0, hsv.value + brightness)));
  const keys = (key: string, event: KeyboardEvent) => {
    const by = event.shiftKey ? 0.1 : 0.02;
    if (key === "ArrowRight") nudge(by, 0);
    else if (key === "ArrowLeft") nudge(-by, 0);
    else if (key === "ArrowUp") nudge(0, by);
    else if (key === "ArrowDown") nudge(0, -by);
    else return false;
    return true;
  };
  return (
    <GestureDetector gesture={gesture} touchAction="none">
      <View
        accessible
        role="slider"
        tabIndex={0}
        aria-label={color.shade(label)}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(hsv.value * 100)}
        aria-valuetext={color.shadeValue(Math.round(hsv.saturation * 100), Math.round(hsv.value * 100))}
        accessibilityActions={[{ name: "increment" }, { name: "decrement" }, { name: "vivid", label: color.vivid }, { name: "pale", label: color.pale }]}
        onAccessibilityAction={({ nativeEvent: { actionName } }) => (actionName === "vivid" ? nudge(0.1, 0) : actionName === "pale" ? nudge(-0.1, 0) : nudge(0, actionName === "increment" ? 0.1 : -0.1))}
        onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
        style={[{ height: SHADE, borderRadius: theme.radius.md, borderCurve: "continuous" }, web && ({ cursor: "crosshair" } as object)]}
        {...onKeys(keys)}
      >
        <View style={[StyleSheet.absoluteFill, { pointerEvents: "none", borderRadius: theme.radius.md, borderCurve: "continuous", backgroundColor: hsvHex({ hue: hsv.hue, saturation: 1, value: 1 }), boxShadow: `0 0 0 1px ${theme.lineStrong}` }, gradient("linear-gradient(0deg, rgba(0, 0, 0, 1), rgba(0, 0, 0, 0)), linear-gradient(90deg, rgba(255, 255, 255, 1), rgba(255, 255, 255, 0))")]} />
        <Animated.View style={[{ position: "absolute", left: -THUMB / 2, top: -THUMB / 2, width: THUMB, height: THUMB, borderRadius: THUMB / 2, borderWidth: 3, borderColor: "#FFFFFF", backgroundColor: hsvHex(hsv), pointerEvents: "none", boxShadow: "0 1px 8px rgba(0, 0, 0, 0.5)" }, thumb]} />
      </View>
    </GestureDetector>
  );
}
