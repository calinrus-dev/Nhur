import { useEffect, useRef, useState } from "react";
import { BackHandler, Platform, ScrollView, StyleSheet, useWindowDimensions, View } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, { FadeIn, FadeOut, useAnimatedStyle, useSharedValue, withSpring } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { scheduleOnRN } from "react-native-worklets";
import { gradient, IconButton, Picture, Portal, springs, T } from "@/ui";
import type { EntryPicture } from "./pictures";

/** Full screen pictures. Swipe to change, pinch or double tap to zoom, drag down to close. */
export function PictureViewer({ pictures, index, onClose }: { pictures: EntryPicture[]; index: number | null; onClose: () => void }) {
  return index === null || !pictures.length ? null : (
    <Portal>
      <Viewer pictures={pictures} start={Math.min(Math.max(0, index), pictures.length - 1)} onClose={onClose} />
    </Portal>
  );
}
function Viewer({ pictures, start, onClose }: { pictures: EntryPicture[]; start: number; onClose: () => void }) {
  const { width, height } = useWindowDimensions(), insets = useSafeAreaInsets();
  const pager = useRef<ScrollView>(null);
  const [current, setCurrent] = useState(start);
  const [zoomed, setZoomed] = useState(false);
  const go = (next: number) => {
    setCurrent(next);
    pager.current?.scrollTo({ x: next * width, animated: true });
  };
  useEffect(() => {
    if (Platform.OS === "web") {
      const press = (event: KeyboardEvent) => {
        if (event.key === "Escape") onClose();
        const step = event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0;
        const next = current + step;
        if (step && pictures[next]) {
          setCurrent(next);
          pager.current?.scrollTo({ x: next * width, animated: true });
        }
      };
      window.addEventListener("keydown", press);
      return () => window.removeEventListener("keydown", press);
    }
    const back = BackHandler.addEventListener("hardwareBackPress", () => {
      onClose();
      return true;
    });
    return () => back.remove();
  }, [current, onClose, pictures, width]);
  const { caption } = pictures[current];
  return (
    <Animated.View entering={FadeIn.duration(180)} exiting={FadeOut.duration(140)} accessibilityViewIsModal style={[StyleSheet.absoluteFill, { backgroundColor: "rgba(0, 0, 0, 0.96)" }]}>
      <ScrollView
        ref={pager}
        horizontal
        pagingEnabled
        scrollEnabled={!zoomed}
        contentOffset={{ x: start * width, y: 0 }}
        showsHorizontalScrollIndicator={false}
        onLayout={() => pager.current?.scrollTo({ x: current * width, animated: false })}
        onMomentumScrollEnd={(event) => setCurrent(Math.min(pictures.length - 1, Math.max(0, Math.round(event.nativeEvent.contentOffset.x / width))))}
      >
        {pictures.map((picture, position) => (
          <View key={position} style={{ width, height }}>
            {Math.abs(position - current) < 2 && (
              <ZoomablePicture picture={picture} onZoom={setZoomed} onDismiss={onClose} />
            )}
          </View>
        ))}
      </ScrollView>
      <View pointerEvents="box-none" style={[s.top, { paddingTop: insets.top + 8 }]}>
        <T variant="label" color="#FFFFFF" style={{ flex: 1 }}>{pictures.length > 1 ? `${current + 1} de ${pictures.length}` : ""}</T>
        <IconButton icon="close" label="Cerrar imagen" color="#FFFFFF" onPress={onClose} />
      </View>
      {Platform.OS === "web" && current > 0 && (
        <IconButton icon="chevronLeft" label="Imagen anterior" size="lg" color="#FFFFFF" onPress={() => go(current - 1)} style={[s.arrow, { left: 12 }]} />
      )}
      {Platform.OS === "web" && current < pictures.length - 1 && (
        <IconButton icon="chevronRight" label="Imagen siguiente" size="lg" color="#FFFFFF" onPress={() => go(current + 1)} style={[s.arrow, { right: 12 }]} />
      )}
      {!!caption && !zoomed && (
        <View pointerEvents="none" style={[s.caption, gradient("linear-gradient(180deg, rgba(0, 0, 0, 0), rgba(0, 0, 0, 0.8))"), { paddingBottom: insets.bottom + 24 }]}>
          <T variant="callout" color="#FFFFFF" align="center" style={{ maxWidth: 640, alignSelf: "center" }}>{caption}</T>
        </View>
      )}
    </Animated.View>
  );
}
function ZoomablePicture({ picture, onZoom, onDismiss }: { picture: EntryPicture; onZoom: (zoomed: boolean) => void; onDismiss: () => void }) {
  const scale = useSharedValue(1), base = useSharedValue(1);
  const x = useSharedValue(0), y = useSharedValue(0), fromX = useSharedValue(0), fromY = useSharedValue(0);
  const [zoomed, setZoomed] = useState(false);
  const settle = (next: boolean) => {
    setZoomed(next);
    onZoom(next);
  };
  const reset = () => {
    "worklet";
    scale.set(withSpring(1, springs.smooth));
    base.set(1);
    x.set(withSpring(0, springs.smooth));
    y.set(withSpring(0, springs.smooth));
    fromX.set(0);
    fromY.set(0);
    scheduleOnRN(settle, false);
  };
  const pinch = Gesture.Pinch()
    .onUpdate((event) => scale.set(Math.min(5, Math.max(0.8, base.get() * event.scale))))
    .onEnd(() => {
      if (scale.get() < 1.1) reset();
      else {
        base.set(scale.get());
        scheduleOnRN(settle, true);
      }
    });
  const move = Gesture.Pan()
    .enabled(zoomed)
    .onUpdate((event) => {
      x.set(fromX.get() + event.translationX);
      y.set(fromY.get() + event.translationY);
    })
    .onEnd(() => {
      fromX.set(x.get());
      fromY.set(y.get());
    });
  const dismiss = Gesture.Pan()
    .enabled(!zoomed)
    .activeOffsetY([-1000, 18])
    .failOffsetX([-14, 14])
    .onUpdate((event) => y.set(Math.max(0, event.translationY)))
    .onEnd((event) => {
      if (event.translationY > 120 || event.velocityY > 900) scheduleOnRN(onDismiss);
      else y.set(withSpring(0, springs.smooth));
    });
  const double = Gesture.Tap()
    .numberOfTaps(2)
    .onEnd(() => {
      if (scale.get() > 1.1) reset();
      else {
        scale.set(withSpring(2.4, springs.smooth));
        base.set(2.4);
        scheduleOnRN(settle, true);
      }
    });
  const motion = useAnimatedStyle(() => ({ transform: [{ translateX: x.get() }, { translateY: y.get() }, { scale: scale.get() }] }));
  return (
    <GestureDetector gesture={Gesture.Race(double, Gesture.Simultaneous(pinch, move), dismiss)}>
      <Animated.View style={[{ flex: 1 }, motion]}>
        <Picture source={picture.source} fit="contain" label={picture.alt || "Imagen"} style={[{ flex: 1, backgroundColor: "transparent" }, gradient("none")]} />
      </Animated.View>
    </GestureDetector>
  );
}
const s = StyleSheet.create({
  top: { position: "absolute", top: 0, left: 0, right: 0, flexDirection: "row", alignItems: "center", paddingHorizontal: 16 },
  arrow: { position: "absolute", top: "50%", marginTop: -26, backgroundColor: "rgba(255, 255, 255, 0.12)" },
  caption: { position: "absolute", left: 0, right: 0, bottom: 0, paddingHorizontal: 24, paddingTop: 48 },
});
