import { createContext, useContext, useId, useState, type PropsWithChildren } from "react";
import { StyleSheet, useWindowDimensions, View, type StyleProp, type ViewStyle } from "react-native";
import Animated, { measure, useAnimatedReaction, useAnimatedRef, useAnimatedStyle, useSharedValue, type SharedValue } from "react-native-reanimated";
import { scheduleOnUI } from "react-native-worklets";
import Svg, { ClipPath, Defs, Path, Rect } from "react-native-svg";
import type { MemberView } from "@nhur/domain";
import { contrastInk, legible, mixHex, withAlpha, type GlowTheme } from "@nhur/ui";
import { bubbleSkin } from "@/features/store/catalog";
import { glowShadow, gradient, Sweep, useTheme } from "@/ui";
import { skinOf } from "./bubble-skins";

export interface BubbleLook {
  fill: string;
  border: string;
  borderWidth: number;
  ink: string;
  soft: string;
  link: string;
  /** Its colour depends on where it is on the screen. */
  flows: boolean;
  /** Opaque and without edge, so neighbours can melt together. */
  solid: boolean;
  shadow: string;
  /** Light on the inside. */
  relief: string;
  /** Design of the collection. */
  skinId?: string;
  /** Colour of the light that a plan puts on its edge. */
  light?: string;
  /** That light also crosses it. */
  alive?: boolean;
}
const drop = (theme: GlowTheme) => `0 1px 3px rgba(0, 0, 0, ${theme.scheme === "dark" ? 0.32 : 0.14})`;
/** How far the light of a bubble goes. They are close to each other, and with more they would melt into one stain. */
const REACH = 14;
const halo = (theme: GlowTheme, color: string, strength: number) => (theme.glow ? `0 0 ${REACH}px ${withAlpha(color, strength * theme.glow)}` : "");
const joinShadows = (...shadows: string[]) => shadows.filter(Boolean).join(", ");
interface BubbleWear { tint?: string; skinId?: string; plan?: MemberView["plan"] }
/** Colours of a bubble. A theme gives each side its own fill; a bubble of the collection looks the same to everyone. */
export function bubbleLook(theme: GlowTheme, mine: boolean, { plan = "free", ...wear }: BubbleWear = {}): BubbleLook {
  const lit = plan !== "free" && theme.glow > 0, look = plainLook(theme, mine, lit, wear);
  if (!lit) return look;
  const light = look.skinId ? bubbleSkin(look.skinId)!.color : mixHex(mine ? theme.accentInk : (wear.tint ?? theme.accentAltInk), "#FFFFFF", 0.35);
  const power = Math.min(1, theme.glow) * (plan === "glow_up" ? 1 : 0.7);
  return {
    ...look, light, alive: plan === "glow_up" && theme.motion,
    shadow: joinShadows(look.shadow, halo(theme, light, 0.5 * power)),
    relief: joinShadows(look.relief, `inset 0 0 0 1px ${withAlpha(light, 0.62 * power)}`, `inset 0 0 11px ${withAlpha(light, 0.34 * power)}`),
  };
}
/** The bubble before the light of a plan. `lit` ones already take the richest fill of their theme. */
function plainLook(theme: GlowTheme, mine: boolean, lit: boolean, { tint, skinId }: Omit<BubbleWear, "plan">): BubbleLook {
  const details = skinOf(skinId) && bubbleSkin(skinId);
  if (details) {
    const { background, color } = details, ink = contrastInk("#FFFFFF", background);
    return {
      fill: background, border: withAlpha(color, 0.85), borderWidth: skinOf(skinId)!.borderWidth, ink, soft: withAlpha(ink, 0.78),
      link: legible(color, [background], 4.5), flows: false, solid: false, skinId,
      shadow: joinShadows(drop(theme), theme.glow ? `0 0 ${Math.round(18 * theme.glow)}px ${withAlpha(color, 0.34 * theme.glow)}` : ""),
      relief: "inset 0 1px 0 rgba(255, 255, 255, 0.16)",
    };
  }
  const reading = { ink: theme.ink, soft: theme.inkMuted, link: theme.accentInk, flows: false, solid: false };
  const mark = mine ? theme.accentInk : tint ? legible(tint, [theme.canvas], 3) : null;
  const top = theme.scheme === "dark" ? 0.1 : 0.7;
  switch (theme.bubbleFill) {
    case "glass":
      return {
        ...reading,
        link: mine ? theme.ink : theme.accentInk,
        fill: mine ? withAlpha(mixHex(theme.canvas, theme.accent, 0.42), 0.82) : withAlpha(mixHex(theme.surface, tint ?? theme.surface, 0.1), 0.74),
        border: mine ? withAlpha(theme.accentInk, 0.5) : mark ? withAlpha(mark, 0.45) : theme.lineStrong, borderWidth: 1,
        shadow: drop(theme),
        relief: `inset 0 1px 0 rgba(255, 255, 255, ${top * 2.4}), inset 0 12px 16px rgba(255, 255, 255, ${top * 0.55})`,
      };
    case "outline":
      return { ...reading, fill: withAlpha(theme.canvas, 0.78), border: mark ?? theme.lineStrong, borderWidth: 1.5, shadow: "", relief: "" };
    case "neon": {
      const light = mine ? theme.accentInk : (mark ?? theme.accentAltInk);
      return {
        ...reading, fill: withAlpha(theme.canvas, 0.9), border: mine ? light : withAlpha(light, 0.62), borderWidth: 1.5,
        shadow: mine ? glowShadow(theme, 0.6) : theme.glow ? `0 0 ${Math.round(12 * theme.glow)}px ${withAlpha(light, 0.2)}` : "",
        relief: theme.glow ? `inset 0 0 ${Math.round(16 * theme.glow)}px ${withAlpha(light, mine ? 0.34 : 0.16)}` : "",
      };
    }
    default: {
      const rich = lit || theme.light === "immersive";
      if (!mine) {
        const tone = tint ?? theme.accentAlt;
        return {
          // Neutral, with just a hint of the character who speaks. In immersive mode the whole room takes its light.
          ...reading, fill: rich ? mixHex(theme.raised, tone, 0.18) : tint ? mixHex(theme.raised, tint, 0.09) : theme.raised, border: "transparent", borderWidth: 0, solid: true,
          shadow: joinShadows(drop(theme), rich ? halo(theme, tone, 0.4) : ""),
          relief: `inset 0 1px 0 rgba(255, 255, 255, ${rich ? top * 2 : top})${rich ? `, inset 0 14px 18px rgba(255, 255, 255, ${top * 0.4})` : ""}`,
        };
      }
      const flows = rich || theme.bubbleFill === "gradient";
      return {
        fill: theme.accent, border: "transparent", borderWidth: 0, ink: theme.onAccent, soft: withAlpha(theme.onAccent, 0.8), link: theme.onAccent, flows, solid: true,
        shadow: joinShadows(drop(theme), rich ? halo(theme, mixHex(theme.accent, theme.accentAlt, 0.5), 0.85) : glowShadow(theme, flows ? 0.22 : 0.1)),
        relief: flows ? "inset 0 1px 0 rgba(255, 255, 255, 0.34), inset 0 10px 16px rgba(255, 255, 255, 0.09)" : "inset 0 1px 0 rgba(255, 255, 255, 0.2)",
      };
    }
  }
}

