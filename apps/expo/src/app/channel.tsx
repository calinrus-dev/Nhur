import { useLocalSearchParams } from "expo-router";
import { Relocate, routes } from "@/ui";

/** Shared links point here with `channel`. The conversation lives in `/chat`. */
export default function ChannelLink() {
  const { channel } = useLocalSearchParams<{ channel?: string }>();
  return <Relocate href={channel ? routes.chat(channel) : routes.chats()} />;
}
