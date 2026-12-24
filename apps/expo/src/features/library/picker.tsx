import { useState } from "react";
import { View } from "react-native";
import type { Block } from "@nhur/domain";
import { fileKind, fileSize } from "@/blocks/renderer/file-card";
import { useOwnerId } from "@/data/social/selectors";
import { useSocialActions, useSocialSelector } from "@/features/social/social-context";
import { Button, Empty, Picture, Row, SearchField, Sheet, toast, useTheme } from "@/ui";
import { fileOf, isFile, pickFiles, withFiles, type FileType } from "./files";

/** Uploads to the library and tells what went wrong. */
export function useUpload() {
  const ownerId = useOwnerId(), { update } = useSocialActions();
  const [busy, setBusy] = useState(false);
  const upload = async (type: FileType, multiple = false) => {
    setBusy(true);
    try {
      const files = await pickFiles(ownerId, type, multiple);
      if (!files?.length) return [];
      const result = await update(withFiles(files));
      if (!result.ok) toast.error(result.error.message);
      return files;
    } catch (error) {
      toast.error(error instanceof Error && error.message ? error.message : "No se ha podido abrir el archivo.");
      return [];
    } finally {
      setBusy(false);
    }
  };
  return { upload, busy };
}
/** Files of the library to put in a page. */
export function FilePicker({ open, type, onClose, onPick }: { open: boolean; /** Only these. */ type?: FileType; onClose: () => void; onPick: (blocks: Block[]) => void }) {
  const theme = useTheme(), { upload, busy } = useUpload();
  const [query, setQuery] = useState("");
  const files = useSocialSelector((s) => (s.blockTemplates ?? []).filter((item) => !item.archived && isFile(item)));
  const term = query.trim().toLocaleLowerCase("es");
  const shown = files.filter((item) => (!type || fileOf(item.block)?.type === type) && item.title.toLocaleLowerCase("es").includes(term)).toReversed();
  const pick = (blocks: Block[]) => {
    if (!blocks.length) return;
    onClose();
    onPick(blocks);
  };
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Tu biblioteca"
      size="tall"
      footer={<Button full variant="glass" icon="upload" loading={busy} onPress={() => void upload(type ?? "file", !type).then((added) => pick(added.map((item) => item.block)))}>Subir del dispositivo</Button>}
    >
      {files.length > 5 && <SearchField value={query} onChangeText={setQuery} placeholder="Buscar un archivo" />}
      {shown.length ? (
        <View style={{ marginHorizontal: -8 }}>
          {shown.map((item) => {
            const file = fileOf(item.block)!, kind = fileKind(item.title, file.mime);
            return (
              <Row
                key={item.id}
                title={item.title}
                subtitle={[kind.label, file.size ? fileSize(file.size) : ""].filter(Boolean).join(" · ")}
                icon={kind.icon}
                left={file.type === "image" ? <Picture source={file.url} style={{ width: 42, height: 42, borderRadius: theme.radius.sm }} /> : undefined}
                right={null}
                onPress={() => pick([item.block])}
              />
            );
          })}
        </View>
      ) : <Empty icon="folder" title={term ? "Sin resultados" : "Aún no hay archivos"} body={term ? "Prueba con otra palabra." : "Lo que subas aquí lo tendrás a mano en todas tus Entradas."} />}
    </Sheet>
  );
}
