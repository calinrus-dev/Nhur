import { useState, type ReactElement } from "react";
import { View } from "react-native";
import { folderLimits, folderPath, type EntryFolder } from "@nhur/domain";
import { withAlpha } from "@nhur/ui";
import { isIcon } from "@/blocks/renderer/marks";
import { IconGrid } from "@/features/compose/widget-blocks";
import { Button, ColorPicker, Field, Icon, Press, Row, Sheet, T, useTheme } from "@/ui";

export const folderColors = ["#8B5CF6", "#3B82F6", "#06B6D4", "#22C55E", "#EAB308", "#F97316", "#EF4444", "#EC4899", "#94A3B8"];
export function FolderMark({ folder, size = 40 }: { folder: Pick<EntryFolder, "icon" | "color">; size?: number }) {
  const theme = useTheme();
  return (
    <View style={{ width: size, height: size, borderRadius: theme.corners === "sharp" ? theme.radius.sm : size * 0.3, borderCurve: "continuous", alignItems: "center", justifyContent: "center", backgroundColor: withAlpha(folder.color, 0.24) }}>
      <Icon name={isIcon(folder.icon) ? folder.icon : "folder"} size={size * 0.5} color={folder.color} />
    </View>
  );
}

export type FolderDraft = Pick<EntryFolder, "name" | "icon" | "color" | "parentId"> & { id?: string };
export const newFolder = (parentId: string | null): FolderDraft => ({ name: "", icon: "folder", color: folderColors[0], parentId });
/** Name, colour and icon of a folder. */
export function FolderSheet({ draft, onClose, onSave }: { draft: FolderDraft | null; onClose: () => void; onSave: (folder: FolderDraft) => Promise<unknown> }) {
  return <Sheet open={!!draft} onClose={onClose} title={draft?.id ? "Carpeta" : "Carpeta nueva"}>{draft && <FolderForm draft={draft} onClose={onClose} onSave={onSave} />}</Sheet>;
}
function FolderForm({ draft, onClose, onSave }: { draft: FolderDraft; onClose: () => void; onSave: (folder: FolderDraft) => Promise<unknown> }) {
  const theme = useTheme();
  const [folder, setFolder] = useState(draft), [mixing, setMixing] = useState(false), [busy, setBusy] = useState(false);
  const ready = !!folder.name.trim();
  const save = async () => {
    if (!ready || busy) return;
    setBusy(true);
    const saved = await onSave(folder);
    setBusy(false);
    if (saved) onClose();
  };
  return (
    <>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
        <FolderMark folder={folder} size={50} />
        <Field autoFocus={!draft.id} accessibilityLabel="Nombre de la carpeta" placeholder="Nombre" value={folder.name} maxLength={folderLimits.name} onChangeText={(name) => setFolder({ ...folder, name })} onSubmitEditing={() => void save()} style={{ flex: 1 }} />
      </View>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        {folderColors.map((color) => (
          <Press key={color} label={`Color ${color}`} selected={folder.color === color} haptic="select" onPress={() => setFolder({ ...folder, color })} style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: color, borderWidth: 2.5, borderColor: folder.color === color ? theme.ink : "transparent" }} />
        ))}
        <Press label="Otro color" selected={mixing} onPress={() => setMixing(!mixing)} style={{ width: 36, height: 36, borderRadius: 18, alignItems: "center", justifyContent: "center", backgroundColor: theme.fill }}><Icon name="palette" size={18} color={theme.ink} /></Press>
      </View>
      {mixing && <ColorPicker label="Color de la carpeta" value={folder.color} onChange={(color) => setFolder({ ...folder, color })} />}
      <IconGrid value={folder.icon} color={folder.color} onChange={(icon) => setFolder({ ...folder, icon })} />
      <Button full disabled={!ready} loading={busy} onPress={() => void save()}>{draft.id ? "Guardar" : "Crear carpeta"}</Button>
    </>
  );
}

/** Tree of folders to choose where something goes. `moving` cannot go inside itself. */
export function MoveSheet({ open, folders, moving, current, onClose, onPick, onNew }: { open: boolean; folders: EntryFolder[]; moving?: string; current: string | null; onClose: () => void; onPick: (folderId: string | null, name: string) => void; onNew: () => void }) {
  const theme = useTheme();
  const tree = (parentId: string | null, depth: number): { folder: EntryFolder; depth: number }[] =>
    folders.filter((folder) => folder.parentId === parentId && folder.id !== moving).sort((a, b) => a.name.localeCompare(b.name, "es")).flatMap((folder) => [{ folder, depth }, ...tree(folder.id, depth + 1)]);
  const here = <Icon name="check" size={18} color={theme.accentInk} />;
  const pick = (id: string | null, name: string) => {
    onClose();
    if (id !== current) onPick(id, name);
  };
  return (
    <Sheet open={open} onClose={onClose} title="Mover a">
      {open && (
        <View style={{ marginHorizontal: -8 }}>
          <Row icon="books" title="Biblioteca" selected={!current} right={current ? null : here} onPress={() => pick(null, "la biblioteca")} />
          {tree(null, 0).map(({ folder, depth }) => (
            <View key={folder.id} style={{ paddingLeft: Math.min(depth, 5) * 20 }}>
              <Row left={<FolderMark folder={folder} size={36} />} title={folder.name} selected={folder.id === current} right={folder.id === current ? here : null} onPress={() => pick(folder.id, `«${folder.name}»`)} />
            </View>
          ))}
          <Row icon="folderPlus" title="Carpeta nueva" right={null} onPress={() => { onClose(); onNew(); }} />
        </View>
      )}
    </Sheet>
  );
}

/** Where the open folder is. Each step goes back to it. */
export function Crumbs({ folders, folderId, onOpen, wrap }: { folders: EntryFolder[]; folderId: string; onOpen: (id: string | null) => void; /** Makes a step a place where things can be dropped. */ wrap: (id: string, step: ReactElement) => ReactElement }) {
  const theme = useTheme(), path = folderPath(folders, folderId);
  const step = (id: string | null, name: string) => (
    <Press label={`Ir a ${name}`} onPress={() => onOpen(id)} style={{ minHeight: 36, justifyContent: "center", paddingHorizontal: 8, borderRadius: theme.radius.xs }}>
      <T variant="label" tone="muted" numberOfLines={1}>{name}</T>
    </Press>
  );
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", marginLeft: -8 }}>
      {wrap("root", step(null, "Biblioteca"))}
      {path.map((folder, index) => (
        <View key={folder.id} style={{ flexDirection: "row", alignItems: "center" }}>
          <Icon name="chevronRight" size={14} color={theme.inkFaint} />
          {index === path.length - 1 ? <T variant="label" weight="semibold" numberOfLines={1} style={{ paddingHorizontal: 8 }}>{folder.name}</T> : wrap(folder.id, step(folder.id, folder.name))}
        </View>
      ))}
    </View>
  );
}
