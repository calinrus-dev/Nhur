import { useEffect } from "react";
import { BackHandler, Platform, StyleSheet, useWindowDimensions, View } from "react-native";
import { Image } from "expo-image";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, { interpolate, useAnimatedStyle, useSharedValue, withSpring, withTiming } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { scheduleOnRN } from "react-native-worklets";
import type { MediaAttachment } from "@nhur/domain";
import { durations, easeOut, IconButton, Portal, springs, T, useWide } from "@/ui";
import { ChatContext, useChat, useChatUi } from "./chat-context";
import { usePhoto } from "./media";

/** Full-screen picture of the conversation. Mounted once. */
export function ImageViewer() {
  const chat = useChat();
  const image = useChatUi((ui) => ui.image);
  if (!image) return null;
  return (
    <Portal>
      <ChatContext.Provider value={chat}>
        <Viewer
          key={image.index}
          media={image.album[image.index]}
          position={image.album.length > 1 ? `${image.index + 1} de ${image.album.length}` : null}
          dark={!!image.turned}
          onStep={(step) => {
            const index = image.index + step;
            if (index < 0 || index >= image.album.length) return false;
            chat.ui.setState({ image: { album: image.album, index, turned: true } });
            return true;
          }}
          onClose={() => chat.ui.setState({ image: null })}
        />
      </ChatContext.Provider>
    </Portal>
  );
}
const maxZoom = 5;
function Viewer({ media, dark, position, onStep, onClose }: { media: MediaAttachment; dark: boolean; position: string | null; /** Goes to another picture and answers whether there was one. */ onStep: (step: 1 | -1) => boolean; onClose: () => void }) {
  const wide = useWide();
  const { width, height } = useWindowDimensions(), insets = useSafeAreaInsets();
  const file = usePhoto(media.id);
  const shown = useSharedValue(dark ? 1 : 0), zoom = useSharedValue(1), start = useSharedValue(1);
  const x = useSharedValue(0), y = useSharedValue(0), fromX = useSharedValue(0), fromY = useSharedValue(0);
  useEffect(() => {
    shown.set(withTiming(1, { duration: durations.base, easing: easeOut }));
  }, [shown]);
  const close = () => shown.set(withTiming(0, { duration: durations.base }, (finished) => finished && scheduleOnRN(onClose)));
  useEffect(() => {
    if (Platform.OS === "web") {
      const cancel = (event: KeyboardEvent) => {
        if (event.key === "Escape") onClose();
        else if (event.key === "ArrowRight") onStep(1);
        else if (event.key === "ArrowLeft") onStep(-1);
      };
      window.addEventListener("keydown", cancel);
      return () => window.removeEventListener("keydown", cancel);
    }
    const back = BackHandler.addEventListener("hardwareBackPress", () => {
      onClose();
      return true;
    });
    return () => back.remove();
  }, [onClose, onStep]);
  const settle = () => {
    "worklet";
    const reachX = (width * (zoom.get() - 1)) / 2, reachY = (height * (zoom.get() - 1)) / 2;
    x.set(withSpring(Math.min(reachX, Math.max(-reachX, x.get())), springs.smooth));
    y.set(withSpring(Math.min(reachY, Math.max(-reachY, y.get())), springs.smooth));
  };
  const turn = (step: 1 | -1) => {
    if (!onStep(step)) x.set(withSpring(0, springs.smooth));
  };
  const pan = Gesture.Pan()
    .averageTouches(true)
    .onStart(() => {
      fromX.set(x.get());
      fromY.set(y.get());
    })
    .onUpdate((event) => {
      x.set(zoom.get() > 1.02 ? fromX.get() + event.translationX : event.translationX * (position ? 1 : 0.35));
      y.set(fromY.get() + event.translationY);
    })
    .onEnd((event) => {
      const sideways = Math.abs(event.translationX) > Math.abs(event.translationY);
      if (position && zoom.get() <= 1.02 && sideways && (Math.abs(event.translationX) > width * 0.24 || Math.abs(event.velocityX) > 700)) {
        y.set(withSpring(0, springs.smooth));
        scheduleOnRN(turn, event.translationX < 0 ? 1 : -1);
      } else if (zoom.get() <= 1.02 && !sideways && (Math.abs(event.translationY) > 120 || Math.abs(event.velocityY) > 900)) {
        y.set(withTiming(Math.sign(event.translationY) * height * 0.7, { duration: durations.base }));
        shown.set(withTiming(0, { duration: durations.base }, (finished) => finished && scheduleOnRN(onClose)));
      } else settle();
    });
  const pinch = Gesture.Pinch()
    .onStart(() => start.set(zoom.get()))
    .onUpdate((event) => zoom.set(Math.min(maxZoom, Math.max(0.7, start.get() * event.scale))))
    .onEnd(() => {
      if (zoom.get() < 1) zoom.set(withSpring(1, springs.smooth));
      settle();
    });
  const twice = Gesture.Tap()
    .numberOfTaps(2)
    .onEnd((event) => {
      if (zoom.get() > 1.1) {
        zoom.set(withSpring(1, springs.smooth));
        x.set(withSpring(0, springs.smooth));
        y.set(withSpring(0, springs.smooth));
      } else {
        zoom.set(withSpring(2.5, springs.smooth));
        x.set(withSpring((width / 2 - event.x) * 1.5, springs.smooth));
        y.set(withSpring((height / 2 - event.y) * 1.5, springs.smooth));
      }
    });
  const backdrop = useAnimatedStyle(() => ({ opacity: shown.get() * (zoom.get() > 1.02 ? 1 : interpolate(Math.abs(y.get()), [0, height * 0.5], [1, 0.25], "clamp")) }));
  const picture = useAnimatedStyle(() => ({
    opacity: shown.get(),
    transform: [{ translateX: x.get() }, { translateY: y.get() }, { scale: zoom.get() * (0.92 + shown.get() * 0.08) }],
  }));
  const bar = useAnimatedStyle(() => ({ opacity: shown.get() * interpolate(Math.abs(y.get()), [0, 60], [1, 0], "clamp") }));
  return (
    <View style={StyleSheet.absoluteFill} accessibilityViewIsModal>
      <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: "#000000" }, backdrop]} />
      <GestureDetector gesture={Gesture.Simultaneous(pinch, Gesture.Race(twice, pan))}>
        <Animated.View style={[StyleSheet.absoluteFill, picture]}>
          {file !== "loading" && file !== "missing" && <Image source={file} contentFit="contain" accessibilityLabel={media.name} style={{ flex: 1 }} />}
        </Animated.View>
      </GestureDetector>
      <Animated.View style={[{ position: "absolute", top: insets.top + 6, left: 10, right: 10, flexDirection: "row", alignItems: "center", gap: 8 }, bar]}>
        <IconButton icon="close" label="Cerrar imagen" color="#FFFFFF" onPress={close} style={{ backgroundColor: "rgba(0, 0, 0, 0.45)" }} />
        <T variant="label" color="#FFFFFF" numberOfLines={1} style={{ flex: 1 }}>{media.name}</T>
        {position && <T variant="label" color="#FFFFFF" style={{ paddingHorizontal: 12, paddingVertical: 6, borderRadius: 16, backgroundColor: "rgba(0, 0, 0, 0.45)", fontVariant: ["tabular-nums"] }}>{position}</T>}
      </Animated.View>
      {position && wide && ([-1, 1] as const).map((step) => (
        <View key={step} style={[{ position: "absolute", top: height / 2 - 24 }, step < 0 ? { left: 18 } : { right: 18 }]}>
          <IconButton icon={step < 0 ? "chevronLeft" : "chevronRight"} label={step < 0 ? "Imagen anterior" : "Imagen siguiente"} size="lg" color="#FFFFFF" onPress={() => void onStep(step)} style={{ backgroundColor: "rgba(0, 0, 0, 0.45)" }} />
        </View>
      ))}
    </View>
  );
}
