import { useEffect } from "react";
import { Platform } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { create } from "zustand";

/** `tag` is for dates and numbers. A language that is not `whole` still has screens in Spanish. */
export const languages = {
  es: { name: "Español", tag: "es-ES", whole: true },
  en: { name: "English", tag: "en-GB", whole: false },
} as const;
export type Language = keyof typeof languages;

const KEY = "nhur.language";
const useStore = create<{ language: Language }>(() => ({ language: "es" }));
export const useLanguage = () => useStore((state) => state.language);
/** Outside of a component. Inside one, `useLanguage` follows the change. */
export const currentLanguage = () => useStore.getState().language;
/** It belongs to the device and not to the account, because the door of the app also speaks. */
export function changeLanguage(language: Language) {
  useStore.setState({ language });
  void AsyncStorage.setItem(KEY, language).catch(() => {});
}
/** Goes once, in the root layout. */
export function LanguageLoader() {
  const language = useLanguage();
  useEffect(() => {
    void AsyncStorage.getItem(KEY).then((stored) => stored && Object.hasOwn(languages, stored) && useStore.setState({ language: stored as Language })).catch(() => {});
  }, []);
  useEffect(() => {
    if (Platform.OS === "web") document.documentElement.lang = language;
  }, [language]);
  return null;
}
