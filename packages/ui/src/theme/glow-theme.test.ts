import { backdropKinds, glassLevels, themePresets } from "@nhur/domain";
import { colorHsl, contrastRatio, hexHsv, hexToRgb, hsvHex, legible } from "./color";
import { globalThemeSpec, lightLimit, mixHex, resolveGlowTheme } from "./glow-theme";

const light = { effects: { glass: true, glow: true, motion: false }, reduceMotion: false } as const;
const eitherWay = [false, true];
const everyEffect = eitherWay.flatMap((glass) => eitherWay.flatMap((glow) => eitherWay.map((motion) => ({ glass, glow, motion }))));
const picks = ["#000000", "#FFFFFF", "#808080", "#FACC15", "#1E1B4B", "#FF0000", "#0000FF", "#00FF00", "#F5E6D3", "#7F1D1D", "#EC4899"];

it("keeps text readable whatever canvas and accents a community picks", () => {
  for (const canvas of picks) for (const accent of picks) for (const accentAlt of picks) {
    const theme = resolveGlowTheme([{ canvas, accent, accentAlt }], light);
    for (const surface of [theme.canvas, theme.surface, theme.raised]) {
      expect(contrastRatio(theme.ink, surface)).toBeGreaterThanOrEqual(7);
      for (const ink of [theme.inkMuted, theme.inkFaint, theme.accentInk, theme.accentAltInk, theme.success, theme.warning, theme.danger])
        expect(contrastRatio(ink, surface)).toBeGreaterThanOrEqual(4.5);
    }
    expect(contrastRatio(theme.accentInk, mixHex(theme.canvas, theme.accent, 0.16))).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(theme.ink, mixHex(theme.canvas, theme.accent, 0.3))).toBeGreaterThanOrEqual(4.5);
    for (const end of [theme.accent, theme.accentAlt]) expect(contrastRatio(theme.onAccent, end)).toBeGreaterThanOrEqual(4.5);
    const alpha = lightLimit(theme, theme.accent, 0.6);
    expect(contrastRatio(theme.inkMuted, mixHex(theme.canvas, theme.accent, alpha))).toBeGreaterThanOrEqual(4.4);
  }
});
it("inverts ink and lines on a light canvas and leaves the Global look as designed", () => {
  const day = resolveGlowTheme([{ canvas: "#F5E6D3" }], light);
  expect(day.scheme).toBe("light");
  expect(contrastRatio(day.ink, "#000000")).toBeLessThan(2);
  const night = resolveGlowTheme([], light);
  expect(night).toMatchObject({ scheme: "dark", accent: globalThemeSpec.accent, accentAlt: globalThemeSpec.accentAlt });
});
it("lets accessibility win over any theme", () => {
  for (const backdrop of backdropKinds) for (const glass of glassLevels)
    expect(resolveGlowTheme([{ backdrop, glass, glow: 1 }], { effects: { glass: false, glow: false, motion: false }, reduceMotion: true })).toMatchObject({ motion: false, glow: 0, glass: "none", backdrop: { kind: "plain" } });
});
it("never lets a place turn on what a person turned off", () => {
  for (const effects of everyEffect) {
    const theme = resolveGlowTheme([{ backdrop: "embers", glass: "heavy", glow: 1 }], { effects, reduceMotion: false });
    expect({ glass: theme.glass !== "none", glow: theme.glow > 0, motion: theme.motion }).toEqual(effects);
    expect(theme.backdrop.kind).toBe(effects.glow || effects.motion ? "embers" : "plain");
  }
});
it("reads in every preset with each of the eight combinations", () => {
  for (const { id, theme: spec } of themePresets) for (const effects of everyEffect) {
    const theme = resolveGlowTheme([spec], { effects, reduceMotion: false });
    const worst = Math.min(...[theme.canvas, theme.surface, theme.raised].flatMap((surface) => [theme.ink, theme.inkMuted, theme.inkFaint, theme.accentInk, theme.accentAltInk].map((ink) => contrastRatio(ink, surface))));
    expect({ id, effects, reads: worst >= 4.5 }).toEqual({ id, effects, reads: true });
  }
});
it("says when nobody chose a letter, so the one of Nhur is used", () => {
  expect(resolveGlowTheme([{ accent: "#FF0000" }], light).font).toBe("base");
  expect(resolveGlowTheme([{ font: "outfit" }, null], light).font).toBe("outfit");
});
it("round-trips colours through the picker and moves them only when needed", () => {
  for (const hex of picks) expect(hsvHex(hexHsv(hex))).toBe(hex);
  expect(legible("#FFFFFF", ["#000000"], 7)).toBe("#FFFFFF");
});

it("keeps the accents of every preset and adapts the ink on them", () => {
  for (const { id, theme: spec } of themePresets) {
    const theme = resolveGlowTheme([spec], light);
    // Only the blue and red of `notebook` share no ink, and its blue gives way by a hair.
    if (id !== "notebook") expect({ id, accent: theme.accent, accentAlt: theme.accentAlt }).toEqual({ id, accent: spec.accent, accentAlt: spec.accentAlt });
    expect(contrastRatio(theme.accent, spec.accent)).toBeLessThan(1.1);
    for (const end of [theme.accent, theme.accentAlt]) expect(contrastRatio(theme.onAccent, end)).toBeGreaterThanOrEqual(4.5);
  }
});
it("writes on golds and pastels with a deep ink of their hue, never white", () => {
  for (const accent of ["#FACC15", "#F2A541", "#E08A2E", "#F7C66B", "#F48FB1", "#7FD8FF"]) {
    const { onAccent } = resolveGlowTheme([{ accent, accentAlt: accent }], light);
    expect(contrastRatio(onAccent, "#000000")).toBeLessThan(2);
    expect(Math.abs(colorHsl(onAccent).hue - colorHsl(accent).hue)).toBeLessThan(6);
  }
});
it("reads over floating glass even when nothing blurs a bright picture behind it", () => {
  for (const { theme: spec } of themePresets) for (const motion of eitherWay) {
    const theme = resolveGlowTheme([spec], { effects: { glass: true, glow: true, motion }, reduceMotion: false });
    if (theme.glass === "none") continue;
    const [r, g, b, alpha] = theme.glassOverlay.match(/[\d.]+/g)!.map(Number);
    const behind = hexToRgb(theme.scheme === "dark" ? "#FFFFFF" : "#000000");
    const bar = "#" + [r, g, b].map((channel, i) => Math.round(channel * alpha + behind[i] * (1 - alpha)).toString(16).padStart(2, "0")).join("");
    for (const ink of [theme.ink, theme.inkMuted, theme.inkFaint, theme.accentInk]) expect(contrastRatio(ink, bar)).toBeGreaterThanOrEqual(4.4);
  }
});
