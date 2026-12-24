import { useState } from "react";
import { View } from "react-native";
import { pieceFrom, pieceSummary, type PieceSource, type SocialState } from "@nhur/domain";
import { useSocialStore } from "@/features/social/social-context";
import { Notice, Row, Segmented, Sheet, T } from "@/ui";
import { showPackView } from "./sheets";
import { useOwnPacks, usePieces } from "./use-pieces";

/** Space that the thing belongs to. Its private pictures can only be seen there. */
function spaceOf(state: SocialState, source: PieceSource): string | null {
  if ("spaceId" in source) return source.spaceId ?? null;
  if (source.kind === "channel") return state.channels.find((item) => item.id === source.channelId)?.spaceId ?? null;
  if (source.kind === "mask") return state.masks?.find((item) => item.id === source.maskId)?.spaceId ?? null;
  return source.kind === "entry" ? (state.entries.find((item) => item.id === source.entryId)?.spaceId ?? null) : null;
}
export function CopySheet({ open, onClose, source }: { open: boolean; onClose: () => void; source: PieceSource }) {
  const store = useSocialStore(), packs = useOwnPacks(), { copyPiece, savePiece, addToPack } = usePieces();
  // As it was when the sheet opened: that is what the person decided to copy.
  const [state] = useState(() => store.getState());
  const mine = source.kind === "mask" && state.masks?.some((mask) => mask.id === source.maskId && mask.ownerId === state.ownerId);
  const [as, setAs] = useState<"character" | "sheet">(source.kind === "mask" && !mine ? "sheet" : "character"), [choosing, setChoosing] = useState(false);
  const found = pieceFrom(state, source.kind === "mask" ? { ...source, as } : source);
  if (!found.ok) return <Sheet open={open} onClose={onClose} title="No se puede copiar"><Notice tone="warning">{found.error.message}</Notice></Sheet>;
  const piece = found.value;
  const collect = async (id: string | null) => {
    const pack = await addToPack(id, piece);
    if (!pack) return;
    if (id) onClose();
    else showPackView({ name: "edit", pack });
  };
  return (
    <Sheet open={open} onClose={onClose} title={choosing ? "¿A qué pack?" : piece.name} subtitle={choosing ? piece.name : pieceSummary(piece)}>
      {mine && !choosing && <Segmented label="Qué se copia" options={[{ value: "character", label: "El personaje" }, { value: "sheet", label: "Solo la ficha" }]} value={as} onChange={setAs} />}
      <View style={{ marginHorizontal: -8 }}>
        {choosing ? (
          <>
            <Row icon="plus" title="Pack nuevo" subtitle="Empieza con esto y añade lo que quieras" onPress={() => void collect(null)} />
            {packs.map((pack) => <Row key={pack.id} icon="gift" title={pack.title} subtitle={pack.pieces.length === 1 ? "1 pieza" : `${pack.pieces.length} piezas`} right={null} onPress={() => void collect(pack.id)} />)}
          </>
        ) : (
          <>
            <Row icon="copy" title="Copiar" subtitle="Para pegarlo en otro sitio de Nhur, o como texto fuera" right={null} onPress={() => { onClose(); void copyPiece(piece, spaceOf(state, source)); }} />
            <Row icon="bookmark" title="Guardar como plantilla" subtitle="En tu Biblioteca, para usarlo cuando quieras" right={null} onPress={() => { onClose(); void savePiece(piece); }} />
            <Row icon="gift" title="Añadir a un pack" subtitle="Varias cosas juntas, para ti o para compartir" onPress={() => setChoosing(true)} />
          </>
        )}
      </View>
      {source.kind === "space" && !choosing && <T variant="caption" tone="muted">Se copian sus Canales, roles, aspecto, normas, fichas y wiki. Las personas, los mensajes y las Entradas se quedan aquí.</T>}
    </Sheet>
  );
}
