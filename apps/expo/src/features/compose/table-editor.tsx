import { useState } from "react";
import { ScrollView, View } from "react-native";
import type { Block } from "@nhur/domain";
import { cellTags, columnTotal, columnTotals, columnTypes, TABLE_COLUMNS, TABLE_ROWS, tableColumns, TICK, type ColumnType, type TableColumn } from "@nhur/blocks";
import { withAlpha } from "@nhur/ui";
import { Tick } from "@/blocks/renderer/marks";
import { cellDate, columnWidth, TableCell, TagMark, tagColor, totalNames } from "@/blocks/renderer/table-block";
import { useSocialSelector } from "@/features/social/social-context";
import { ActionSheet, Button, Chip, Field, Icon, IconButton, Press, Row, Sheet, T, useTheme, type IconName } from "@/ui";
import { BlockOptions } from "./block-options";
import { useCompose, useComposer } from "./composer";
import { dayText, DateSheet } from "./date-sheet";
import { PageInput } from "./page-input";
import { usePlainText } from "./written-blocks";

const typeInfo: Record<ColumnType, { label: string; icon: IconName }> = {
  text: { label: "Texto", icon: "type" }, number: { label: "Número", icon: "hash" }, check: { label: "Casilla", icon: "squareCheck" },
  date: { label: "Fecha", icon: "calendar" }, tag: { label: "Etiqueta", icon: "bookmark" }, person: { label: "Persona", icon: "user" },
};
interface Spot { row: number; column: number }

