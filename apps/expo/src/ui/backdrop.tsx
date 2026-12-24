import { useId, useState, type ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import Svg, { Circle, Defs, Line, LinearGradient, Path, Rect, Stop } from "react-native-svg";
import type { BackdropKind } from "@nhur/domain";
import { lightLimit, mixHex, withAlpha, type GlowTheme } from "@nhur/ui";
import { gradient } from "./gradient";
import { between, Drift, list, orb, power, rule, scatter, spark, Swarm, type SceneProps } from "./particles";
import { Picture } from "./picture";
import { ThemeProvider, useTheme } from "./theme";

export { BackdropPlayback } from "./particles";

// ── Light clouds ────────────────────────────────────────────────────────────
const clouds = [
  { style: { top: "-32%", left: "-45%", width: "130%", aspectRatio: 1 }, tone: 0, strength: 0.52, seconds: 19, from: [0, 0, 1], to: [46, 58, 1.14] },
  { style: { top: "8%", right: "-62%", width: "120%", aspectRatio: 1 }, tone: 1, strength: 0.34, seconds: 24, from: [0, 0, 1.08], to: [-52, 70, 0.94] },
  { style: { bottom: "-34%", left: "-22%", width: "135%", aspectRatio: 1 }, tone: 0.5, strength: 0.36, seconds: 28, from: [0, 0, 0.96], to: [40, -54, 1.12] },
  { style: { top: "34%", left: "-58%", width: "105%", aspectRatio: 1 }, tone: 0.8, strength: 0.28, seconds: 22, from: [0, 0, 1], to: [70, -36, 1.18] },
  { style: { top: "-14%", right: "-48%", width: "95%", aspectRatio: 1 }, tone: 0.25, strength: 0.32, seconds: 31, from: [0, 0, 1.1], to: [-44, 62, 0.92] },
] as const;
const place = ([translateX, translateY, scale]: readonly [number, number, number]) => ({ transform: [{ translateX }, { translateY }, { scale }] });
function Clouds({ theme, count, strength = 1 }: { theme: GlowTheme; count: number; strength?: number }) {
  return clouds.slice(0, count).map((cloud, index) => (
    <Drift
      key={index}
      alternate
      seconds={cloud.seconds}
      phase={index * 0.17}
      name={rule(`cloud-${index}`, () => ({ from: place(cloud.from), to: place(cloud.to) }))}
      style={[cloud.style, orb(theme, mixHex(theme.accent, theme.accentAlt, cloud.tone), cloud.strength * strength)]}
    />
  ));
}
/** Slow change of colour over the whole scene, kept for the immersive level. */
function Flow({ theme }: { theme: GlowTheme }) {
  const alpha = (color: string) => withAlpha(color, lightLimit(theme, color, 0.26 * power(theme)));
  const fade = rule("flow", () => ({ from: { opacity: 0 }, to: { opacity: 1 } }));
  return (
    <>
      <Drift name={fade} alternate seconds={11} style={[StyleSheet.absoluteFill, gradient(`linear-gradient(150deg, ${alpha(theme.accent)} 0%, ${withAlpha(theme.accent, 0)} 52%, ${alpha(theme.accentAlt)} 100%)`)]} />
      <Drift name={fade} alternate seconds={11} phase={0.5} style={[StyleSheet.absoluteFill, gradient(`linear-gradient(210deg, ${alpha(theme.accentAlt)} 0%, ${withAlpha(theme.accentAlt, 0)} 48%, ${alpha(theme.accent)} 100%)`)]} />
    </>
  );
}

// ── Scenes ──────────────────────────────────────────────────────────────────
function Aurora({ width, height, theme }: SceneProps) {
  const rich = theme.light === "immersive";
  const rays = rich ? 13 : 9;
  const sway = list(3).map((variant) =>
    rule(`ray-${variant}`, () => ({
      "0%": { opacity: 0.5, transform: [{ translateX: -14 - variant * 8 }, { rotate: "9deg" }, { scaleY: 0.86 }] },
      "45%": { opacity: 1, transform: [{ translateX: 10 }, { rotate: `${13 - variant * 2}deg` }, { scaleY: 1.12 }] },
      "100%": { opacity: 0.62, transform: [{ translateX: 22 + variant * 7 }, { rotate: "7deg" }, { scaleY: 0.96 }] },
    })),
  );
  return (
    <>
      <Clouds theme={theme} count={rich ? 3 : 2} strength={0.62} />
      {list(rays).map((index) => {
        const along = index / (rays - 1);
        const color = mixHex(theme.accentAlt, theme.accent, 0.5 + Math.sin(index * 1.3) * 0.5);
        const alpha = lightLimit(theme, color, between(0.3, 0.46, scatter(index, 1)) * power(theme));
        const rayWidth = width * between(0.3, 0.46, scatter(index)), rayHeight = height * between(0.5, 0.72, scatter(index, 2));
        return (
          <Drift
            key={index}
            alternate
            seconds={between(7, 13, scatter(index, 3))}
            phase={scatter(index, 4)}
            name={sway[index % 3]}
            still={{ opacity: 0.85, transform: [{ rotate: "10deg" }] }}
            style={[
              {
                left: along * width * 1.1 - rayWidth * 0.55,
                top: height * (0.06 + Math.sin(along * Math.PI * 2.1) * 0.09) - rayHeight * 0.34,
                width: rayWidth,
                height: rayHeight,
              },
              gradient(`radial-gradient(ellipse at 50% 58%, ${withAlpha(mixHex(color, "#FFFFFF", 0.12), alpha)} 0%, ${withAlpha(color, alpha * 0.5)} 20%, ${withAlpha(theme.accent, alpha * 0.16)} 42%, ${withAlpha(theme.accent, 0)} 58%)`),
            ]}
          />
        );
      })}
      <Dust width={width} height={height * 0.6} theme={theme} count={34} opacity={0.5} />
    </>
  );
}

/** Still field of small points, painted once. */
function Dust({ width, height, theme, count, opacity }: SceneProps & { count: number; opacity: number }) {
  const ink = spark(theme, 0.4);
  return (
    <Svg width={width} height={height} style={s.origin} opacity={opacity}>
      {list(count).map((index) => (
        <Circle key={index} cx={scatter(index) * width} cy={scatter(index, 1) * height} r={between(0.4, 1.25, scatter(index, 2) ** 2)} fill={ink} fillOpacity={between(0.25, 0.9, scatter(index, 3))} />
      ))}
    </Svg>
  );
}

function Nebula({ width, height, theme }: SceneProps) {
  const rich = theme.light === "immersive";
  return (
    <>
      <Clouds theme={theme} count={rich ? 5 : 3} />
      <Dust width={width} height={height} theme={theme} count={rich ? 64 : 40} opacity={0.6} />
    </>
  );
}

function Stars({ width, height, theme }: SceneProps) {
  const rich = theme.light === "immersive";
  const twinkle = rule("twinkle", () => ({ from: { opacity: 0.12, transform: [{ scale: 0.6 }] }, to: { opacity: 1, transform: [{ scale: 1.1 }] } }));
  // The trail crosses in a tenth of the cycle and waits the rest of it out of sight.
  const shoot = rule(`shoot-${Math.round(width)}`, () => ({
    "0%": { opacity: 0, transform: [{ rotate: "152deg" }, { translateX: 0 }] },
    "2%": { opacity: 1, transform: [{ rotate: "152deg" }, { translateX: width * 0.16 }] },
    "9%": { opacity: 0, transform: [{ rotate: "152deg" }, { translateX: width * 0.95 }] },
    "100%": { opacity: 0, transform: [{ rotate: "152deg" }, { translateX: width * 0.95 }] },
  }));
  return (
    <>
      <Clouds theme={theme} count={rich ? 3 : 2} strength={0.6} />
      <Dust width={width} height={height} theme={theme} count={rich ? 120 : 84} opacity={0.75} />
      {list(rich ? 22 : 15).map((index) => {
        const size = between(2.2, 4.6, scatter(index, 2) ** 2), ink = spark(theme, scatter(index, 3));
        return (
          <Drift
            key={index}
            alternate
            seconds={between(1.6, 4.4, scatter(index, 4))}
            phase={scatter(index, 3)}
            name={twinkle}
            still={{ opacity: between(0.4, 0.95, scatter(index, 4)) }}
            style={{ left: scatter(index) * width, top: scatter(index, 1) * height * 0.92, width: size, height: size, borderRadius: size, backgroundColor: ink, boxShadow: `0 0 ${Math.round(size * 2.6)}px ${withAlpha(ink, 0.7)}` }}
          />
        );
      })}
      {theme.motion &&
        list(rich ? 3 : 1).map((index) => (
          <Drift
            key={`trail-${index}`}
            seconds={11 + index * 6}
            phase={0.75 - index * 0.28}
            easing="linear"
            name={shoot}
            style={[
              { left: width * (0.95 - index * 0.2), top: height * (0.07 + index * 0.13), width: 118, height: 2, borderRadius: 2, transformOrigin: "0% 50%" },
              gradient(`linear-gradient(90deg, ${withAlpha(theme.accentAlt, 0)}, ${withAlpha(spark(theme), 0.95)})`),
            ]}
          />
        ))}
    </>
  );
}

function Rain({ width, height, theme }: SceneProps) {
  const rich = theme.light === "immersive";
  const fall = rule(`rain-${Math.round(height)}`, () => ({
    from: { transform: [{ translateX: height * 0.12 }, { translateY: -height * 0.24 }, { rotate: "6deg" }] },
    to: { transform: [{ translateX: -height * 0.02 }, { translateY: height * 1.08 }, { rotate: "6deg" }] },
  }));
  const ink = spark(theme, 0.75);
  return (
    <>
      <Clouds theme={theme} count={2} strength={0.7} />
      <View style={[s.free, { left: 0, right: 0, top: 0, height: height * 0.42 }, gradient(`linear-gradient(180deg, ${withAlpha(theme.accent, lightLimit(theme, theme.accent, 0.24 * power(theme)))}, ${withAlpha(theme.accent, 0)})`)]} />
      {list(rich ? 26 : 18).map((index) => {
        const depth = scatter(index, 2);
        return (
          <Drift
            key={index}
            easing="linear"
            seconds={between(1.7, 0.85, depth)}
            phase={scatter(index, 1)}
            name={fall}
            still={{ transform: [{ translateY: scatter(index, 1) * height * 0.9 }, { rotate: "6deg" }] }}
            style={[
              { left: scatter(index) * width, top: 0, width: between(1, 2, depth), height: between(42, 104, depth), borderRadius: 2, opacity: between(0.22, 0.62, depth) },
              gradient(`linear-gradient(180deg, ${withAlpha(ink, 0)}, ${withAlpha(ink, 0.9)})`),
            ]}
          />
        );
      })}
      <View style={[s.free, { left: "-20%", right: "-20%", bottom: -height * 0.12, height: height * 0.32 }, gradient(`radial-gradient(ellipse at 50% 100%, ${withAlpha(theme.accentAlt, lightLimit(theme, theme.accentAlt, 0.34 * power(theme)))} 0%, ${withAlpha(theme.accentAlt, 0)} 68%)`)]} />
    </>
  );
}

function Embers({ width, height, theme }: SceneProps) {
  const rich = theme.light === "immersive";
  const rise = list(3).map((variant) =>
    rule(`ember-${variant}-${Math.round(height)}`, () => {
      const turn = variant === 1 ? -1 : 1, reach = height * (0.62 + variant * 0.2);
      return {
        "0%": { opacity: 0, transform: [{ translateX: 0 }, { translateY: 0 }, { scale: 1 }] },
        "10%": { opacity: 1, transform: [{ translateX: 9 * turn }, { translateY: -reach * 0.1 }, { scale: 1 }] },
        "40%": { opacity: 0.85, transform: [{ translateX: -17 * turn }, { translateY: -reach * 0.4 }, { scale: 0.86 }] },
        "72%": { opacity: 0.6, transform: [{ translateX: 21 * turn }, { translateY: -reach * 0.72 }, { scale: 0.6 }] },
        "100%": { opacity: 0, transform: [{ translateX: -6 * turn }, { translateY: -reach }, { scale: 0.3 }] },
      };
    }),
  );
  const heat = (color: string, amount: number) => withAlpha(color, lightLimit(theme, color, amount * power(theme)));
  return (
    <>
      <Clouds theme={theme} count={1} strength={0.4} />
      <Drift
        alternate
        seconds={3.4}
        name={rule("heat", () => ({ from: { opacity: 0.68, transform: [{ scaleY: 0.94 }] }, to: { opacity: 1, transform: [{ scaleY: 1.08 }] } }))}
        style={[
          { left: "-35%", right: "-35%", bottom: -height * 0.24, height: height * 0.72 },
          gradient(`radial-gradient(ellipse at 50% 70%, ${heat(theme.accentAlt, 0.5)} 0%, ${heat(theme.accent, 0.4)} 28%, ${withAlpha(theme.accent, 0)} 62%)`),
        ]}
      />
      {list(rich ? 26 : 17).map((index) => {
        const size = between(2.4, 6, scatter(index, 2) ** 2), ink = mixHex(theme.accent, spark(theme, 0.9), scatter(index, 3));
        return (
          <Drift
            key={index}
            easing="linear"
            seconds={between(5.5, 11, scatter(index, 4))}
            phase={scatter(index, 1)}
            name={rise[index % 3]}
            still={{ opacity: between(0.3, 0.9, 1 - scatter(index, 1)), transform: [{ translateY: -scatter(index, 1) * height * 0.8 }] }}
            style={{ left: scatter(index) * width, bottom: -8, width: size, height: size, borderRadius: size, backgroundColor: ink, boxShadow: `0 0 ${Math.round(size * 2.4)}px ${withAlpha(theme.accent, 0.8)}` }}
          />
        );
      })}
    </>
  );
}

function Petals({ width, height, theme }: SceneProps) {
  const rich = theme.light === "immersive";
  const fall = list(3).map((variant) =>
    rule(`petal-${variant}-${Math.round(height)}`, () => {
      const side = variant === 1 ? -1 : 1, spin = 200 + variant * 90;
      const at = (ratio: number, x: number) => ({ transform: [{ translateX: x * side }, { translateY: -40 + (height + 80) * ratio }, { rotate: `${spin * ratio}deg` }, { rotateX: `${(300 + variant * 80) * ratio}deg` }] });
      return { "0%": at(0, 0), "22%": at(0.2, 34), "46%": at(0.45, -16), "70%": at(0.7, 42), "100%": at(1, 6) };
    }),
  );
  return (
    <>
      <Clouds theme={theme} count={rich ? 3 : 2} strength={0.72} />
      {list(rich ? 22 : 14).map((index) => {
        const size = between(9, 19, scatter(index, 2)), color = mixHex(mixHex(theme.accent, theme.accentAlt, scatter(index, 3)), "#FFFFFF", theme.scheme === "dark" ? 0.22 : 0.05);
        return (
          <Drift
            key={index}
            easing="linear"
            seconds={between(17, 9, scatter(index, 2))}
            phase={scatter(index, 1)}
            name={fall[index % 3]}
            still={{ transform: [{ translateY: scatter(index, 1) * height }, { rotate: `${Math.round(scatter(index, 3) * 360)}deg` }] }}
            style={[
              { left: scatter(index) * width, top: 0, width: size, height: size * 0.72, opacity: between(0.4, 0.82, scatter(index, 2)), borderTopLeftRadius: size, borderBottomRightRadius: size, borderTopRightRadius: size * 0.2, borderBottomLeftRadius: size * 0.2 },
              gradient(`linear-gradient(135deg, ${color}, ${withAlpha(mixHex(color, theme.accent, 0.5), 0.55)})`),
            ]}
          />
        );
      })}
    </>
  );
}

function Snow({ width, height, theme }: SceneProps) {
  const rich = theme.light === "immersive";
  const fall = list(3).map((variant) =>
    rule(`snow-${variant}-${Math.round(height)}`, () => {
      const at = (ratio: number, x: number) => ({ transform: [{ translateX: x * (variant === 1 ? -1 : 1) * (1 + variant * 0.4) }, { translateY: -12 + (height + 24) * ratio }] });
      return { "0%": at(0, 0), "25%": at(0.25, 13), "50%": at(0.5, -4), "75%": at(0.75, 16), "100%": at(1, 2) };
    }),
  );
  const ink = theme.scheme === "dark" ? mixHex(spark(theme, 0.8), "#FFFFFF", 0.5) : spark(theme, 0.8);
  return (
    <>
      <Clouds theme={theme} count={2} strength={0.7} />
      {list(rich ? 26 : 20).map((index) => {
        const depth = scatter(index, 2), size = between(2.5, 8.5, depth ** 2);
        return (
          <Drift
            key={index}
            easing="linear"
            seconds={between(18, 8, depth)}
            phase={scatter(index, 1)}
            name={fall[index % 3]}
            still={{ transform: [{ translateY: scatter(index, 1) * height }] }}
            style={[
              { left: scatter(index) * width, top: 0, width: size * 1.5, height: size * 1.5, opacity: between(0.45, 0.85, 1 - depth) },
              gradient(`radial-gradient(circle at 50% 50%, ${ink} 0%, ${withAlpha(ink, 0.75)} 26%, ${withAlpha(ink, 0)} 68%)`),
            ]}
          />
        );
      })}
      <View style={[s.free, { left: "-25%", right: "-25%", bottom: -height * 0.1, height: height * 0.26 }, gradient(`radial-gradient(ellipse at 50% 100%, ${withAlpha(ink, lightLimit(theme, ink, 0.2 * power(theme)))} 0%, ${withAlpha(ink, 0)} 68%)`)]} />
    </>
  );
}

/** Lines of a floor that comes towards the viewer. Depth is divided once into the keyframes, so the motion is a plain translation. */
function Grid({ width, height, theme }: SceneProps) {
  const rich = theme.light === "immersive";
  const horizon = height * 0.6, floor = height - horizon, far = 9, rows = 9;
  const advance = rule(`grid-${Math.round(height)}`, () =>
    Object.fromEntries(
      list(11).map((step) => {
        const y = 1 / (far - (far - 1) * (step / 10));
        return [`${step * 10}%`, { opacity: Math.min(1, 0.05 + y * 2.6), transform: [{ translateY: floor * y }] }];
      }),
    ),
  );
  const sun = Math.min(width * 0.58, height * 0.34);
  const line = mixHex(theme.accentAlt, theme.accent, 0.35);
  const alpha = lightLimit(theme, line, 0.75 * power(theme));
  const id = `sun-${useId().replace(/[^a-z0-9]/gi, "")}`;
  return (
    <>
      <Dust width={width} height={horizon} theme={theme} count={rich ? 70 : 44} opacity={0.6} />
      <Drift
        alternate
        seconds={5}
        name={rule("sun", () => ({ from: { opacity: 0.75, transform: [{ scale: 0.97 }] }, to: { opacity: 1, transform: [{ scale: 1.05 }] } }))}
        style={[{ left: width / 2 - sun * 1.3, top: horizon - sun * 1.9, width: sun * 2.6, height: sun * 2.6 }, orb(theme, theme.accent, 0.62)]}
      />
      <Svg width={sun} height={sun} style={{ position: "absolute", left: (width - sun) / 2, top: horizon - sun * 0.86 }} opacity={lightLimit(theme, theme.accentAlt, 0.7 * power(theme))}>
        <Defs>
          <LinearGradient id={id} x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={theme.accentAlt} />
            <Stop offset="1" stopColor={theme.accent} />
          </LinearGradient>
        </Defs>
        <Circle cx={sun / 2} cy={sun / 2} r={sun / 2} fill={`url(#${id})`} />
        {list(6).map((index) => (
          <Rect key={index} x={0} width={sun} y={sun * (0.46 + index * 0.095)} height={sun * (0.012 + index * 0.0075)} fill={theme.canvas} />
        ))}
      </Svg>
      <View style={[s.free, { left: 0, right: 0, top: horizon, height: floor, overflow: "hidden", backgroundColor: theme.canvas }]}>
        <View style={[StyleSheet.absoluteFill, gradient(`linear-gradient(180deg, ${withAlpha(theme.accent, alpha * 0.55)} 0%, ${withAlpha(theme.accent, 0)} 62%)`)]} />
        <Svg width={width} height={floor} style={s.origin}>
          {list(17).map((index) => {
            const offset = index - 8;
            return <Line key={index} x1={width / 2 + offset * width * 0.035} y1={0} x2={width / 2 + offset * width * 0.42} y2={floor} stroke={line} strokeOpacity={alpha * 0.8} strokeWidth={1} />;
          })}
        </Svg>
        {list(rows).map((index) => (
          <Drift
            key={index}
            easing="linear"
            seconds={rich ? 9 : 14}
            phase={index / rows}
            name={advance}
            still={{ transform: [{ translateY: floor / (far - (far - 1) * (index / rows)) }] }}
            style={{ left: 0, right: 0, top: 0, height: 1.5, backgroundColor: withAlpha(line, alpha) }}
          />
        ))}
      </View>
      <View style={{ position: "absolute", left: 0, right: 0, top: horizon - 1, height: 2, backgroundColor: withAlpha(theme.accentAlt, alpha), boxShadow: `0 0 18px ${withAlpha(theme.accentAlt, 0.8 * power(theme))}` }} />
    </>
  );
}

/** One period of a swell drawn twice, so sliding it by its own width closes the loop. */
const swell = (width: number, height: number, crest: number, crests: number) => {
  const half = width / crests / 2;
  const arcs = list(crests * 4).map((index) => `Q ${half * (index + 0.5)} ${index % 2 ? crest * 2 : 0} ${half * (index + 1)} ${crest}`).join(" ");
  return `M 0 ${crest} ${arcs} L ${width * 2} ${height} L 0 ${height} Z`;
};
function WaveField({ width, height, theme }: SceneProps) {
  const rich = theme.light === "immersive";
  const span = Math.max(width, 360) * 1.15;
  const scope = useId().replace(/[^a-z0-9]/gi, "");
  const slide = rule(`wave-${Math.round(span)}`, () => ({ from: { transform: [{ translateX: -span }] }, to: { transform: [{ translateX: 0 }] } }));
  return (
    <>
      <Clouds theme={theme} count={2} strength={0.8} />
      {list(rich ? 5 : 4).map((index) => {
        const top = height * (0.5 + index * 0.1), depth = height - top;
        const color = mixHex(theme.accentAlt, theme.accent, index / 4), id = `swell-${scope}-${index}`;
        const alpha = lightLimit(theme, color, 0.34 * power(theme));
        return (
          <Drift key={index} easing="linear" seconds={34 - index * 5} phase={index * 0.23} name={slide} style={{ left: 0, top, width: span * 2, height: depth }} still={{ transform: [{ translateX: -span * index * 0.23 }] }}>
            <Svg width={span * 2} height={depth}>
              <Defs>
                <LinearGradient id={id} x1="0" y1="0" x2="0" y2="1">
                  <Stop offset="0" stopColor={color} stopOpacity={alpha} />
                  <Stop offset="1" stopColor={color} stopOpacity={0.02} />
                </LinearGradient>
              </Defs>
              <Path d={swell(span, depth, 15 + index * 4, 1 + (index % 2))} fill={`url(#${id})`} stroke={mixHex(color, "#FFFFFF", 0.3)} strokeOpacity={alpha * 0.9} strokeWidth={1} />
            </Svg>
          </Drift>
        );
      })}
    </>
  );
}

/** Sparks near the viewer. They belong to the immersive level, over any scene. */
function Motes({ width, height, theme }: SceneProps) {
  return (
    <Swarm
      up
      width={width}
      height={height}
      count={width > 900 ? 34 : 20}
      pace={[21, 9]}
      sway={26}
      size={[2.5, 8]}
      opacity={[0.45, 0.95]}
      draw={(size, index) => {
        const ink = spark(theme, scatter(index, 3)), light = index % 2 ? theme.accent : theme.accentAlt;
        return { width: size, height: size, borderRadius: size, backgroundColor: ink, boxShadow: `0 0 ${Math.round(size * 2.2)}px ${Math.round(size * 0.5)}px ${withAlpha(light, 0.6)}` };
      }}
    />
  );
}

const scenes: Record<Exclude<BackdropKind, "plain">, (props: SceneProps) => ReactNode> = {
  aurora: Aurora,
  nebula: Nebula,
  stars: Stars,
  rain: Rain,
  embers: Embers,
  petals: Petals,
  snow: Snow,
  grid: Grid,
  waves: WaveField,
};

/** Living background of a screen, drawn from the theme of the current place. */
export function Backdrop() {
  const theme = useTheme();
  const { kind, image, dim, blur } = theme.backdrop;
  const [size, setSize] = useState({ width: 0, height: 0 });
  const Scene = kind === "plain" ? null : scenes[kind];
  return (
    <View
      aria-hidden
      onLayout={({ nativeEvent: { layout } }) => setSize({ width: Math.round(layout.width), height: Math.round(layout.height) })}
      style={[StyleSheet.absoluteFill, { backgroundColor: theme.canvas, overflow: "hidden", pointerEvents: "none" }]}
    >
      {!!image && (
        <>
          <Picture source={image} blur={blur} style={StyleSheet.absoluteFill} />
          <View style={[StyleSheet.absoluteFill, { backgroundColor: withAlpha(theme.canvas, dim) }]} />
        </>
      )}
      {!Scene && !image && theme.light !== "reduced" && (
        <View style={[StyleSheet.absoluteFill, gradient(`linear-gradient(165deg, ${withAlpha(theme.accent, 0.13)} 0%, ${withAlpha(theme.accent, 0)} 44%, ${withAlpha(theme.accentAlt, 0.07)} 100%)`)]} />
      )}
      {theme.light === "immersive" && <Flow theme={theme} />}
      {Scene && size.width > 0 && <Scene {...size} theme={theme} />}
      {theme.light === "immersive" && size.width > 0 && <Motes {...size} theme={theme} />}
      <View
        style={[StyleSheet.absoluteFill, gradient(`linear-gradient(180deg, ${withAlpha(theme.canvas, 0)} 38%, ${withAlpha(theme.canvas, kind === "grid" || kind === "waves" || kind === "embers" ? 0.38 : 0.68)} 100%)`)]}
      />
    </View>
  );
}

/** Small still sample of a backdrop with the current colours, for pickers. Fills its parent. */
export function BackdropPreview({ kind }: { kind: BackdropKind }) {
  const theme = useTheme();
  return (
    <ThemeProvider theme={{ ...theme, motion: false, light: "balanced", effects: { ...theme.effects, motion: false }, backdrop: { ...theme.backdrop, kind, image: null } }}>
      <Backdrop />
    </ThemeProvider>
  );
}

const s = StyleSheet.create({ free: { position: "absolute" }, origin: { position: "absolute", left: 0, top: 0 } });
