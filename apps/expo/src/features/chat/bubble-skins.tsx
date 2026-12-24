import type { ReactNode } from "react";
import { StyleSheet, View, type ViewStyle } from "react-native";
import Svg, { Circle, Ellipse, G, Path } from "react-native-svg";
import { mixHex, withAlpha } from "@nhur/ui";
import type { ProductId } from "@/features/store/catalog";
import { gradient } from "@/ui";

export type SkinId = Extract<ProductId, `bubble-${string}`>;
interface Skin {
  /** Corners away from the author. The ones on their side close up inside a turn. */
  radius: number;
  joined: number;
  borderWidth: number;
  /** Colours of the body from top to bottom. */
  body: (background: string, color: string) => [string, string];
  /** Drawing inside the bubble, behind the text. */
  inside?: (color: string) => ReactNode;
  /** Piece hung on the upper corner, only on the first bubble of a turn. */
  charm?: (color: string) => ReactNode;
}
const layer = (style: ViewStyle) => <View style={[StyleSheet.absoluteFill, style]} />;
const wide = (height: number, viewBox: string, children: ReactNode, edge: "top" | "bottom" = "bottom") => (
  <View style={{ position: "absolute", left: 0, right: 0, height, [edge]: 0 }}>
    <Svg width="100%" height={height} viewBox={viewBox} preserveAspectRatio="none">{children}</Svg>
  </View>
);
const corner = (size: number, children: ReactNode, place: ViewStyle) => (
  <View style={[{ position: "absolute", width: size, height: size }, place]}>
    <Svg width={size} height={size} viewBox="0 0 40 40">{children}</Svg>
  </View>
);
const charm = (children: ReactNode) => <Svg width={26} height={26} viewBox="0 0 26 26">{children}</Svg>;
const lights = ["#FF6B6B", "#FFD166", "#7BE495", "#6EC6FF", "#FF9FF3", "#FFD166", "#FF6B6B"];

