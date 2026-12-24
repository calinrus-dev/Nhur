import { useLocalSearchParams } from "expo-router";
import { useEffect } from "react";
import { chooseVoice } from "./composer";
import { Conversation } from "./conversation";

export function ChatScreen() {
  const { id, mask, message } = useLocalSearchParams<{ id?: string; mask?: string; message?: string }>();
  useEffect(() => {
    if (id && mask) chooseVoice(id, mask);
  }, [id, mask]);
  return <Conversation id={id ?? ""} message={message} />;
}