export function TableBlockEditor({ block }: { block: Block }) {
  const theme = useTheme(), composer = useComposer(), plain = usePlainText(15), strong = usePlainText(15, "semibold"), active = useCompose((s) => s.active === block.id && !s.picked.length);
  const [width, setWidth] = useState(0), [spot, setSpot] = useState<Spot | null>(null), [column, setColumn] = useState<number | null>(null), [line, setLine] = useState<number | null>(null);
  const { id, props } = block, rows = props.rows as string[][], columns = tableColumns(props), header = !!props.header;
  const cell = columnWidth(width - (active ? 34 : 0), columns.length);
  const save = (next: string[][], types: TableColumn[] = columns, tag?: string) => composer.patch(id, { rows: next, columns: types.some((item) => item.type !== "text" || item.total) ? types : undefined }, tag);
  const write = (row: number, at: number, value: string, tag?: string) => save(rows.map((cells, r) => (r === row ? cells.map((other, c) => (c === at ? value : other)) : cells)), columns, tag);
  const go = (row: number, at: number) => composer.focus(`${id}:${row}:${at}`, rows[row]?.[at]?.length ?? 0);
  const typed = (row: number, at: number) => (header && !row ? "text" : columns[at].type);
  const isField = (type: ColumnType) => type === "text" || type === "number";
  const addRow = (at = rows.length) => {
    if (rows.length >= TABLE_ROWS) return;
    save([...rows.slice(0, at), columns.map(() => ""), ...rows.slice(at)]);
    const first = columns.findIndex((item) => isField(item.type));
    if (first >= 0) composer.focus(`${id}:${at}:${first}`);
  };
  const addColumn = (at = columns.length) =>
    columns.length < TABLE_COLUMNS && save(rows.map((row) => [...row.slice(0, at), "", ...row.slice(at)]), [...columns.slice(0, at), { type: "text" }, ...columns.slice(at)]);
  const shift = <V,>(list: V[], from: number, to: number) => {
    const next = [...list];
    next.splice(to, 0, ...next.splice(from, 1));
    return next;
  };
  /** Next cell that is written, as in any table. */
  const next = (row: number, at: number) => {
    for (let r = row, c = at + 1; r < rows.length; r++, c = 0) for (; c < columns.length; c++) if (isField(typed(r, c))) return go(r, c);
    addRow();
  };
  const open = (row: number, at: number) => {
    composer.enterField(id, null);
    if (typed(row, at) === "check") write(row, at, rows[row][at] ? "" : TICK);
    else setSpot({ row, column: at });
  };
  const body = header ? rows.slice(1) : rows;
  const edge = { borderLeftWidth: 1, borderColor: theme.line } as const;
  return (
    <View style={{ gap: 6 }}>
      <View onLayout={(event) => setWidth(event.nativeEvent.layout.width - 2)} style={{ borderRadius: theme.radius.md, borderCurve: "continuous", borderWidth: 1, borderColor: theme.line, overflow: "hidden", backgroundColor: withAlpha(theme.canvas, 0.3) }}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled">
          <View>
            {active && (
              <View style={{ flexDirection: "row", paddingLeft: 34 }}>
                {columns.map((item, at) => (
                  <Press key={at} label={`Columna ${at + 1}, ${typeInfo[item.type].label}`} hint="Cambia su tipo, su orden y su total" onPress={() => setColumn(at)} style={[{ width: cell, height: 32, flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 12 }, !!at && edge]}>
                    <Icon name={typeInfo[item.type].icon} size={13} color={theme.inkFaint} />
                    <T variant="micro" tone="faint" style={{ flex: 1 }}>{typeInfo[item.type].label}</T>
                    <Icon name="chevronDown" size={13} color={theme.inkFaint} />
                  </Press>
                ))}
              </View>
            )}
            {rows.map((row, at) => {
              const head = header && !at;
              return (
                <View key={at} style={{ flexDirection: "row", borderTopWidth: at || active ? 1 : 0, borderColor: theme.line, backgroundColor: head ? theme.wash : "transparent" }}>
                  {active && <IconButton icon="moreVertical" size="sm" label={`Fila ${at + 1}`} color={theme.inkFaint} onPress={() => setLine(at)} style={{ alignSelf: "center" }} />}
                  {row.map((text, c) => {
                    const type = typed(at, c), box = [{ width: cell, minHeight: 44, paddingHorizontal: 12, paddingVertical: 10 }, !!c && edge];
                    return isField(type) ? (
                      <PageInput
                        key={c}
                        field={`${id}:${at}:${c}`}
                        block={id}
                        label={`Fila ${at + 1}, columna ${c + 1}`}
                        placeholder={head ? `Columna ${c + 1}` : undefined}
                        value={text}
                        maxLength={500}
                        inputMode={type === "number" ? "decimal" : undefined}
                        textStyle={{ ...(head ? strong : plain), ...(type === "number" ? { textAlign: "right" } : {}) }}
                        style={box}
                        onChangeText={(value) => write(at, c, value, `cell:${id}:${at}:${c}`)}
                        onEnter={() => next(at, c)}
                        onLeave={(by) => (rows[at + by] && isField(typed(at + by, c)) ? go(at + by, c) : composer.step(`${id}:${by > 0 ? `${rows.length - 1}:${columns.length - 1}` : "0:0"}`, by))}
                      />
                    ) : (
                      <Press key={c} role={type === "check" ? "checkbox" : undefined} selected={type === "check" ? !!text : undefined} label={`${rows[0][c] || `Columna ${c + 1}`}, fila ${at + 1}: ${text || "vacía"}`} pressScale={1} haptic="select" onPress={() => open(at, c)} style={[...box, { justifyContent: "center" }]}>
                        {type === "check" ? <Tick on={!!text} /> : text ? <TableCell text={text} column={columns[c]} /> : <T variant="callout" tone="faint">—</T>}
                      </Press>
                    );
                  })}
                </View>
              );
            })}
            {columns.some((item) => item.total) && (
              <View style={{ flexDirection: "row", borderTopWidth: 1, borderColor: theme.lineStrong, backgroundColor: theme.glassFill, paddingLeft: active ? 34 : 0 }}>
                {columns.map((item, at) => (
                  <View key={at} style={{ width: cell, minHeight: 44, justifyContent: "center", paddingHorizontal: 12 }}>
                    {!!item.total && <><T variant="micro" tone="faint">{totalNames[item.total]}</T><T variant="label" weight="semibold">{columnTotal(body, at, item)}</T></>}
                  </View>
                ))}
              </View>
            )}
          </View>
        </ScrollView>
      </View>
      <BlockOptions id={id} label="Ajustes de la tabla">
        {rows.length < TABLE_ROWS && <Chip icon="plus" onPress={() => addRow()}>Fila</Chip>}
        {columns.length < TABLE_COLUMNS && <Chip icon="plus" onPress={() => addColumn()}>Columna</Chip>}
        <Chip selected={header} onPress={() => composer.patch(id, { header: !header })}>Encabezado</Chip>
        {header && <Chip icon="filter" selected={!!props.sortable} onPress={() => composer.patch(id, { sortable: !props.sortable })}>Ordenar y filtrar al leer</Chip>}
      </BlockOptions>

      <ActionSheet
        open={line !== null}
        onClose={() => setLine(null)}
        title={line === null ? undefined : `Fila ${line + 1}`}
        actions={line === null ? [] : [
          rows.length < TABLE_ROWS && { label: "Añadir fila debajo", icon: "plus", onPress: () => addRow(line + 1) },
          rows.length < TABLE_ROWS && { label: "Duplicar", icon: "copy", onPress: () => save([...rows.slice(0, line + 1), rows[line], ...rows.slice(line + 1)]) },
          line > 0 && { label: "Subir", icon: "up", onPress: () => save(shift(rows, line, line - 1)) },
          line < rows.length - 1 && { label: "Bajar", icon: "down", onPress: () => save(shift(rows, line, line + 1)) },
          rows.length > 1 && { label: "Eliminar la fila", icon: "trash", danger: true, onPress: () => save(rows.filter((_, at) => at !== line)) },
        ]}
      />
      <ColumnSheet
        key={`column-${column}`}
        index={column}
        count={columns.length}
        column={column === null ? null : columns[column]}
        title={column === null ? "" : rows[0][column]}
        onClose={() => setColumn(null)}
        onChange={(change) => column !== null && save(rows, columns.map((item, at) => (at === column ? { ...item, ...change } : item)))}
        onSort={(descending) => {
          if (column === null) return;
          const type = columns[column].type, sorted = [...body].sort((a, b) => a[column].localeCompare(b[column], "es", { numeric: type !== "text" }) * (descending ? -1 : 1));
          save(header ? [rows[0], ...sorted] : sorted);
        }}
        onMove={(by) => {
          if (column === null) return;
          save(rows.map((row) => shift(row, column, column + by)), shift(columns, column, column + by));
          setColumn(null);
        }}
        onAdd={() => column !== null && addColumn(column + 1)}
        onRemove={() => column !== null && save(rows.map((row) => row.filter((_, at) => at !== column)), columns.filter((_, at) => at !== column))}
      />
      {spot && columns[spot.column] && rows[spot.row] && (
        <CellSheet key={`${spot.row}:${spot.column}`} column={columns[spot.column]} value={rows[spot.row][spot.column]} used={[...new Set(body.flatMap((row) => cellTags(row[spot.column])))]} title={rows[0][spot.column]} onClose={() => setSpot(null)} onChange={(value) => write(spot.row, spot.column, value)} />
      )}
    </View>
  );
}

