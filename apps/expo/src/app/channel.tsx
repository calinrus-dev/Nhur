import { Redirect, useLocalSearchParams } from "expo-router";
import { routes } from "@/ui";

/** Shared links point here with `channel`. The conversation lives in `/chat`. */
export default function ChannelLink() {
  const { channel } = useLocalSearchParams<{ channel?: string }>();
  return <Redirect href={channel ? routes.chat(channel) : routes.chats()} />;
}
