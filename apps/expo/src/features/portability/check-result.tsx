import { useEffect, useRef, useState } from "react";
import { View } from "react-native";
import { Button, Notice, Progress, T } from "@/ui";
import { checkArchive, type ArchiveCheck } from "./archive/read";
import type { PackedFile } from "./archive/zip";
import { many } from "./parts";

type Check = { phase: "idle" } | { phase: "working"; ratio: number } | { phase: "failed"; error: string } | { phase: "done"; result: ArchiveCheck };
/** Opens the copy again from the file and counts what is inside. */
export function CheckCopy({ file }: { file: PackedFile }) {
  const [check, setCheck] = useState<Check>({ phase: "idle" });
  const work = useRef<AbortController | null>(null);
  useEffect(() => () => work.current?.abort(), []);
  const start = async () => {
    const control = new AbortController();
    work.current = control;
    setCheck({ phase: "working", ratio: 0 });
    try {
      const result = await checkArchive(file, control.signal, (ratio) => setCheck({ phase: "working", ratio }));
      setCheck(result.ok ? { phase: "done", result: result.value } : { phase: "failed", error: result.error.message });
    } catch {
      if (!control.signal.aborted) setCheck({ phase: "failed", error: "No se ha podido leer la copia." });
    }
  };
  if (check.phase === "idle") return <Button full variant="glass" icon="shieldCheck" onPress={() => void start()}>Comprobar la copia</Button>;
  if (check.phase === "working")
    return (
      <View style={{ gap: 8 }}>
        <T variant="callout" tone="muted">Abriéndola y contando lo que hay…</T>
        <Progress ratio={check.ratio} label="Comprobando la copia" />
      </View>
    );
  if (check.phase === "failed") return <Notice tone="danger">{`${check.error} Haz otra copia.`}</Notice>;
  const { entries, wiki, masks, messages, files, problems } = check.result;
  const found = [
    messages && many(messages, "mensaje", "mensajes"), entries && many(entries, "Entrada", "Entradas"), wiki && many(wiki, "página de wiki", "páginas de wiki"),
    masks && many(masks, "Máscara", "Máscaras"), files && many(files, "archivo", "archivos"),
  ].filter(Boolean).join(", ");
  return problems.length
    ? <Notice tone="warning">{`La copia se abre, pero algo no cuadra. ${problems.join(" ")}`}</Notice>
    : <Notice tone="success">{`La copia se abre bien${found ? `. Dentro hay ${found}.` : "."}`}</Notice>;
}