function ColumnSheet({ index, count, column, title, onClose, onChange, onSort, onMove, onAdd, onRemove }: {
  index: number | null; count: number; column: TableColumn | null; title: string;
  onClose: () => void; onChange: (change: Partial<TableColumn>) => void; onSort: (descending: boolean) => void; onMove: (by: 1 | -1) => void; onAdd: () => void; onRemove: () => void;
}) {
  if (index === null || !column) return null;
  const totals = columnTotals.filter((total) => total === "count" || column.type === "number");
  return (
    <ActionSheet
      open
      onClose={onClose}
      title={title || `Columna ${index + 1}`}
      actions={[
        { label: "Ordenar de menor a mayor", icon: "up", onPress: () => onSort(false) },
        { label: "Ordenar de mayor a menor", icon: "down", onPress: () => onSort(true) },
        index > 0 && { label: "Mover a la izquierda", icon: "back", onPress: () => onMove(-1) },
        index < count - 1 && { label: "Mover a la derecha", icon: "forward", onPress: () => onMove(1) },
        count < TABLE_COLUMNS && { label: "Añadir columna después", icon: "plus", onPress: onAdd },
        count > 1 && { label: "Eliminar la columna", icon: "trash", danger: true, onPress: onRemove },
      ]}
    >
      <T variant="label" tone="muted">Tipo</T>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        {columnTypes.map((type) => <Chip key={type} icon={typeInfo[type].icon} selected={column.type === type} onPress={() => onChange({ type, total: type === "number" || column.total === "count" ? column.total : undefined })}>{typeInfo[type].label}</Chip>)}
      </View>
      <T variant="label" tone="muted">Al pie</T>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        <Chip selected={!column.total} onPress={() => onChange({ total: undefined })}>Nada</Chip>
        {totals.map((total) => <Chip key={total} selected={column.total === total} onPress={() => onChange({ total })}>{totalNames[total]}</Chip>)}
      </View>
    </ActionSheet>
  );
}
function CellSheet({ column, value, used, title, onClose, onChange }: { column: TableColumn; value: string; used: string[]; title: string; onClose: () => void; onChange: (value: string) => void }) {
  const theme = useTheme(), [text, setText] = useState("");
  const spaceId = useCompose((s) => s.draft.spaceId);
  const names = useSocialSelector((s) => (column.type === "person" ? [...new Set([s.profile.name, ...(s.spaceProfiles ?? []).filter((item) => !spaceId || item.spaceId === spaceId).map((item) => item.name)])].filter(Boolean) : []));
  if (column.type === "date") {
    const day = cellDate(value) === value ? null : new Date(`${value}T12:00:00`);
    return <DateSheet open title={title || "Fecha"} value={day} onClose={onClose} onPick={(date) => onChange(date ? dayText(date) : "")} />;
  }
  const chosen = cellTags(value), person = column.type === "person", term = text.trim().replace(/,/g, "").slice(0, 40);
  const options = [...new Set([...chosen, ...used, ...names])].filter((item) => item.toLocaleLowerCase("es").includes(term.toLocaleLowerCase("es")));
  const toggle = (item: string) => {
    const next = (chosen.includes(item) ? chosen.filter((other) => other !== item) : [...chosen, item]).join(", ");
    if (next.length <= 500) onChange(next);
    setText("");
  };
  return (
    <Sheet open onClose={onClose} title={title || typeInfo[column.type].label} footer={<Button full onPress={onClose}>Listo</Button>}>
      <Field accessibilityLabel={person ? "Persona" : "Etiqueta"} icon={person ? "user" : "bookmark"} placeholder={person ? "Buscar o escribir un nombre" : "Buscar o crear una etiqueta"} value={text} onChangeText={setText} submitBehavior="submit" onSubmitEditing={() => term && toggle(term)} />
      <View style={{ marginHorizontal: -8 }}>
        {!!term && !options.includes(term) && <Row icon="plus" title={person ? `Añadir a ${term}` : `Crear «${term}»`} right={null} onPress={() => toggle(term)} />}
        {options.slice(0, 40).map((item) => (
          <Row key={item} title={item} left={person ? undefined : <TagMark label={item} color={tagColor(column, item)} />} icon={person ? "user" : undefined} selected={chosen.includes(item)} right={chosen.includes(item) ? <Icon name="check" size={18} color={theme.accentInk} /> : null} onPress={() => toggle(item)} />
        ))}
      </View>
    </Sheet>
  );
}
