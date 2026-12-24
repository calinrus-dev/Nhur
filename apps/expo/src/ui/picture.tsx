import { useEffect, useSyncExternalStore } from "react";
import { View, type StyleProp, type ViewStyle } from "react-native";
import { Image, type ImageContentFit, type ImageSource } from "expo-image";
import type { PictureRef } from "@nhur/domain";
import { mixHex, withAlpha } from "@nhur/ui";
import { loadLocalMedia } from "@/data/media/local-media";
import { readyRemoteMedia, remoteMediaRenewal, resolveRemoteMedia } from "@/data/media/remote-media";
import { useSocialSelector, useSocialStatus } from "@/features/social/social-context";
import { bundledPictures, type BundledPicture } from "./assets";
import { gradient } from "./gradient";
import { useTheme } from "./theme";

/** Copies of this device that are already open, by account and file. */
const opened = new Map<string, string>();
const watchers = new Set<() => void>();
const subscribe = (watcher: () => void) => {
  watchers.add(watcher);
  return () => void watchers.delete(watcher);
};
const announce = () => watchers.forEach((watcher) => watcher());

/** Turns a `PictureRef` into something an image can show. Null while loading or when it is missing. */
export function usePicture(ref: PictureRef | null | undefined): ImageSource | number | null {
  const ownerId = useSocialSelector((s) => s.ownerId);
  const { demo, online } = useSocialStatus();
  const remote = !!ref?.startsWith("media:");
  const file = ref && (remote || ref.startsWith("local:")) ? ref : null;
  const id = file?.slice(6).toLowerCase();
  const key = `${ownerId}/${id}`;
  const uri = useSyncExternalStore(
    subscribe,
    () => (file ? (opened.get(key) ?? (remote ? readyRemoteMedia(file) : null)) : null),
    () => null,
  );
  useEffect(() => {
    if (!file || !id || opened.has(key)) return;
    let active = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const link = async () => {
      const address = await resolveRemoteMedia(file);
      if (!active || !address) return;
      announce();
      timer = setTimeout(() => void link(), remoteMediaRenewal(file) + 1000);
    };
    void loadLocalMedia(ownerId, id).catch(() => null).then((copy) => {
      if (copy) {
        opened.set(key, copy);
        announce();
      } else if (active && remote && !demo && online) void link();
    });
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [file, id, key, ownerId, remote, demo, online]);
  if (!ref) return null;
  if (ref.startsWith("asset:")) return bundledPictures[ref.slice(6) as BundledPicture] ?? null;
  // The address changes with each renewal. The key keeps the downloaded picture.
  if (file) return uri ? { uri, ...(remote && { cacheKey: file }) } : null;
  return ref.startsWith("https://") ? { uri: ref } : null;
}

/** Picture with a themed gradient while it loads or when there is none. */
export function Picture({
  source,
  style,
  fit = "cover",
  label,
  blur = 0,
  focus = 0.5,
}: {
  source: PictureRef | null | undefined;
  style?: StyleProp<ViewStyle>;
  fit?: ImageContentFit;
  label?: string;
  blur?: number;
  /** Part that stays in view when it does not fit: 0 is its top, 1 its bottom. */
  focus?: number;
}) {
  const theme = useTheme();
  const image = usePicture(source);
  return (
    <View
      style={[
        { overflow: "hidden", backgroundColor: mixHex(theme.canvas, theme.accent, 0.16) },
        gradient(
          `radial-gradient(circle at 18% 12%, ${withAlpha(theme.accent, 0.75)} 0%, ${withAlpha(theme.accent, 0)} 58%), radial-gradient(circle at 88% 92%, ${withAlpha(theme.accentAlt, 0.6)} 0%, ${withAlpha(theme.accentAlt, 0)} 55%)`,
        ),
        style,
      ]}
    >
      {image !== null && (
        <Image
          source={image}
          contentFit={fit}
          contentPosition={{ left: "50%", top: `${Math.round(focus * 1000) / 10}%` }}
          transition={220}
          blurRadius={blur}
          accessible={!!label}
          accessibilityLabel={label ?? ""}
          style={{ position: "absolute", inset: 0 }}
        />
      )}
    </View>
  );
}
