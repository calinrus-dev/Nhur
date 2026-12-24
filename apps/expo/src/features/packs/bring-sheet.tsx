import { useEffect, useState } from "react";
import * as Clipboard from "expo-clipboard";
import { decodePack, hasPackCode, type PackContent } from "@nhur/domain";
import type { Failure, Result } from "@nhur/core";
import { Button, Divider, Field, Sheet } from "@/ui";
import { outside, themePiece } from "./land";
import { arrivedPack } from "./pack-sheet";
import { pickPackFile } from "./share";
import { showPackView } from "./sheets";

const isCode = (text: string) => hasPackCode(text) || text.includes("nhur-tema:");
export function BringSheet({ open, onClose, code = "" }: { open: boolean; onClose: () => void; code?: string }) {
  const [text, setText] = useState(code), [error, setError] = useState(""), [busy, setBusy] = useState(false);
  useEffect(() => {
    if (code) return;
    // Without access to the clipboard the person pastes it by hand.
    void Clipboard.getStringAsync().then((copied) => isCode(copied) && setText(copied.trim()), () => {});
  }, [code]);
  const show = (result: Result<PackContent, Failure>) => (result.ok ? showPackView({ name: "arrived", pack: arrivedPack(result.value) }) : setError(result.error.message));
  const read = () => {
    const look = themePiece(text);
    if (look) showPackView({ name: "use", title: look.name, pieces: [look], brought: true });
    else show(decodePack(text, outside));
  };
  const pick = async () => {
    setBusy(true);
    try {
      const result = await pickPackFile();
      if (result) show(result);
    } catch {
      setError("No se ha podido abrir el fichero.");
    } finally {
      setBusy(false);
    }
  };
  return (
    <Sheet open={open} onClose={onClose} title="Traer un pack" subtitle="Antes de guardarlo verás qué lleva" footer={<Button full disabled={!text.trim()} onPress={read}>Ver qué trae</Button>}>
      <Field label="Código" value={text} error={error || undefined} multiline autoCapitalize="none" autoCorrect={false} numberOfLines={3} placeholder="nhur-pack:1:…" style={{ maxHeight: 180, overflow: "hidden" }} onChangeText={(next) => { setText(next); setError(""); }} />
      <Divider label="o" />
      <Button full variant="glass" icon="file" loading={busy} onPress={() => void pick()}>Abrir un fichero .nhur</Button>
    </Sheet>
  );
}
