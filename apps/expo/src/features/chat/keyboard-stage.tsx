import { useCallback, useState, type ReactNode } from "react";
import { Keyboard, View } from "react-native";
import { KeyboardGestureArea } from "react-native-keyboard-controller";
import Animated, {
  useAnimatedReaction,
  useAnimatedStyle,
  useDerivedValue,
  useSharedValue,
  withDelay,
  withSpring,
  withTiming,
  type DerivedValue,
  type SharedValue,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { scheduleOnRN } from "react-native-worklets";
import { withAlpha } from "@nhur/ui";
import { durations, gradient, KeyboardGlow, springs, useKeyboard, useTheme } from "@/ui";

export const composerInputId = "nhur-composer";
/** Used until this device shows its keyboard for the first time. */
let knownHeight = 300;
const rememberHeight = (height: number) => {
  knownHeight = height;
};

export interface KeyboardStageState {
  /** Points that the conversation is raised, by the keyboard or by the panel that takes its place. */
  lift: DerivedValue<number>;
  /** 0 at rest, 1 while writing or choosing. */
  light: SharedValue<number>;
  /** 0 while the panel is put away: its top reaches under the system bar, where it would show. */
  shown: DerivedValue<number>;
  /** Room taken by the raised conversation once everything is still. */
  settled: number;
  panelHeight: number;
  inset: number;
  openPanel: () => void;
  closePanel: () => void;
  /** The field got or lost the cursor. */
  onFocus: (focused: boolean) => void;
}
/**
 * The keyboard and the panel share one number, so swapping them moves nothing: the panel waits
 * behind the keyboard at the same height and the conversation follows whichever is taller.
 */
export function useKeyboardStage(): KeyboardStageState {
  const inset = useSafeAreaInsets().bottom;
  const { height, progress } = useKeyboard();
  const panel = useSharedValue(0), focus = useSharedValue(0);
  const [keyboard, setKeyboard] = useState(() => knownHeight);
  const [settled, setSettled] = useState(0);
  const panelHeight = Math.max(220, keyboard - inset);
  const lift = useDerivedValue(() => Math.max(-height.get() - inset * progress.get(), panel.get(), 0));
  const light = useDerivedValue(() => Math.min(1, Math.max(progress.get(), focus.get(), panel.get() / panelHeight)));
  const shown = useDerivedValue(() => Math.min(1, panel.get() / 48));
  const learn = (next: number) => {
    rememberHeight(next);
    setKeyboard(next);
  };
  useAnimatedReaction(
    () => (progress.get() === 1 ? Math.round(-height.get()) : 0),
    (next, previous) => {
      if (next > 120 && next !== previous) scheduleOnRN(learn, next);
    },
  );
  useAnimatedReaction(
    () => (progress.get() === 0 || progress.get() === 1) && (panel.get() === 0 || panel.get() === panelHeight) ? Math.round(lift.get()) : -1,
    (next, previous) => {
      if (next >= 0 && next !== previous) scheduleOnRN(setSettled, next);
    },
  );
  // The list receives it: with another identity on each letter it would draw again while writing.
  const closePanel = useCallback(() => panel.set(withTiming(0, { duration: durations.base })), [panel]);
  return {
    lift,
    light,
    shown,
    settled,
    panelHeight,
    inset,
    openPanel: () => {
      // With the keyboard up the panel is already at its height, behind it.
      if (-height.get() > 60) panel.set(panelHeight);
      else panel.set(withSpring(panelHeight, { ...springs.smooth, overshootClamping: true }));
      Keyboard.dismiss();
    },
    closePanel,
    onFocus: (focused) => {
      focus.set(withTiming(focused ? 1 : 0, { duration: durations.slow }));
      // The keyboard covers the panel first. With a physical keyboard nothing does, and it just folds.
      if (focused) panel.set(withDelay(420, withTiming(0, { duration: durations.base })));
    },
  };
}

/** Conversation, composer and panel moving as one piece. */
export function KeyboardStage({ stage, list, composer, panel, onComposerHeight }: {
  stage: KeyboardStageState;
  list: ReactNode;
  composer: ReactNode;
  panel: ReactNode;
  onComposerHeight: (height: number) => void;
}) {
  const theme = useTheme();
  const { lift, shown, panelHeight, inset } = stage;
  const motion = useAnimatedStyle(() => ({ transform: [{ translateY: -lift.get() }] }));
  const presence = useAnimatedStyle(() => ({ opacity: shown.get() }));
  return (
    <View style={{ flex: 1, overflow: "hidden" }}>
      {/* Taller than the screen: the panel lives below the edge and stays inside touchable bounds. */}
      <Animated.View style={[{ position: "absolute", top: 0, left: 0, right: 0, bottom: -panelHeight }, motion]}>
        <View style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: panelHeight }}>
          <KeyboardGestureArea interpolator="ios" textInputNativeID={composerInputId} style={{ flex: 1 }}>
            {list}
          </KeyboardGestureArea>
        </View>
        <View pointerEvents="box-none" style={{ position: "absolute", left: 0, right: 0, bottom: panelHeight }}>
          <View
            pointerEvents="none"
            style={[
              { position: "absolute", left: 0, right: 0, bottom: 0, top: -28 },
              gradient(`linear-gradient(180deg, ${withAlpha(theme.canvas, 0)} 0%, ${withAlpha(theme.canvas, 0.86)} 42%, ${theme.canvas} 100%)`),
            ]}
          />
          <KeyboardGlow progress={stage.light} />
          <View onLayout={(event) => onComposerHeight(event.nativeEvent.layout.height)}>{composer}</View>
        </View>
        <Animated.View style={[{ position: "absolute", left: 0, right: 0, bottom: 0, height: panelHeight + inset }, presence]}>{panel}</Animated.View>
      </Animated.View>
    </View>
  );
}
