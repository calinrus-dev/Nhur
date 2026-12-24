import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { packSummary, pieceKindNames, pieceSummary, plainPieces, type Pack, type PackContent, type Piece } from "@nhur/domain";
import { withAlpha } from "@nhur/ui";
import { Badge, GlowEdge, gradient, Icon, Picture, Press, Row, T, useTheme } from "@/ui";
import { isHouse } from "./sheets";
import { pieceIcons } from "./use-pieces";

/** Colours of the look that the pack brings, to recognise it before reading its name. */
const lookOf = (pack: PackContent) => plainPieces(pack.pieces).find((piece): piece is Extract<Piece, { kind: "theme" }> => piece.kind === "theme")?.content.theme;
export const authorLine = (pack: Pack) => (isHouse(pack) ? "De la casa" : pack.brought ? `De ${pack.author || "alguien sin firma"}` : "Tuyo");

export function PackCover({ pack, height, children }: { pack: PackContent; height: number; children?: ReactNode }) {
  const theme = useTheme(), look = lookOf(pack), canvas = look?.canvas ?? theme.canvas;
  return (
    <View style={{ height, justifyContent: "flex-end" }}>
      {/* An address of the web would tell its owner who is looking at the pack. */}
      <Picture source={pack.cover?.startsWith("https:") ? null : pack.cover} style={StyleSheet.absoluteFill} />
      <View style={[StyleSheet.absoluteFill, gradient(`linear-gradient(180deg, ${withAlpha(canvas, 0.05)} 20%, ${withAlpha(canvas, 0.92)} 100%)`)]} />
      {look?.accent && <View style={[{ height: 3, backgroundColor: look.accent }, gradient(`linear-gradient(90deg, ${look.accent}, ${look.accentAlt ?? look.accent})`)]} />}
      {children}
    </View>
  );
}
export function PackCard({ pack, selected, onPress }: { pack: Pack; selected?: boolean; onPress: () => void }) {
  const theme = useTheme(), summary = packSummary(pack.pieces);
  return (
    <Press label={`${pack.title}. ${pack.description} ${summary}`} selected={selected} haptic="select" pressScale={0.98} onPress={onPress} style={{ flex: 1, borderRadius: theme.radius.lg, borderCurve: "continuous", overflow: "hidden", borderWidth: 1, borderColor: selected ? theme.accent : theme.line, backgroundColor: selected ? theme.wash : theme.glassFill }}>
      <PackCover pack={pack} height={84} />
      <View style={{ gap: 3, padding: 12 }}>
        <T variant="label" weight="semibold" numberOfLines={1}>{pack.title}</T>
        <T variant="caption" tone="muted" numberOfLines={2}>{pack.description || summary}</T>
      </View>
      {selected && <GlowEdge radius={theme.radius.lg} width={2} />}
    </Press>
  );
}
/** What is inside, one line for each piece. */
export function PieceList({ pieces, right }: { pieces: readonly Piece[]; right?: (index: number) => ReactNode }) {
  return (
    <View style={{ marginHorizontal: -8 }}>
      {pieces.map((piece, index) => <Row key={index} icon={pieceIcons[piece.kind]} title={piece.name} subtitle={pieceSummary(piece) === piece.name ? pieceKindNames[piece.kind] : pieceSummary(piece)} right={right?.(index)} />)}
    </View>
  );
}
export function PackIntro({ pack }: { pack: Pack }) {
  const theme = useTheme();
  return (
    <>
      <View style={{ borderRadius: theme.radius.lg, borderCurve: "continuous", overflow: "hidden" }}><PackCover pack={pack} height={136} /></View>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
        <Badge icon={isHouse(pack) ? "sparkles" : "user"}>{authorLine(pack)}</Badge>
        <T variant="caption" tone="muted" style={{ flex: 1 }}>{packSummary(pack.pieces)}</T>
      </View>
      {!!pack.description && <T variant="callout">{pack.description}</T>}
    </>
  );
}
export function Note({ icon, children }: { icon: "info" | "lock"; children: string }) {
  const theme = useTheme();
  return (
    <View style={{ flexDirection: "row", gap: 8 }}>
      <Icon name={icon} size={15} color={theme.inkMuted} />
      <T variant="caption" tone="muted" style={{ flex: 1 }}>{children}</T>
    </View>
  );
}
