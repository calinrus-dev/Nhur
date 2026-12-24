import { useState } from "react";
import { ScrollView, View } from "react-native";
import { cellTags, columnTotal, sortedRows, tableColumns, type TableColumn } from "@nhur/blocks";
import { legible, withAlpha } from "@nhur/ui";
import { Avatar, Button, Chip, Icon, Press, ScrollRow, SearchField, T, useTheme } from "@/ui";
import { Tick } from "./marks";

const tints = ["#8B5CF6", "#3B82F6", "#14B8A6", "#22C55E", "#EAB308", "#F97316", "#EF4444", "#EC4899"];
/** Its own colour, or always the same one for the same word. */
export const tagColor = (column: TableColumn, label: string) =>
  column.tags?.find((tag) => tag.label === label)?.color ?? tints[[...label].reduce((sum, letter) => (sum * 31 + letter.charCodeAt(0)) >>> 0, 7) % tints.length];
export function TagMark({ label, color }: { label: string; color: string }) {
  const theme = useTheme();
  return (
    <View style={{ paddingHorizontal: 8, paddingVertical: 2, borderRadius: theme.radius.xs, backgroundColor: withAlpha(color, 0.22) }}>
      <T variant="caption" weight="medium" color={legible(color, [theme.canvas, theme.raised], 4.8)} numberOfLines={1}>{label}</T>
    </View>
  );
}
export const cellDate = (text: string) => {
  const date = /^\d{4}-\d{2}-\d{2}$/.test(text) ? new Date(`${text}T12:00:00`) : null;
  return date && Number.isFinite(date.getTime()) ? date.toLocaleDateString("es-ES", { day: "numeric", month: "short", year: "numeric" }) : text;
};
export function TableCell({ text, column, strong }: { text: string; column: TableColumn; strong?: boolean }) {
  if (column.type === "check") return <Tick on={!!text} />;
  if (!text) return null;
  if (column.type === "tag") return <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 5 }}>{cellTags(text).map((tag) => <TagMark key={tag} label={tag} color={tagColor(column, tag)} />)}</View>;
  if (column.type === "person")
    return (
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        {cellTags(text).map((name) => (
          <View key={name} style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
            <Avatar name={name} size={22} shape="circle" />
            <T variant="callout" numberOfLines={1}>{name}</T>
          </View>
        ))}
      </View>
    );
  return <T selectable variant="callout" weight={strong ? "medium" : undefined} style={column.type === "number" ? { textAlign: "right", fontVariant: ["tabular-nums"] } : undefined}>{column.type === "date" ? cellDate(text) : text}</T>;
}
export const columnWidth = (total: number, columns: number) => Math.max(132, total / columns);

export function TableBlock({ props }: { props: Record<string, unknown> }) {
  const theme = useTheme();
  const rows = props.rows as string[][], header = !!props.header, columns = tableColumns(props);
  const [width, setWidth] = useState(0), [filtering, setFiltering] = useState(false), [query, setQuery] = useState("");
  const [order, setOrder] = useState<{ column: number; descending: boolean } | null>(null), [tag, setTag] = useState<{ column: number; label: string } | null>(null);
  const body = header ? rows.slice(1) : rows;
  const interactive = header && props.sortable === true && body.length > 1;
  const term = query.trim().toLocaleLowerCase("es");
  const shown = (order ? sortedRows(body, order.column, columns[order.column].type, order.descending) : body.map((_, index) => index)).filter(
    (index) => (!term || body[index].some((cell) => cell.toLocaleLowerCase("es").includes(term))) && (!tag || cellTags(body[index][tag.column]).includes(tag.label)),
  );
  const cell = columnWidth(width, columns.length);
  const labels = columns.flatMap((column, index) => (column.type === "tag" ? [...new Set(body.flatMap((row) => cellTags(row[index])))].map((label) => ({ column: index, label })) : []));
  const visible = shown.map((index) => body[index]), totals = columns.some((column) => column.total);
  const box = { width: cell, minHeight: 44, paddingHorizontal: 13, paddingVertical: 10, justifyContent: "center" } as const;
  return (
    <View style={{ gap: 8 }}>
      {interactive && filtering && (
        <View style={{ gap: 8 }}>
          <SearchField value={query} onChangeText={setQuery} placeholder="Filtrar la tabla" />
          {labels.length > 0 && (
            <ScrollRow label="Etiquetas de la tabla" bleed={0}>
              {labels.map((item) => {
                const on = tag?.column === item.column && tag.label === item.label;
                return <Chip key={`${item.column}:${item.label}`} selected={on} onPress={() => setTag(on ? null : item)}>{item.label}</Chip>;
              })}
            </ScrollRow>
          )}
        </View>
      )}
      <View onLayout={(event) => setWidth(event.nativeEvent.layout.width - 2)} style={{ borderRadius: theme.radius.md, borderCurve: "continuous", borderWidth: 1, borderColor: theme.line, overflow: "hidden", backgroundColor: withAlpha(theme.canvas, 0.3) }}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
          <View>
            {header && (
              <View style={{ flexDirection: "row", backgroundColor: theme.wash }}>
                {rows[0].map((title, column) => {
                  const label = title.trim() || `Columna ${column + 1}`, current = order?.column === column ? order : null;
                  const name = <T variant="label" weight="semibold" style={{ flexShrink: 1 }}>{label}</T>;
                  return interactive ? (
                    <Press
                      key={column}
                      label={`Ordenar por ${label}`}
                      hint={current ? (current.descending ? "Orden descendente" : "Orden ascendente") : undefined}
                      selected={!!current}
                      haptic="select"
                      pressScale={1}
                      // The third touch goes back to the order of its author.
                      onPress={() => setOrder(!current ? { column, descending: false } : current.descending ? null : { column, descending: true })}
                      style={[box, { flexDirection: "row", alignItems: "center", justifyContent: "flex-start", gap: 6 }]}
                    >
                      {name}
                      <Icon name={current ? (current.descending ? "chevronDown" : "chevronUp") : "chevronsUpDown"} size={14} color={current ? theme.accentInk : theme.inkFaint} />
                    </Press>
                  ) : <View key={column} style={box}>{name}</View>;
                })}
              </View>
            )}
            {shown.map((index, position) => (
              <View key={index} style={{ flexDirection: "row", borderTopWidth: position || header ? 1 : 0, borderColor: theme.line }}>
                {body[index].map((text, column) => <View key={column} style={box}><TableCell text={text} column={columns[column]} strong={!column} /></View>)}
              </View>
            ))}
            {totals && (
              <View style={{ flexDirection: "row", borderTopWidth: 1, borderColor: theme.lineStrong, backgroundColor: theme.glassFill }}>
                {columns.map((column, index) => (
                  <View key={index} style={box}>
                    {!!column.total && <><T variant="micro" tone="faint">{totalNames[column.total]}</T><T variant="label" weight="semibold">{columnTotal(visible, index, column)}</T></>}
                  </View>
                ))}
              </View>
            )}
          </View>
        </ScrollView>
      </View>
      {!shown.length && <T variant="caption" tone="muted">Ninguna fila coincide.</T>}
      {interactive && body.length > 4 && (
        <Button size="sm" variant="ghost" icon={filtering ? "close" : "filter"} onPress={() => { setFiltering(!filtering); setQuery(""); setTag(null); }}>{filtering ? "Quitar el filtro" : "Filtrar"}</Button>
      )}
    </View>
  );
}
export const totalNames = { count: "Total", sum: "Suma", average: "Media", min: "Mínimo", max: "Máximo" } as const;