const corners = { soft: 21, tail: 18, pill: 26, square: 4, cut: 3 } as const;
interface Corners { far: number; top: number; bottom: number }
/** Corners on the side of the author close up inside a turn, and disappear where two bubbles melt. */
function cornersOf(theme: GlowTheme, look: BubbleLook, first: boolean, last: boolean, joined: boolean): Corners {
  const skin = skinOf(look.skinId);
  if (skin) return { far: skin.radius, top: first ? skin.radius : skin.joined, bottom: skin.joined };
  const far = corners[theme.bubble], sharp = theme.bubble === "square" || theme.bubble === "cut";
  const near = sharp ? far : theme.bubble === "pill" ? 11 : 6;
  return { far, top: joined && look.solid ? 0 : first ? far : near, bottom: !last ? near : theme.bubble === "tail" ? 0 : far };
}
const radii = ({ far, top, bottom }: Corners, mine: boolean, inset = 0): ViewStyle => {
  const [f, t, b] = [far, top, bottom].map((radius) => Math.max(0, radius - inset));
  return {
    borderCurve: "continuous",
    ...(mine
      ? { borderTopLeftRadius: f, borderBottomLeftRadius: f, borderTopRightRadius: t, borderBottomRightRadius: b }
      : { borderTopRightRadius: f, borderBottomRightRadius: f, borderTopLeftRadius: t, borderBottomLeftRadius: b }),
  };
};

/** Changes whenever the conversation moves, so the colour of its bubbles follows their place on the screen. */
export const BubbleFlow = createContext<SharedValue<number> | null>(null);
interface Flow { top: SharedValue<number>; height: SharedValue<number>; screen: number }

