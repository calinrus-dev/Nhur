import { useEffect, useState, useSyncExternalStore } from "react";
import { AppState } from "react-native";
import { ownPrivacy } from "@nhur/domain";
import { useSocialActions, useSocialSelector, useSocialStatus, useSocialStore } from "@/features/social/social-context";
import { realtimeEnabled, topic, wakeTopics, type OwnPresence } from "./hub";
import { LiveFeed } from "./live-feed";
import { openConversations } from "./open-conversations";

/** One connection admits 100 topics. The Spaces beyond this number rely on the periodic sync. */
const MAX_SPACES = 60;

/** Keeps the local copy up to date while there is an account. Renders nothing. */
export function RealtimeBridge() {
  const store = useSocialStore();
  const actions = useSocialActions();
  const { demo, ready, online } = useSocialStatus();
  const ownerId = useSocialSelector((s) => s.ownerId);
  const spaceIds = useSocialSelector((s) => s.memberships.slice(0, MAX_SPACES));
  const opened = useSyncExternalStore(openConversations.subscribe, openConversations.read, openConversations.read);
  const channelIds = useSocialSelector((s) =>
    s.channels.filter((channel) => opened.includes(channel.id)).map((channel) => channel.id),
  );
  const chosenStatus = useSocialSelector((s) => {
    const { status, presence } = ownPrivacy(s);
    return status === "invisible" || presence !== "everyone" ? null : status;
  });
  const [foreground, setForeground] = useState(true);
  const [feed] = useState(() => new LiveFeed(store, actions));
  const active = realtimeEnabled && ready && !demo;

  useEffect(() => () => feed.stop(), [feed]);
  useEffect(() => {
    const subscription = AppState.addEventListener("change", (state) => {
      setForeground(state === "active");
      if (state === "active") wakeTopics();
    });
    return () => subscription.remove();
  }, []);
  useEffect(() => {
    if (online) wakeTopics();
  }, [online]);

  useEffect(() => {
    if (!active) return;
    return topic("user:" + ownerId).watch({
      onEvent: (event, payload) => (event === "refresh" ? feed.refresh() : feed.receive(event, payload)),
      onJoined: (again) => {
        if (again) feed.refresh(1000);
      },
    });
  }, [active, ownerId, feed]);

  useEffect(() => {
    if (!active) return;
    const stops = spaceIds.map((id) =>
      topic("space:" + id).watch({
        onEvent: (event, payload) => (event === "refresh" ? feed.refresh(3000) : feed.receive(event, payload)),
        onJoined: (again) => {
          if (again) feed.refresh(1000);
        },
      }),
    );
    return () => stops.forEach((stop) => stop());
  }, [active, spaceIds, feed]);

  useEffect(() => {
    if (!active) return;
    const stops = channelIds.map((id) =>
      topic("channel:" + id).watch({
        onEvent: (event, payload) => (event === "refresh" ? feed.catchUpSoon(id, 1000) : feed.receive(event, payload)),
        onJoined: () => feed.catchUpSoon(id),
      }),
    );
    return () => stops.forEach((stop) => stop());
  }, [active, channelIds, feed]);

  useEffect(() => {
    if (!active) return;
    const own: OwnPresence | null = chosenStatus && { userId: ownerId, status: foreground ? chosenStatus : "away" };
    spaceIds.forEach((id) => topic("space:" + id).track(own));
  }, [active, spaceIds, ownerId, chosenStatus, foreground]);

  return null;
}
