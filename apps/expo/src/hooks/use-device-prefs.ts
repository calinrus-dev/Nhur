import { useEffect } from "react";
import { AppState } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { create } from "zustand";
import type { Effects } from "@nhur/ui";
import { useSocialSelector, useSocialStatus } from "@/features/social/social-context";

/** Choices and marks of this account on this device. They never travel to the server. */
export interface DevicePrefs {
  /** Last moment the app was in use, and the one before the current visit. */
  lastActive: number;
  since: number | null;
  /** Notices up to this date are read. The list holds the ones read one by one and those without a date. */
  noticesReadUntil: string;
  /** What was already there when this device started counting is not news. */
  noticesFrom: string;
  noticesRead: string[];
  /** Floating notices while another screen is open. */
  banners: boolean;
  /** Notices with the app closed. Null until the question is answered. */
  push: boolean | null;
  /** Null until this person chooses: meanwhile the device decides. */
  effects: Effects | null;
  textSize: "normal" | "large" | "largest" | "huge";
  /** Stronger lines and secondary text. */
  contrast: boolean;
  /** Days of the calendar, and those covered by the streak protector. */
  visitedDays: string[];
  protectedDays: string[];
  /** Panels that stay beside the screens: the menu outside of a Space, the menu inside one and its list. */
  panels: { outside: boolean; menu: boolean; list: boolean };
}
const initial: DevicePrefs = {
  lastActive: 0, since: null, noticesReadUntil: "", noticesFrom: "", noticesRead: [], banners: true, push: null, effects: null, textSize: "normal", contrast: false, visitedDays: [], protectedDays: [], panels: { outside: true, menu: false, list: false },
};
const FIRST_NEWS_MS = 3 * 86_400_000;
const AWAY_MS = 30 * 60_000;
const keyOf = (owner: string) => `nhur.device.${owner}`;
const useStore = create<{ owner: string | null; prefs: DevicePrefs }>(() => ({ owner: null, prefs: initial }));

export const useDevicePrefs = <T,>(selector: (prefs: DevicePrefs) => T): T => useStore((state) => selector(state.prefs));
/** Without an owner nothing has been read yet, and writing would erase what is stored. */
export const useDevicePrefsReady = () => useStore((state) => state.owner !== null);
export function changeDevicePrefs(change: (prefs: DevicePrefs) => Partial<DevicePrefs>) {
  const { owner, prefs } = useStore.getState();
  if (!owner) return;
  const next = { ...prefs, ...change(prefs) };
  useStore.setState({ prefs: next });
  void AsyncStorage.setItem(keyOf(owner), JSON.stringify(next)).catch(() => {});
}
export const forgetDevicePrefs = (owner: string) => {
  if (useStore.getState().owner === owner) useStore.setState({ owner: null, prefs: initial });
  return AsyncStorage.removeItem(keyOf(owner));
};
/** After a while away, what happened in between is what "since your last visit" talks about. */
const touch = () =>
  changeDevicePrefs(({ lastActive }) => {
    const now = Date.now();
    return { lastActive: now, ...(lastActive && now - lastActive > AWAY_MS ? { since: lastActive } : {}) };
  });

/** Goes once, in the root layout. */
export function DevicePrefsLoader() {
  const { ready } = useSocialStatus();
  const owner = useSocialSelector((s) => s.ownerId);
  useEffect(() => {
    if (!ready) return;
    let active = true;
    void AsyncStorage.getItem(keyOf(owner))
      .then((text) => (text ? (JSON.parse(text) as Partial<DevicePrefs>) : {}))
      .catch(() => ({}))
      .then((stored) => {
        if (!active) return;
        const from = new Date(Date.now() - FIRST_NEWS_MS).toISOString();
        useStore.setState({ owner, prefs: { ...initial, noticesReadUntil: from, noticesFrom: from, ...stored } });
        touch();
      });
    const timer = setInterval(() => AppState.currentState === "active" && touch(), 60_000);
    const back = AppState.addEventListener("change", (state) => state === "active" && touch());
    return () => {
      active = false;
      clearInterval(timer);
      back.remove();
      useStore.setState({ owner: null, prefs: initial });
    };
  }, [owner, ready]);
  return null;
}
