import { useSyncExternalStore } from "react";
import { AccessibilityInfo } from "react-native";
// One platform listener shared by avatars, navigation, coins and message themes.
let reduced = true;
const listeners = new Set<() => void>();
let subscription:
  | ReturnType<typeof AccessibilityInfo.addEventListener>
  | undefined;
function publish(value: boolean) {
  if (reduced === value) return;
  reduced = value;
  for (const listener of listeners) listener();
}
function subscribe(listener: () => void) {
  listeners.add(listener);
  if (listeners.size === 1) {
    subscription = AccessibilityInfo.addEventListener(
      "reduceMotionChanged",
      publish,
    );
    void AccessibilityInfo.isReduceMotionEnabled()
      .then(publish)
      .catch(() => {});
  }
  return () => {
    listeners.delete(listener);
    if (!listeners.size) {
      subscription?.remove();
      subscription = undefined;
    }
  };
}
const snapshot = () => reduced,
  serverSnapshot = () => true;
export function useReducedMotion() {
  return useSyncExternalStore(subscribe, snapshot, serverSnapshot);
}
