import { useState } from "react";
import { View } from "react-native";
import { randomUUID } from "expo-crypto";
import { wikiBranch, wikiLimits, type WikiCategory } from "@nhur/domain";
import { pickPicture } from "@/data/media/pick-picture";
import { useOwnerId } from "@/data/social/selectors";
import { useSocialActions } from "@/features/social/social-context";
import { Button, Chip, confirm, Field, Icon, Picture, Press, ScrollRow, Sheet, T, toast, useTheme } from "@/ui";
import { wikiIcon, wikiIcons } from "./wiki-parts";

export interface CategoryDraft { id: string | null; parentId: string | null }
/** Creates or changes a category. `draft.id` is null for a new one. */
export function WikiCategorySheet({ open, onClose, spaceId, draft, categories, onRemoved }: {
  open: boolean;
  onClose: () => void;
  spaceId: string;
  draft: CategoryDraft;
  categories: WikiCategory[];
  onRemoved: () => void;
}) {
  const current = categories.find((category) => category.id === draft.id);
  return (
    <Sheet open={open} onClose={onClose} title={current ? "Editar categoría" : "Nueva categoría"}>
      <CategoryForm key={draft.id ?? "new:" + draft.parentId} spaceId={spaceId} current={current} parentId={draft.parentId} categories={categories} onClose={onClose} onRemoved={onRemoved} />
    </Sheet>
  );
}
function CategoryForm({ spaceId, current, parentId, categories, onClose, onRemoved }: {
  spaceId: string;
  current?: WikiCategory;
  parentId: string | null;
  categories: WikiCategory[];
  onClose: () => void;
  onRemoved: () => void;
}) {
  const theme = useTheme(), ownerId = useOwnerId(), { mutate } = useSocialActions();
  const [form, setForm] = useState<WikiCategory>(() => current ?? {
    id: randomUUID(),
    spaceId,
    parentId,
    name: "",
    description: "",
    icon: "book",
    cover: null,
    position: Math.max(-1, ...categories.map((category) => category.position)) + 1,
  });
  const [error, setError] = useState(""), [busy, setBusy] = useState(false);
  const patch = (change: Partial<WikiCategory>) => setForm({ ...form, ...change });
  const own = wikiBranch(categories, form.id);
  const parents = categories.filter((category) => !own.has(category.id));
  async function choose() {
    try {
      const cover = await pickPicture(ownerId, [16, 9]);
      if (cover) patch({ cover });
    } catch {
      toast.error("No se ha podido abrir la imagen.");
    }
  }
  async function save() {
    setBusy(true);
    const result = await mutate({ type: "wiki_category_save", category: form });
    setBusy(false);
    if (!result.ok) return setError(result.error.message);
    toast.success(current ? "Categoría guardada." : "Categoría creada.");
    onClose();
  }
  async function remove() {
    if (!(await confirm({ title: `¿Eliminar ${form.name}?`, body: "Sus páginas y subcategorías se conservan, fuera de esta categoría.", action: "Eliminar", danger: true }))) return;
    const result = await mutate({ type: "wiki_category_remove", categoryId: form.id });
    if (!result.ok) return setError(result.error.message);
    onClose();
    onRemoved();
  }
  return (
    <View style={{ gap: 18 }}>
      <Press label={form.cover ? "Cambiar portada" : "Elegir portada"} onPress={() => void choose()} style={{ height: 130, borderRadius: theme.radius.lg, overflow: "hidden" }}>
        <Picture source={form.cover} style={{ flex: 1, alignItems: "center", justifyContent: "center" }} />
        <View pointerEvents="none" style={{ position: "absolute", right: 10, bottom: 10 }}><Chip icon="camera" color="#FFFFFF" style={{ backgroundColor: "rgba(0, 0, 0, 0.5)" }}>{form.cover ? "Cambiar" : "Portada"}</Chip></View>
      </Press>
      <Field label="Nombre" value={form.name} onChangeText={(name) => patch({ name })} maxLength={wikiLimits.categoryName} placeholder="Personajes" error={error} />
      <Field label="Descripción" value={form.description} onChangeText={(description) => patch({ description })} maxLength={wikiLimits.categoryDescription} multiline placeholder="Qué se guarda aquí" />
      <View style={{ gap: 9 }}>
        <T variant="label" tone="muted">Icono</T>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
          {wikiIcons.map((icon) => {
            const chosen = wikiIcon(form.icon) === icon;
            return (
              <Press key={icon} label={`Icono ${icon}`} role="radio" selected={chosen} haptic="select" onPress={() => patch({ icon })} style={{ width: 44, height: 44, alignItems: "center", justifyContent: "center", borderRadius: theme.radius.sm, borderWidth: 1, borderColor: chosen ? theme.accent : theme.line, backgroundColor: chosen ? theme.washStrong : "transparent" }}>
                <Icon name={icon} size={20} color={chosen ? theme.accentInk : theme.inkMuted} />
              </Press>
            );
          })}
        </View>
      </View>
      {parents.length > 0 && (
        <View style={{ gap: 9 }}>
          <T variant="label" tone="muted">Dentro de</T>
          <ScrollRow label="Categoría que la contiene">
            <Chip selected={!form.parentId} onPress={() => patch({ parentId: null })}>Ninguna</Chip>
            {parents.map((category) => <Chip key={category.id} icon={wikiIcon(category.icon)} selected={form.parentId === category.id} onPress={() => patch({ parentId: category.id })}>{category.name}</Chip>)}
          </ScrollRow>
        </View>
      )}
      <Button full loading={busy} disabled={!form.name.trim()} onPress={() => void save()}>{current ? "Guardar" : "Crear categoría"}</Button>
      {current && <Button full variant="danger" icon="trash" onPress={() => void remove()}>Eliminar categoría</Button>}
    </View>
  );
}
