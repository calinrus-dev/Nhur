import { colorHsl, contrastInk, hueColor, rgbHex } from "./color";

it("round-trips fully saturated, achromatic, and intermediate colors through the mixer", () => {
  for (const hex of ["#FF0000", "#686868", "#79DAE8", "#000000", "#FFFFFF"]) {
    const { hue, saturation, lightness } = colorHsl(hex);
    expect(hueColor(hue, saturation, lightness).toUpperCase()).toBe(hex);
  }
  expect(rgbHex([-1, 127.6, 300])).toBe("#0080FF");
});

it("preserves readable ink and selects readable fallbacks on customized surfaces", () => {
  expect(contrastInk("#133588", "#FFFFFF")).toBe("#133588");
  expect(contrastInk("#FFFFFF", "#EEEEEE")).toBe("#000000");
  expect(contrastInk("#07080A", "#161A20")).toBe("#FFFFFF");
});
