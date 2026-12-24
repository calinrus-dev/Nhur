import { err, ok, ValidationFailure, type Failure, type Result } from "@nhur/core";
import { isThemeSpec, type ThemeSpec } from "../social/theme-spec";

const prefix = "nhur-tema";
const missing = "-";
const colors = ["accent", "accentAlt", "canvas"] as const;
const words = ["backdrop", "glass", "corners", "font", "bubble", "bubbleFill"] as const;
const numbers = ["glow", "backdropDim", "backdropBlur"] as const;
const parts = 2 + colors.length + words.length + numbers.length + 1;

/** Text anybody can paste in another Space. Private pictures stay out: nobody else could open them. */
export function encodeTheme(theme: ThemeSpec): string {
  const image = theme.backdropImage;
  return [
    prefix,
    "1",
    ...colors.map((key) => theme[key]?.slice(1).toUpperCase() ?? missing),
    ...words.map((key) => theme[key] ?? missing),
    ...numbers.map((key) => (theme[key] === undefined ? missing : String(Math.round(theme[key] * 100)))),
    image && /^(asset:|https:)/.test(image) ? encodeURIComponent(image) : missing,
  ].join(":");
}

export function decodeTheme(code: string): Result<ThemeSpec, Failure> {
  const invalid = () => err(new ValidationFailure("Ese código no es un tema de Nhur. Cópialo entero y prueba otra vez."));
  const found = code.match(/nhur-tema:\S+/)?.[0].split(":");
  if (!found || found[1] !== "1" || found.length !== parts) return invalid();
  const values = found.slice(2);
  const theme: Record<string, unknown> = {};
  colors.forEach((key, index) => {
    if (values[index] !== missing) theme[key] = `#${values[index]}`;
  });
  words.forEach((key, index) => {
    const value = values[colors.length + index];
    if (value !== missing) theme[key] = value;
  });
  numbers.forEach((key, index) => {
    const value = values[colors.length + words.length + index];
    if (value !== missing) theme[key] = Number(value) / 100;
  });
  const image = values[values.length - 1];
  try {
    theme.backdropImage = image === missing ? null : decodeURIComponent(image);
  } catch {
    return invalid();
  }
  return isThemeSpec(theme) ? ok(theme) : invalid();
}