export interface BubbleProps {
  mine: boolean;
  first: boolean;
  last: boolean;
  /** Touches the bubble above. */
  joined?: boolean;
  /** The one of the theme when missing. */
  look?: BubbleLook;
  /** Design of the collection, by its id in the store. */
  skinId?: string;
  /** Pictures fill the bubble to its edge. */
  bare?: boolean;
  style?: StyleProp<ViewStyle>;
}
export function Bubble({ look: given, skinId, ...props }: PropsWithChildren<BubbleProps>) {
  const theme = useTheme();
  const look = given ?? bubbleLook(theme, props.mine, { skinId });
  return look.flows ? <FlowingBubble {...props} look={look} /> : <Shape {...props} look={look} />;
}
type ShapeProps = PropsWithChildren<Omit<BubbleProps, "skinId" | "look"> & { look: BubbleLook }>;
/** Only this one listens to the scroll. */
function FlowingBubble(props: ShapeProps) {
  const moved = useContext(BubbleFlow), { height: screen } = useWindowDimensions();
  const box = useAnimatedRef<Animated.View>();
  const top = useSharedValue(screen * 0.6), height = useSharedValue(48);
  const read = () => {
    "worklet";
    const place = measure(box);
    if (!place) return;
    top.set(place.pageY);
    height.set(place.height);
  };
  useAnimatedReaction(
    () => moved?.get() ?? 0,
    (_, previous) => {
      if (previous !== null) read();
    },
  );
  return (
    <Animated.View ref={box} collapsable={false} onLayout={() => scheduleOnUI(read)}>
      <Shape {...props} flow={{ top, height, screen }} />
    </Animated.View>
  );
}
const gap = 2;
function Shape({ mine, first, last, joined = false, look, bare = false, flow, style, children }: ShapeProps & { flow?: Flow }) {
  const theme = useTheme();
  const skin = skinOf(look.skinId), shape = cornersOf(theme, look, first, last, joined);
  const tail = !skin && theme.bubble === "tail" && last, cut = !skin && theme.bubble === "cut";
  // An edge has to go round the whole silhouette, so those shapes are drawn as one line.
  const drawn = cut || (tail && !look.solid);
  const pill = !skin && theme.bubble === "pill";
  const padding: ViewStyle = bare
    ? { padding: skin ? 5 : cut ? 4 : look.borderWidth }
    : { paddingHorizontal: (pill ? 17 : 14) + (skin ? 1 : 0), paddingTop: skin ? 12 : 9, paddingBottom: skin ? 11 : 9 };
  const melts = joined && look.solid && !cut;
  const outline = radii(shape, mine);
  const body = skin && bubbleSkin(look.skinId)!;
  return (
    <View style={[outline, look.shadow && !drawn ? { boxShadow: look.shadow } : null, padding, style]}>
      {drawn ? <Drawing look={look} mine={mine} shape={shape} cut={cut} tail={tail} flow={flow} /> : (
        <>
          {melts && (
            <View style={[{ position: "absolute", top: -gap - 5, width: 30, height: gap + 11, overflow: "hidden", backgroundColor: look.fill }, mine ? { right: 0 } : { left: 0 }]}>
              {flow && <FlowColour flow={flow} offset={-gap - 5} />}
            </View>
          )}
          {tail && <Tail look={look} mine={mine} flow={flow} />}
          <View style={[s.layer, outline, { overflow: "hidden", backgroundColor: look.fill }, body && gradient(`linear-gradient(180deg, ${skin.body(body.background, body.color).join(", ")})`)]}>
            {flow && <FlowColour flow={flow} />}
            {body && skin.inside?.(body.color)}
            {look.alive && <Sweep strength={0.17} />}
          </View>
          <View style={[s.layer, outline, { borderWidth: look.borderWidth, borderColor: look.border }, look.relief && !melts ? { boxShadow: look.relief } : null]} />
          {body && first && skin.charm && (
            <View aria-hidden style={[{ position: "absolute", top: -11, zIndex: 1, pointerEvents: "none" }, mine ? { left: -9, transform: [{ rotate: "-12deg" }] } : { right: -9, transform: [{ rotate: "12deg" }] }]}>
              {skin.charm(body.color)}
            </View>
          )}
        </>
      )}
      {bare ? <View style={[radii(shape, mine, skin ? 5 : look.borderWidth), { overflow: "hidden" }]}>{children}</View> : children}
    </View>
  );
}
/** A window over one gradient as tall as the screen, shared by every bubble. */
function FlowColour({ flow, offset = 0 }: { flow: Flow; offset?: number }) {
  const theme = useTheme(), { top, screen } = flow;
  const place = useAnimatedStyle(() => ({ transform: [{ translateY: -Math.min(screen, Math.max(-screen, top.get() + offset)) }] }));
  return (
    <Animated.View
      style={[
        { position: "absolute", left: 0, right: 0, top: -screen, height: screen * 3 },
        gradient(`linear-gradient(180deg, ${theme.accentAlt} 0%, ${theme.accentAlt} 36%, ${theme.accent} 63%, ${theme.accent} 100%)`),
        place,
      ]}
    />
  );
}
/** Same colour as the gradient at one height, for pieces that cannot be cut out of it. */
function useFlowAmount(flow: Flow | undefined, at: (top: number, height: number) => number) {
  return useAnimatedStyle(() => ({ opacity: flow ? Math.min(1, Math.max(0, (at(flow.top.get(), flow.height.get()) / flow.screen - 0.08) / 0.81)) : 0 }));
}
const tailEnd = (top: number, height: number) => {
  "worklet";
  return top + height;
};
const middle = (top: number, height: number) => {
  "worklet";
  return top + height / 2;
};
function Tail({ look, mine, flow }: { look: BubbleLook; mine: boolean; flow?: Flow }) {
  const theme = useTheme(), amount = useFlowAmount(flow, tailEnd);
  const piece = (color: string) => <Svg width={10} height={14} viewBox="0 0 10 14"><Path d="M0 0 H1 C1 7.5 4 12 9.6 14 H0 Z" fill={color} /></Svg>;
  return (
    <View style={[{ position: "absolute", bottom: 0, width: 10, height: 14, pointerEvents: "none" }, mine ? { right: -9 } : { left: -9, transform: [{ scaleX: -1 }] }]}>
      {piece(flow ? theme.accentAlt : look.fill)}
      {flow && <Animated.View style={[StyleSheet.absoluteFill, amount]}>{piece(theme.accent)}</Animated.View>}
    </View>
  );
}
/** Outline with the author on its right side. The other side is its mirror. */
function outlinePath(width: number, height: number, edge: number, { far, top }: Corners, cut: boolean, tail: boolean) {
  const e = edge / 2, right = width - e, bottom = height - e;
  if (cut) {
    const c = Math.min(12, height / 3);
    return `M${e + c} ${e} H${right} V${bottom - c} L${right - c} ${bottom} H${e} V${e + c} Z`;
  }
  const f = Math.min(far, height / 2), t = Math.min(top, height / 2);
  const end = tail ? `V${bottom - 14} C${right} ${bottom - 6} ${right + 3} ${bottom - 2} ${right + 8} ${bottom}` : `V${bottom}`;
  return `M${e + f} ${e} H${right - t} Q${right} ${e} ${right} ${e + t} ${end} H${e + f} Q${e} ${bottom} ${e} ${bottom - f} V${e + f} Q${e} ${e} ${e + f} ${e} Z`;
}
const room = 12;
/** Neither platform clips views to a free shape, so it is drawn behind the content. */
function Drawing({ look, mine, shape, cut, tail, flow }: { look: BubbleLook; mine: boolean; shape: Corners; cut: boolean; tail: boolean; flow?: Flow }) {
  const theme = useTheme(), id = `bubble-${useId().replace(/[^a-z0-9]/gi, "")}`;
  const [size, setSize] = useState({ width: 0, height: 0 });
  const amount = useFlowAmount(flow, middle);
  const { width, height } = size;
  const path = outlinePath(width, height, look.borderWidth, shape, cut, tail);
  const box = `${-room} ${-room} ${width + room * 2} ${height + room * 2}`;
  const canvas = { width: width + room * 2, height: height + room * 2, viewBox: box };
  const light = look.light ?? (theme.bubbleFill === "neon" && theme.glow > 0 ? look.border : undefined);
  return (
    <View
      onLayout={({ nativeEvent: { layout } }) => setSize({ width: layout.width, height: layout.height })}
      style={[s.layer, !width && { backgroundColor: look.fill, borderRadius: cut ? 3 : shape.far }]}
    >
      {width > 0 && (
        <View style={[{ position: "absolute", left: -room, top: -room }, !mine && { transform: [{ scaleX: -1 }] }]}>
          <Svg {...canvas}>
            <Defs><ClipPath id={id}><Path d={path} /></ClipPath></Defs>
            {light && [9, 5].map((spread) => <Path key={spread} d={path} fill="none" stroke={light} strokeWidth={spread} opacity={0.1 * theme.glow} strokeLinejoin="round" />)}
            <Path d={path} fill={flow ? theme.accentAlt : look.fill} stroke={look.border} strokeWidth={look.borderWidth} strokeLinejoin="round" />
            {!!look.relief && <Rect x={0} y={look.borderWidth} width={width} height={1.2} fill="#FFFFFF" opacity={0.2} clipPath={`url(#${id})`} />}
          </Svg>
          {flow && (
            <Animated.View style={[StyleSheet.absoluteFill, amount]}>
              <Svg {...canvas}><Path d={path} fill={theme.accent} /></Svg>
            </Animated.View>
          )}
        </View>
      )}
    </View>
  );
}
const s = StyleSheet.create({ layer: { position: "absolute", inset: 0, pointerEvents: "none" } });
