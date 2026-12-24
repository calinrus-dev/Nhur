import { Easing, FadeIn, FadeInDown, FadeOut, LinearTransition, type WithSpringConfig } from "react-native-reanimated";

/** Shared physics, so every surface of the app moves the same way. */
export const springs = {
  /** Presses, toggles and small feedback. */
  snappy: { stiffness: 680, damping: 36, mass: 0.6 },
  /** Sheets, panels, the dock indicator. */
  smooth: { stiffness: 400, damping: 35, mass: 0.8 },
  /** Arrivals that deserve attention: reactions, badges, new messages. */
  bouncy: { stiffness: 460, damping: 19, mass: 0.7 },
} satisfies Record<string, WithSpringConfig>;

export const durations = { fast: 100, base: 170, slow: 300 } as const;
export const easeOut = Easing.bezier(0.16, 1, 0.3, 1);

/** One choreography for the whole app. Pass nothing instead when `theme.motion` is off. */
export const moves = {
  /** A block or a row that arrives. Neighbours give their `index` and come in order. */
  enter: (index = 0) => FadeInDown.delay(Math.min(index, 6) * 32).springify().damping(24).stiffness(330).mass(0.8),
  /** Content that replaces another, such as the page of a tab. */
  swap: FadeIn.duration(durations.base),
  leave: FadeOut.duration(durations.fast),
  /** Neighbours that make room. */
  settle: LinearTransition.springify().damping(30).stiffness(340).mass(0.8),
};
