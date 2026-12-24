import { en } from "./en";
import { es, type Catalog } from "./es";
import { currentLanguage, languages, useLanguage, type Language } from "./language";

export * from "./language";
export type { Catalog };
export const catalogs: Record<Language, Catalog> = { es, en };

/** The texts of the app in the language of this person. */
export const useText = (): Catalog => catalogs[useLanguage()];
/** The same outside of a component, for a notice or an error. */
export const text = (): Catalog => catalogs[currentLanguage()];

const MINUTE = 60_000, HOUR = 60 * MINUTE, DAY = 24 * HOUR, MONTH = 30 * DAY;
export function formatFor(language: Language) {
  const { tag } = languages[language], { time } = catalogs[language];
  return {
    number: (value: number, options?: Intl.NumberFormatOptions) => value.toLocaleString(tag, options),
    date: (iso: string, options?: Intl.DateTimeFormatOptions) => new Date(iso).toLocaleDateString(tag, options),
    /** How long ago something happened. After a month it says the day. */
    ago(iso: string, now = Date.now()) {
      const elapsed = Math.max(0, now - Date.parse(iso));
      if (elapsed < MINUTE) return time.now;
      if (elapsed < HOUR) return time.minutes(Math.floor(elapsed / MINUTE));
      if (elapsed < DAY) return time.hours(Math.floor(elapsed / HOUR));
      return elapsed < MONTH ? time.days(Math.floor(elapsed / DAY)) : new Date(iso).toLocaleDateString(tag);
    },
  };
}
/** Numbers and dates the way they are written in the language of this person. */
export const useFormat = () => formatFor(useLanguage());
