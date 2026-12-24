import { useId, type ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import Animated, { useAnimatedStyle } from "react-native-reanimated";
import Svg, { Circle, Defs, G, LinearGradient, Path, Rect, Stop } from "react-native-svg";
import type { Cosmetics } from "@nhur/domain";
import { mixHex, withAlpha, type GlowTheme } from "@nhur/ui";
import { useGlowClock } from "./glow";
import { useTheme } from "./theme";

type FrameKind = Exclude<NonNullable<Cosmetics["frame"]>, "none">;
/** Room of the drawing around the picture, as part of its size. */
const ROOM = 0.24;
const list = (length: number) => Array.from({ length }, (_, index) => index);

interface Drawing { size: number; radius: number; theme: GlowTheme; paint: string }
/** Point on the edge of the picture at an angle, 0 at the top and clockwise, `out` points away from it. */
function onEdge({ size, radius }: Drawing, turn: number, out: number) {
  const angle = turn * Math.PI * 2, x = Math.sin(angle), y = -Math.cos(angle), half = size / 2;
  // Between a circle and a square, as the corners of the picture are.
  const power = 2 * (half / Math.max(1, radius)) ** 1.15;
  const reach = half / (Math.abs(x) ** power + Math.abs(y) ** power) ** (1 / power);
  const centre = size * (0.5 + ROOM);
  return { x: centre + x * (reach + out), y: centre + y * (reach + out), angle: turn * 360 };
}
const outline = ({ size, radius }: Drawing, gap: number) => {
  const at = size * ROOM - gap, side = size + gap * 2;
  return { x: at, y: at, width: side, height: side, rx: Math.min(side / 2, radius + gap), fill: "none" } as const;
};
/** Colours of each frame, from its start to its end. */
const palettes: Record<FrameKind, (theme: GlowTheme) => string[]> = {
  ring: (theme) => [theme.accent, mixHex(theme.accent, "#FFFFFF", 0.35), theme.accent],
  prism: () => ["#F0ABFC", "#93C5FD", "#6EE7B7", "#FDE68A", "#FDA4AF"],
  orbit: (theme) => [theme.accent, theme.accentAlt],
  flame: () => ["#FDE047", "#FB923C", "#EF4444"],
  petals: () => ["#FBCFE8", "#F472B6"],
  circuit: () => ["#5EEAD4", "#22D3EE"],
  laurel: () => ["#FDE68A", "#D99A1E"],
};
const drawings: Record<FrameKind, (drawing: Drawing) => ReactNode> = {
  ring: (d) => <Rect {...outline(d, d.size * 0.075)} stroke={d.paint} strokeWidth={Math.max(2, d.size * 0.05)} />,
  prism: (d) => (
    <>
      <Rect {...outline(d, d.size * 0.075)} stroke={d.paint} strokeWidth={Math.max(2.2, d.size * 0.06)} />
      <Rect {...outline(d, d.size * 0.135)} stroke={d.paint} strokeWidth={Math.max(0.8, d.size * 0.014)} strokeOpacity={0.65} />
    </>
  ),
  orbit: (d) => {
    const centre = d.size * (0.5 + ROOM), reach = d.size * 0.65;
    return (
      <>
        <Circle cx={centre} cy={centre} r={reach} fill="none" stroke={d.paint} strokeWidth={Math.max(1, d.size * 0.02)} strokeOpacity={0.75} />
        {[[0.12, 0.075, d.theme.accentAlt], [0.62, 0.052, d.theme.accent], [0.8, 0.03, "#FFFFFF"]].map(([turn, dot, color]) => {
          const angle = Number(turn) * Math.PI * 2, x = centre + Math.sin(angle) * reach, y = centre - Math.cos(angle) * reach;
          return (
            <G key={turn}>
              <Circle cx={x} cy={y} r={d.size * Number(dot) * 1.7} fill={String(color)} fillOpacity={0.3} />
              <Circle cx={x} cy={y} r={d.size * Number(dot)} fill={mixHex(String(color), "#FFFFFF", 0.3)} />
            </G>
          );
        })}
      </>
    );
  },
  flame: (d) => (
    <>
      {list(22).map((index) => {
        // Every tongue leans up, and those of the top are the tallest.
        const turn = index / 22, top = (1 + Math.cos(turn * Math.PI * 2)) / 2, height = d.size * (0.045 + (index % 2) * 0.03 + 0.08 * top);
        const from = onEdge(d, turn - 0.027, -1), to = onEdge(d, turn + 0.027, -1), end = onEdge(d, turn, height), left = onEdge(d, turn - 0.024, height * 0.5), right = onEdge(d, turn + 0.024, height * 0.5);
        const tip = { x: end.x, y: end.y - d.size * 0.07 };
        return <Path key={index} d={`M ${from.x} ${from.y} Q ${left.x} ${left.y} ${tip.x} ${tip.y} Q ${right.x} ${right.y} ${to.x} ${to.y} Z`} fill={index % 2 ? "#F97316" : "#FBBF24"} fillOpacity={0.95} />;
      })}
      <Rect {...outline(d, d.size * 0.02)} stroke={d.paint} strokeWidth={Math.max(1.6, d.size * 0.045)} />
    </>
  ),
  petals: (d) => (
    <>
      <Rect {...outline(d, d.size * 0.045)} stroke={d.paint} strokeWidth={Math.max(1.2, d.size * 0.028)} />
      {list(12).map((index) => {
        const { x, y, angle } = onEdge(d, index / 12 + 0.04, d.size * 0.075), long = d.size * (index % 3 ? 0.085 : 0.115);
        return <Path key={index} d={`M 0 ${long} C ${long} ${long * 0.3} ${long * 0.7} ${-long} 0 ${-long * 0.75} C ${-long * 0.7} ${-long} ${-long} ${long * 0.3} 0 ${long} Z`} transform={`translate(${x} ${y}) rotate(${angle + (index % 2 ? 38 : -30)})`} fill={index % 2 ? "#F472B6" : "#FBCFE8"} fillOpacity={0.95} />;
      })}
    </>
  ),
  circuit: (d) => {
    const line = Math.max(1.3, d.size * 0.03), node = d.size * 0.05;
    return (
      <>
        <Rect {...outline(d, d.size * 0.085)} stroke={d.paint} strokeWidth={line} strokeDasharray={[d.size * 0.42, d.size * 0.07, d.size * 0.1, d.size * 0.07]} />
        {list(8).map((index) => {
          const turn = index / 8 + 0.0625, inner = onEdge(d, turn, d.size * 0.085), outer = onEdge(d, turn, d.size * 0.17);
          return (
            <G key={index}>
              <Path d={`M ${inner.x} ${inner.y} L ${outer.x} ${outer.y}`} stroke="#5EEAD4" strokeWidth={line} />
              <Rect x={outer.x - node / 2} y={outer.y - node / 2} width={node} height={node} fill={index % 2 ? "#22D3EE" : "#CCFBF1"} />
            </G>
          );
        })}
      </>
    );
  },
  laurel: (d) => (
    <>
      <Rect {...outline(d, d.size * 0.04)} stroke={d.paint} strokeWidth={Math.max(1.2, d.size * 0.026)} />
      {[1, -1].flatMap((side) =>
        list(7).map((index) => {
          const { x, y, angle } = onEdge(d, 0.5 - side * (0.045 + index * 0.058), d.size * 0.085), long = d.size * (0.105 - index * 0.005);
          return <Path key={`${side}-${index}`} d={`M 0 ${long} Q ${long * 0.75} 0 0 ${-long} Q ${-long * 0.75} 0 0 ${long} Z`} transform={`translate(${x} ${y}) rotate(${angle + 90 - side * 118})`} fill={index % 2 ? "#F5B93B" : "#FDE68A"} />;
        }),
      )}
    </>
  ),
};

/** Frame that a person wears around their picture. Goes behind it and overflows it. `live` is for large pictures. */
export function AvatarFrame({ kind, size, radius, live = false }: { kind: FrameKind; size: number; radius: number; live?: boolean }) {
  const theme = useTheme();
  const id = `frame-${useId().replace(/[^a-z0-9]/gi, "")}`;
  const full = size * (1 + ROOM * 2), stops = palettes[kind](theme);
  const art = (
    <Svg width={full} height={full} viewBox={`0 0 ${full} ${full}`}>
      <Defs>
        <LinearGradient id={id} x1="0" y1="0" x2="1" y2="1">
          {stops.map((color, index) => <Stop key={index} offset={index / (stops.length - 1)} stopColor={color} />)}
        </LinearGradient>
      </Defs>
      {drawings[kind]({ size, radius, theme, paint: `url(#${id})` })}
    </Svg>
  );
  return (
    <View aria-hidden style={{ position: "absolute", left: -size * ROOM, top: -size * ROOM, width: full, height: full, pointerEvents: "none" }}>
      {theme.glow > 0 && live && <View style={{ position: "absolute", inset: size * (ROOM - 0.04), borderRadius: radius + size * 0.04, boxShadow: `0 0 ${Math.round(size * 0.22)}px ${withAlpha(stops[stops.length - 1], 0.6)}` }} />}
      {live && theme.motion ? <Moving turns={kind === "orbit"}>{art}</Moving> : art}
    </View>
  );
}
function Moving({ turns, children }: { turns: boolean; children: ReactNode }) {
  const { breath, flow } = useGlowClock();
  const style = useAnimatedStyle(() => ({ opacity: turns ? 1 : 0.84 + breath.get() * 0.16, transform: turns ? [{ rotate: `${flow.get() * 360}deg` }] : [{ scale: 0.985 + breath.get() * 0.035 }] }));
  return <Animated.View style={[StyleSheet.absoluteFill, style]}>{children}</Animated.View>;
}
