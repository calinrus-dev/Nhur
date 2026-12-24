export const validHex = (value: string) => /^#[0-9a-f]{6}$/i.test(value);
export function hueColor(hue: number, saturation = .75, lightness = .65) {
  const a = saturation * Math.min(lightness,1-lightness);
  const f = (n: number) => { const k = (n + hue/30) % 12; return Math.round((lightness - a * Math.max(-1,Math.min(k-3,9-k,1))) * 255).toString(16).padStart(2,'0'); };
  return '#' + f(0) + f(8) + f(4);
}
export type Rgb = [number, number, number];

export function hexToRgb(hex: string): Rgb {
  if (!validHex(hex)) return [0, 0, 0];
  return [
    parseInt(hex.slice(1, 3), 16),
    parseInt(hex.slice(3, 5), 16),
    parseInt(hex.slice(5, 7), 16),
  ];
}

export function rgbHex([red, green, blue]: Rgb) {
  return "#" + [red, green, blue].map((channel) =>
    Math.round(Math.max(0, Math.min(255, channel))).toString(16).padStart(2, "0"),
  ).join("").toUpperCase();
}

export function colorHsl(hex: string) {
  const [r, g, b] = hexToRgb(hex).map((channel) => channel / 255);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const delta = max - min;
  const lightness = (max + min) / 2;
  if (!delta) return { hue: 0, saturation: 0, lightness };
  const hue = (max === r ? (g - b) / delta : max === g ? 2 + (b - r) / delta : 4 + (r - g) / delta) * 60;
  return {
    hue: (hue + 360) % 360,
    saturation: delta / (1 - Math.abs(2 * lightness - 1)),
    lightness,
  };
}

export function colorHue(hex: string) {
  return colorHsl(hex).hue;
}

/** WCAG relative luminance, from 0 to 1. */
export function luminance(hex: string) {
  const [r, g, b] = hexToRgb(hex).map((channel) => {
    const value = channel / 255;
    return value <= .04045 ? value / 12.92 : ((value + .055) / 1.055) ** 2.4;
  });
  return .2126 * r + .7152 * g + .0722 * b;
}
/** WCAG contrast between two colours, from 1 to 21. */
export function contrastRatio(a: string, b: string) {
  const first = luminance(a), second = luminance(b);
  return (Math.max(first, second) + .05) / (Math.min(first, second) + .05);
}
/** Same hue moved towards white or black only as far as needed to reach `ratio` over every background. */
export function legible(hex: string, backgrounds: string[], ratio: number) {
  const reads = (color: string) => backgrounds.every((background) => contrastRatio(color, background) >= ratio);
  if (reads(hex)) return hex;
  const worst = (color: string) => Math.min(...backgrounds.map((background) => contrastRatio(color, background)));
  const lighten = worst("#FFFFFF") >= worst("#000000");
  const { hue, saturation, lightness } = colorHsl(hex);
  for (let next = lightness; next >= 0 && next <= 1; next += lighten ? .02 : -.02) {
    const color = hueColor(hue, saturation, next).toUpperCase();
    if (reads(color)) return color;
  }
  return lighten ? "#FFFFFF" : "#000000";
}

export interface Hsv { hue: number; saturation: number; value: number }
export function hsvHex({ hue, saturation, value }: Hsv) {
  const channel = (offset: number) => {
    const k = (offset + hue / 60) % 6;
    return 255 * value * (1 - saturation * Math.max(0, Math.min(k, 4 - k, 1)));
  };
  return rgbHex([channel(5), channel(3), channel(1)]);
}
export function hexHsv(hex: string): Hsv {
  const channels = hexToRgb(hex).map((channel) => channel / 255);
  const value = Math.max(...channels);
  return { hue: colorHue(hex), saturation: value ? (value - Math.min(...channels)) / value : 0, value };
}

export function contrastInk(ink: string, background: string) {
  if (!validHex(background)) return readableInk(ink);
  const base = luminance(background);
  const text = luminance(ink);
  if (validHex(ink) && (Math.max(base, text) + .05) / (Math.min(base, text) + .05) >= 4.5)
    return ink;
  return (base + .05) / .05 > 1.05 / (base + .05) ? "#000000" : "#FFFFFF";
}

export function readableInk(hex: string) {
  if (!validHex(hex)) return '#EEECE5';
  const rgb = [1,3,5].map(i => parseInt(hex.slice(i,i+2),16));
  const light = rgb[0]*.2126+rgb[1]*.7152+rgb[2]*.0722;
  if (light >= 160) return hex;
  const blend = (160-light)/(255-light);
  return '#' + rgb.map(v => Math.round(v+(255-v)*blend).toString(16).padStart(2,'0')).join('');
}
