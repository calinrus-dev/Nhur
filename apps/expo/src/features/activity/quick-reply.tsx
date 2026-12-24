import { useState } from "react";
import { View } from "react-native";
import { randomUUID } from "expo-crypto";
import { MESSAGE_LIMIT, memberView } from "@nhur/domain";
import { useSendMessage } from "@/features/chat/use-conversation";
import { useSocialActions, useSocialStore } from "@/features/social/social-context";
import { Field, IconButton, toast } from "@/ui";
import type { ReplyTarget } from "./notices";

/** Answers a message or a comment from the list. */
export function QuickReply({ target, name, onSent }: { target: ReplyTarget; name: string; onSent: () => void }) {
  const store = useSocialStore(), { mutate } = useSocialActions();
  const sendMessage = useSendMessage(target.to === "message" ? target.conversationId : "");
  const [text, setText] = useState(""), [error, setError] = useState(""), [busy, setBusy] = useState(false);
  async function deliver(body: string): Promise<string | null> {
    const state = store.getState();
    if (target.to === "message") {
      const replyTo = state.messages.find((message) => message.id === target.messageId);
      return replyTo ? sendMessage({ kind: "text", body }, { replyTo }) : "Ese mensaje ya no está.";
    }
    const comment = state.comments?.find((item) => item.id === target.commentId);
    if (!comment) return "Ese comentario ya no está.";
    const result = await mutate({
      type: "comment_save",
      comment: {
        id: randomUUID(), target: comment.target, targetId: comment.targetId, spaceId: comment.spaceId, parentId: comment.parentId ?? comment.id,
        authorId: state.ownerId, authorName: memberView(state, state.ownerId, comment.spaceId).name.slice(0, 40), body, createdAt: new Date().toISOString(), likes: [],
      },
    });
    return result.ok ? null : result.error.message;
  }
  async function send() {
    const body = text.trim();
    if (busy || !body) return;
    setBusy(true);
    const problem = await deliver(body);
    setBusy(false);
    if (problem) return setError(problem);
    toast.success(`Respuesta enviada a ${name}`);
    onSent();
  }
  return (
    <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 8 }}>
      <Field
        autoFocus
        accessibilityLabel={`Responder a ${name}`}
        placeholder={`Responder a ${name}`}
        value={text}
        onChangeText={(next) => { setText(next); setError(""); }}
        maxLength={target.to === "message" ? MESSAGE_LIMIT : 2000}
        error={error}
        returnKeyType="send"
        onSubmitEditing={() => void send()}
        style={{ flex: 1 }}
      />
      <IconButton icon="send" label="Enviar" variant="primary" disabled={!text.trim() || busy} busy={busy} onPress={() => void send()} style={{ marginTop: 4 }} />
    </View>
  );
}
