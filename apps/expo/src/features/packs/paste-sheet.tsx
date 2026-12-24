import { View } from "react-native";
import { pieceSummary, relativeTime, type Piece } from "@nhur/domain";
import { useSocialSelector } from "@/features/social/social-context";
import { Empty, IconButton, Row, Sheet, T, toast } from "@/ui";
import { landed, privatePictures } from "./land";
import { showPackView, type PasteTarget } from "./sheets";
import { pieceIcons, useOwnPacks, usePieces, useSavedPieces } from "./use-pieces";

const isText = (piece: Piece) => piece.kind === "blocks" || piece.kind === "entry";
const fits = (piece: Piece, target: PasteTarget) => ("insert" in target ? isText(piece) : target.channelId ? piece.kind === "theme" : !isText(piece));

export function PasteSheet({ open, onClose, target }: { open: boolean; onClose: () => void; target: PasteTarget }) {
  const copies = useSocialSelector((s) => s.copies ?? []), saved = useSavedPieces(), packs = useOwnPacks(), { forgetCopy } = usePieces();
  const recent = copies.filter((copy) => fits(copy.piece, target)), kept = saved.filter((item) => fits(item.piece, target)).toReversed();
  const page = "insert" in target, whole = !page && !target.channelId && target.groupId === undefined;
  const put = (piece: Piece, fromSpaceId: string | null) => {
    if (!page) return showPackView({ name: "use", title: piece.name, pieces: [piece], target, fromSpaceId });
    onClose();
    const [ready] = landed([piece], fromSpaceId === target.spaceId);
    if (ready?.kind !== "blocks" && ready?.kind !== "entry") return;
    target.insert(ready.content.body);
    if (privatePictures(ready) < privatePictures(piece)) toast.info("Alguna imagen no se ha pegado: solo se ve en el Entorno del que viene.");
  };
  return (
    <Sheet open={open} onClose={onClose} title="Pegar" size={recent.length + kept.length > 6 ? "tall" : "auto"}>
      {recent.length + kept.length === 0 && <Empty icon="copy" title="Nada que pegar aquí" body={page ? "Copia unos bloques o una Entrada tuya y aparecerán aquí." : "Usa Copiar en un Canal, un rol, una wiki o un aspecto y vuelve."} />}
      {recent.length > 0 && (
        <View style={{ gap: 4 }}>
          <T variant="label" tone="muted">Lo último que has copiado</T>
          <View style={{ marginHorizontal: -8 }}>
            {recent.map(({ id, piece, spaceId, at }) => (
              <Row key={id} icon={pieceIcons[piece.kind]} title={piece.name} subtitle={`${pieceSummary(piece)} · ${relativeTime(at)}`} right={<IconButton icon="close" size="sm" label={`Olvidar ${piece.name}`} onPress={() => void forgetCopy(id)} />} onPress={() => put(piece, spaceId)} />
            ))}
          </View>
        </View>
      )}
      {kept.length > 0 && (
        <View style={{ gap: 4 }}>
          <T variant="label" tone="muted">Tus plantillas</T>
          <View style={{ marginHorizontal: -8 }}>{kept.map(({ id, title, piece }) => <Row key={id} icon={pieceIcons[piece.kind]} title={title} subtitle={pieceSummary(piece)} right={null} onPress={() => put(piece, null)} />)}</View>
        </View>
      )}
      {whole && packs.length > 0 && (
        <View style={{ gap: 4 }}>
          <T variant="label" tone="muted">Tus packs</T>
          <View style={{ marginHorizontal: -8 }}>
            {packs.map((pack) => <Row key={pack.id} icon="gift" title={pack.title} subtitle={pack.pieces.length === 1 ? "1 pieza" : `${pack.pieces.length} piezas`} onPress={() => showPackView({ name: "use", title: pack.title, pieces: pack.pieces, target, packId: pack.id, brought: pack.brought })} />)}
          </View>
        </View>
      )}
      {!page && <View style={{ marginHorizontal: -8 }}><Row icon="code" title="Usar un código o un fichero" subtitle="De un pack o de un aspecto" onPress={() => showPackView({ name: "bring" })} /></View>}
    </Sheet>
  );
}