/** Every bubble of the collection has a silhouette, a light and a drawing of its own, not only a colour. */
export const skins: Record<SkinId, Skin> = {
  "bubble-halloween": {
    radius: 19, joined: 6, borderWidth: 1.25,
    body: (background, color) => [mixHex(background, "#120A1C", 0.45), mixHex(background, color, 0.16)],
    inside: (color) => (
      <>
        {layer(gradient(`radial-gradient(circle at 88% 0%, ${withAlpha(color, 0.34)} 0%, ${withAlpha(color, 0)} 46%)`))}
        {wide(13, "0 0 120 13", <Path d="M0 13 V9 L6 5 L9 9 L15 3 L18 9 L28 7 L33 10 L44 4 L49 9 L60 7 L66 2 L70 9 L82 6 L88 10 L97 4 L103 9 L112 6 L120 9 V13 Z" fill="#0B0612" opacity={0.5} />)}
      </>
    ),
    charm: (color) => charm(
      <>
        <Path d="M13 7 C13 4 15 3 17 2.5" stroke="#7BC47F" strokeWidth={2} strokeLinecap="round" fill="none" />
        <Ellipse cx={8.5} cy={15} rx={6} ry={7.5} fill="#E8833A" />
        <Ellipse cx={17.5} cy={15} rx={6} ry={7.5} fill="#E8833A" />
        <Ellipse cx={13} cy={15} rx={5.5} ry={8} fill={color} />
        <Path d="M8 13 L11 13 L9.5 10.5 Z M15 13 L18 13 L16.5 10.5 Z M7 16 L10 17 L11.5 16 L13 17.5 L14.5 16 L16 17 L19 16 C18 20.5 8 20.5 7 16 Z" fill="#2A1230" />
      </>,
    ),
  },
  "bubble-christmas": {
    radius: 17, joined: 6, borderWidth: 1.5,
    body: (background, color) => [mixHex(background, color, 0.08), mixHex(background, "#06150F", 0.3)],
    inside: () => (
      <View style={{ position: "absolute", top: 0, left: 14, right: 14, flexDirection: "row", justifyContent: "space-between" }}>
        {lights.map((color, index) => (
          <View key={index} style={{ width: 5, height: index % 2 ? 6 : 8, borderBottomLeftRadius: 3, borderBottomRightRadius: 3, backgroundColor: color, boxShadow: `0 1px 7px ${withAlpha(color, 0.9)}` }} />
        ))}
      </View>
    ),
    charm: (color) => charm(<Path d="M13 2 L16 9.4 L24 10 L17.9 15.1 L19.8 23 L13 18.7 L6.2 23 L8.1 15.1 L2 10 L10 9.4 Z" fill={color} stroke="#8A6A1E" strokeWidth={0.8} strokeLinejoin="round" />),
  },
  "bubble-beach": {
    radius: 23, joined: 9, borderWidth: 1,
    body: (background, color) => [background, mixHex(background, color, 0.12)],
    inside: (color) => (
      <>
        {wide(20, "0 0 120 20", <Path d="M0 9 C10 2 20 2 30 9 S50 16 60 9 S80 2 90 9 S110 16 120 9 V20 H0 Z" fill={color} opacity={0.16} />)}
        {wide(13, "0 0 120 13", (
          <>
            <Path d="M0 6 C10 11 20 11 30 6 S50 1 60 6 S80 11 90 6 S110 1 120 6 V13 H0 Z" fill={color} opacity={0.24} />
            <Path d="M0 6 C10 11 20 11 30 6 S50 1 60 6 S80 11 90 6 S110 1 120 6" fill="none" stroke="#FFFFFF" strokeWidth={0.9} opacity={0.5} />
          </>
        ))}
      </>
    ),
    charm: () => charm(
      <>
        <Path d="M13 22 C5 20 2 13 4 8 C7 3 19 3 22 8 C24 13 21 20 13 22 Z" fill="#FFD9C2" stroke="#E79B7B" strokeWidth={1} />
        <Path d="M13 22 L8 6 M13 22 L13 4.6 M13 22 L18 6 M13 22 L4.2 11 M13 22 L21.8 11" stroke="#E79B7B" strokeWidth={1} strokeLinecap="round" />
      </>,
    ),
  },
  "bubble-winter": {
    radius: 14, joined: 4, borderWidth: 1.25,
    body: (background, color) => [mixHex(background, color, 0.2), background],
    inside: (color) => (
      <>
        {wide(12, "0 0 120 12", <Path d="M0 0 H120 V3 L114 4 L111 10 L108 4 L96 3 L92 7 L89 3 L74 3 L70 11 L66 4 L54 3 L50 6 L46 3 L30 3 L26 9 L22 4 L12 3 L8 7 L4 3 L0 3 Z" fill={color} opacity={0.5} />, "top")}
        {corner(46, <G stroke={color} strokeWidth={1.4} strokeLinecap="round" opacity={0.26}><Path d="M20 3 V37 M5.3 11.5 L34.7 28.5 M34.7 11.5 L5.3 28.5 M20 9 L15 4.5 M20 9 L25 4.5 M20 31 L15 35.5 M20 31 L25 35.5" /></G>, { right: -10, bottom: -14 })}
      </>
    ),
    charm: (color) => charm(
      <G stroke="#FFFFFF" strokeWidth={2} strokeLinecap="round">
        <Circle cx={13} cy={13} r={11} fill={mixHex(color, "#3C6FA8", 0.55)} stroke="none" />
        <Path d="M13 5 V21 M6 9 L20 17 M20 9 L6 17" />
      </G>,
    ),
  },
  "bubble-terminal": {
    radius: 4, joined: 2, borderWidth: 1.25,
    body: (background) => [mixHex(background, "#000000", 0.45), mixHex(background, "#000000", 0.25)],
    inside: (color) => (
      <>
        <View style={{ position: "absolute", top: 0, bottom: 0, left: 0, width: 3, backgroundColor: color, opacity: 0.85 }} />
        {corner(54, (
          <G stroke={color} fill="none" strokeWidth={1.2} opacity={0.18}>
            <Path d="M40 12 H28 L20 20 V30 M40 22 H33 L28 27 V40 M12 40 V34" />
            <Circle cx={20} cy={32} r={2} fill={color} />
            <Circle cx={12} cy={32} r={2} />
          </G>
        ), { right: 0, bottom: 0 })}
      </>
    ),
    charm: (color) => charm(
      <>
        <Path d="M2 5 H24 V21 H2 Z" fill="#0C140E" stroke={color} strokeWidth={1.4} />
        <Path d="M6 9.5 L10 13 L6 16.5 M12.5 17 H19" stroke={color} strokeWidth={2} fill="none" strokeLinecap="square" />
      </>,
    ),
  },
  "bubble-medieval": {
    radius: 5, joined: 5, borderWidth: 2,
    body: (background, color) => [mixHex(background, color, 0.13), mixHex(background, "#1B120A", 0.25)],
    inside: (color) => (
      <>
        <View style={{ position: "absolute", inset: 3, borderWidth: 1, borderColor: withAlpha(color, 0.4), borderRadius: 2 }} />
        {([[{ left: 1, top: 1 }, 0], [{ right: 1, top: 1 }, 90], [{ right: 1, bottom: 1 }, 180], [{ left: 1, bottom: 1 }, 270]] as const).map(([place, turn]) => (
          <View key={turn} style={[{ position: "absolute", transform: [{ rotate: `${turn}deg` }] }, place]}>
            <Svg width={13} height={13} viewBox="0 0 13 13"><Path d="M0 0 H12 C7 1.5 1.5 7 0 12 Z" fill={color} opacity={0.75} /></Svg>
          </View>
        ))}
      </>
    ),
    charm: () => charm(
      <>
        <Path d="M13 2 C16 1 17 4 20 4.5 C23 5 22 9 23.5 11 C25 14 22 16 21.5 19 C21 22 17 21.5 15 23 C12 25 10 22 7 21.5 C4 21 4.5 17 3 15 C1 12 4 10 4.5 7 C5 4 10 4.5 13 2 Z" fill="#A5322B" />
        <Circle cx={13} cy={12.7} r={6.6} fill="none" stroke="#6E1C18" strokeWidth={1.3} />
        <Path d="M13 8.5 V17 M10 11.2 H16" stroke="#F3C9A0" strokeWidth={1.6} strokeLinecap="round" />
      </>,
    ),
  },
  "bubble-orbit": {
    radius: 25, joined: 10, borderWidth: 1.25,
    body: (background, color) => [mixHex(background, "#0B0720", 0.35), mixHex(background, color, 0.14)],
    inside: (color) => (
      <>
        {corner(120, (
          <G fill="none" stroke={color}>
            <Ellipse cx={20} cy={20} rx={19} ry={8} strokeWidth={0.5} opacity={0.55} transform="rotate(-24 20 20)" />
            <Ellipse cx={20} cy={20} rx={13} ry={5} strokeWidth={0.4} opacity={0.35} transform="rotate(-24 20 20)" />
          </G>
        ), { right: -34, bottom: -52 })}
        {([[16, 7, 2], [64, 5, 1.5], [82, 12, 2]] as const).map(([left, top, size]) => (
          <View key={left} style={{ position: "absolute", left: `${left}%`, top, width: size, height: size, borderRadius: size, backgroundColor: "#FFFFFF", opacity: 0.65 }} />
        ))}
      </>
    ),
    charm: (color) => charm(
      <>
        <Circle cx={13} cy={13} r={7.2} fill={color} />
        <Path d="M8 10 C11 12 16 11 19 9 M6.6 14.5 C11 16.5 16 15.5 19.8 13" stroke="#6E55C9" strokeWidth={1.6} fill="none" />
        <Path d="M6.5 16.6 C1 20 0 22 3 21.6 C8 21 18 15.6 23 9.6 C25.4 6.6 23 6 19 8.6" fill="none" stroke="#F1ECFF" strokeWidth={1.8} strokeLinecap="round" />
      </>,
    ),
  },
  "bubble-glass": {
    radius: 20, joined: 8, borderWidth: 1,
    body: (background, color) => [mixHex(background, color, 0.24), mixHex(background, "#041014", 0.35)],
    inside: (color) => (
      <>
        {layer(gradient(`linear-gradient(116deg, rgba(255, 255, 255, 0) 18%, rgba(255, 255, 255, 0.16) 30%, rgba(255, 255, 255, 0.03) 42%, rgba(255, 255, 255, 0.1) 47%, rgba(255, 255, 255, 0) 54%)`))}
        <View style={{ position: "absolute", top: 1, left: 16, right: 16, height: 1.5, borderRadius: 1, backgroundColor: mixHex(color, "#FFFFFF", 0.6), opacity: 0.8 }} />
      </>
    ),
    charm: (color) => charm(
      <>
        <Path d="M13 1.5 C13.8 9 17 12.2 24.5 13 C17 13.8 13.8 17 13 24.5 C12.2 17 9 13.8 1.5 13 C9 12.2 12.2 9 13 1.5 Z" fill="#FFFFFF" />
        <Path d="M13 7 C13.4 10.8 15.2 12.6 19 13 C15.2 13.4 13.4 15.2 13 19 C12.6 15.2 10.8 13.4 7 13 C10.8 12.6 12.6 10.8 13 7 Z" fill={color} />
      </>,
    ),
  },
  "bubble-ember": {
    radius: 16, joined: 6, borderWidth: 1.25,
    body: (background, color) => [mixHex(background, "#140A04", 0.5), mixHex(background, mixHex(color, "#E2571E", 0.6), 0.2)],
    inside: (color) => (
      <>
        {layer(gradient(`radial-gradient(circle at 50% 135%, ${withAlpha("#FF7A2E", 0.55)} 0%, ${withAlpha("#FF7A2E", 0)} 62%)`))}
        {([[12, 9, 3], [27, 17, 2], [58, 7, 2], [73, 14, 3], [90, 22, 2]] as const).map(([left, bottom, size]) => (
          <View key={left} style={{ position: "absolute", left: `${left}%`, bottom, width: size, height: size, borderRadius: size, backgroundColor: color, opacity: 0.75, boxShadow: "0 0 5px #FF8A3C" }} />
        ))}
      </>
    ),
    charm: () => charm(
      <>
        <Path d="M13 1.5 C14 7 21 9.5 21 16.5 C21 21.5 17.5 24.5 13 24.5 C8.5 24.5 5 21.5 5 16.8 C5 13 7.5 11.5 8 8 C10 9 10.8 10.4 11 12 C13 9.5 13.6 5.5 13 1.5 Z" fill="#FF7A2E" />
        <Path d="M13.2 12 C13.8 15 17 16 17 19.4 C17 22 15.3 23.6 13 23.6 C10.7 23.6 9 22 9 19.6 C9 17.4 12 16 13.2 12 Z" fill="#FFE08A" />
      </>,
    ),
  },
};
export const skinOf = (id: string | undefined): Skin | undefined => (skins as Record<string, Skin | undefined>)[id ?? ""];
