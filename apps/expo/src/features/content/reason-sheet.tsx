import { useState, type ReactNode } from "react";
import { View } from "react-native";
import { Button, Chip, Field, Sheet, T } from "@/ui";

/** Asks why before something that another person will read. */
export function ReasonSheet({ open, onClose, title, body, reasons, action, danger = false, limit = 500, extra, onSend }: {
  open: boolean;
  onClose: () => void;
  title: string;
  body: string;
  reasons: string[];
  action: string;
  danger?: boolean;
  limit?: number;
  /** Other choices, under the reason. */
  extra?: ReactNode;
  /** Resolves to an error to show, or null when it is done. */
  onSend: (reason: string) => Promise<string | null>;
}) {
  const [reason, setReason] = useState(""), [error, setError] = useState(""), [busy, setBusy] = useState(false);
  async function send() {
    setBusy(true);
    const problem = await onSend(reason.trim());
    setBusy(false);
    if (problem) return setError(problem);
    setReason("");
    setError("");
    onClose();
  }
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={title}
      footer={<Button full variant={danger ? "danger" : "primary"} loading={busy} disabled={!reason.trim()} onPress={() => void send()}>{action}</Button>}
    >
      <T variant="callout" tone="muted">{body}</T>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        {reasons.map((option) => <Chip key={option} selected={reason === option} onPress={() => setReason(option)}>{option}</Chip>)}
      </View>
      <Field label="Motivo" value={reason} onChangeText={setReason} maxLength={limit} counter multiline placeholder="Cuéntalo con tus palabras" error={error} />
      {extra}
    </Sheet>
  );
}
