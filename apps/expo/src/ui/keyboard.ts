import { useEffect } from "react";
import { Platform } from "react-native";
import { useReanimatedKeyboardAnimation } from "react-native-keyboard-controller";
import { useSharedValue, withTiming, type SharedValue } from "react-native-reanimated";
import { durations, easeOut } from "./motion";

interface Keyboard {
  /** Space it takes, as a negative offset ready for `translateY`. */
  height: SharedValue<number>;
  /** 0 closed, 1 open. */
  progress: SharedValue<number>;
}
const editable = (node: EventTarget | null) => node instanceof HTMLElement && node.matches("input:not([type=checkbox], [type=radio], [type=range], [type=file]), textarea, [contenteditable=true]");
/** Browsers have no keyboard events: writing counts as open, and the visible area tells how much it covers. */
function useBrowserKeyboard(): Keyboard {
  const height = useSharedValue(0), progress = useSharedValue(0);
  useEffect(() => {
    const move = (open: boolean) => progress.set(withTiming(open ? 1 : 0, { duration: durations.slow, easing: easeOut }));
    const enter = (event: FocusEvent) => editable(event.target) && move(true);
    const leave = (event: FocusEvent) => !editable(event.relatedTarget) && move(false);
    const view = window.visualViewport;
    const measure = () => {
      if (!view) return;
      const covered = view.scale === 1 ? window.innerHeight - view.height - view.offsetTop : 0;
      height.set(withTiming(covered > 80 ? -covered : 0, { duration: durations.base, easing: easeOut }));
    };
    document.addEventListener("focusin", enter);
    document.addEventListener("focusout", leave);
    view?.addEventListener("resize", measure);
    view?.addEventListener("scroll", measure);
    return () => {
      document.removeEventListener("focusin", enter);
      document.removeEventListener("focusout", leave);
      view?.removeEventListener("resize", measure);
      view?.removeEventListener("scroll", measure);
    };
  }, [height, progress]);
  return { height, progress };
}
/** Position of the on-screen keyboard, frame by frame, on every platform. */
export const useKeyboard: () => Keyboard = Platform.OS === "web" ? useBrowserKeyboard : useReanimatedKeyboardAnimation;
