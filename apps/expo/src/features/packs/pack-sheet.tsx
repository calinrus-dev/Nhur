import { useState } from "react";
import { View } from "react-native";
import type { Href } from "expo-router";
import { useRouter } from "@/hooks/use-router";
import { randomUUID } from "expo-crypto";
import { encodePack, packLimits, packSummary, type Pack, type Piece } from "@nhur/domain";
import { PictureField } from "@/features/spaces/fields";
import { copyText } from "@/features/spaces/space-bits";
import { useSocialActions, useSocialSelector } from "@/features/social/social-context";
import { ActionSheet, Button, confirm, Empty, Field, IconButton, Sheet, T, toast } from "@/ui";
import { forOthers, privatePictures } from "./land";
import { Note, PackIntro, PieceList } from "./parts";
import { packEntry, savePackFile } from "./share";
import { closePackView, findPack, isHouse, showPackView } from "./sheets";
import { usePieces } from "./use-pieces";

type SheetProps = { open: boolean; onClose: () => void };
export const usePack = (id: string) => useSocialSelector((s) => findPack(s.packs, id));
const single = (piece: Piece) => ({ name: "use" as const, title: piece.name, pieces: [piece] });

/** Its cover, what is inside and what can be done with it. */
export function PackBody({ pack }: { pack: Pack }) {
  return (
    <>
      <PackIntro pack={pack} />
      <PieceList pieces={pack.pieces} right={(index) => <IconButton icon="plus" size="sm" label={`Usar solo ${pack.pieces[index].name}`} onPress={() => showPackView({ ...single(pack.pieces[index]), brought: pack.brought })} />} />
    </>
  );
}
export function PackButtons({ pack }: { pack: Pack }) {
  const [sharing, setSharing] = useState(false);
  const use = () => showPackView({ name: "use", title: pack.title, pieces: pack.pieces, packId: pack.id, brought: pack.brought });
  return (
    <View style={{ flexDirection: "row", gap: 8 }}>
      <Button style={{ flex: 1 }} onPress={use}>Usar</Button>
      <Button variant="glass" icon="share" onPress={() => setSharing(true)}>Compartir</Button>
      {!isHouse(pack) && <IconButton icon="edit" label="Editar el pack" variant="glass" onPress={() => showPackView({ name: "edit", pack })} />}
      <ShareSheet pack={pack} open={sharing} onClose={() => setSharing(false)} />
    </View>
  );
}
export function PackSheet({ open, onClose, id }: SheetProps & { id: string }) {
  const pack = usePack(id);
  if (!pack) return <Sheet open={open} onClose={onClose} title="Pack"><Empty icon="gift" title="Este pack ya no está" body="Puede que lo quitaras o que esté en otro dispositivo." /></Sheet>;
  return <Sheet open={open} onClose={onClose} title={pack.title} size="tall" footer={<PackButtons pack={pack} />}><PackBody pack={pack} /></Sheet>;
}
/** A pack from outside, already checked, before it is kept. */
export function ArrivedSheet({ open, onClose, pack }: SheetProps & { pack: Pack }) {
  const { savePack } = usePieces();
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={pack.title}
      size="tall"
      footer={<Button full icon="bookmark" onPress={() => void savePack(pack, "Pack guardado en tu Biblioteca.").then((saved) => saved && showPackView({ name: "pack", id: saved.id }))}>Guardar en mi Biblioteca</Button>}
    >
      <Note icon="lock">Nhur lo ha comprobado: solo puede añadir lo que ves en esta lista, y te preguntará antes.</Note>
      <PackIntro pack={pack} />
      <PieceList pieces={pack.pieces} right={() => null} />
    </Sheet>
  );
}

function ShareSheet({ pack, open, onClose }: SheetProps & { pack: Pack }) {
  const router = useRouter(), { update } = useSocialActions();
  const lost = open ? privatePictures([pack.cover, pack.pieces]) : 0;
  const share = (how: (ready: Pack) => void) => () => {
    const ready = forOthers(pack);
    if (ready.ok) how({ ...pack, ...ready.value });
    else toast.error(ready.error.message);
  };
  const code = share((ready) => {
    const text = encodePack(ready);
    if (text.length > packLimits.file) toast.error("Es demasiado grande para un código. Guárdalo como fichero.");
    else void copyText(text, "Código del pack copiado");
  });
  const write = share((ready) => {
    const draft = packEntry(ready, packSummary(ready.pieces));
    if (!draft) return toast.error("Es demasiado grande para una Entrada. Comparte el código o el fichero.");
    void update((s) => ({ ...s, drafts: [...s.drafts, draft] })).then((result) => {
      if (!result.ok) return toast.error(result.error.message);
      closePackView();
      router.push({ pathname: "/compose", params: { draft: draft.id } });
    });
  });
  return (
    <ActionSheet
      open={open}
      onClose={onClose}
      title="Compartir el pack"
      actions={[
        { label: "Copiar el código", icon: "code", hint: "Texto que se pega en un mensaje", onPress: code },
        { label: "Guardar como fichero", icon: "file", hint: "Un .nhur para enviar o archivar", onPress: share((ready) => void savePackFile(ready)) },
        { label: "Publicar en una Entrada", icon: "feather", hint: "La preparas y la publicas donde quieras", onPress: write },
      ]}
    >
      {lost > 0 && <Note icon="info">{`${lost === 1 ? "Una imagen tuya no viaja" : `${lost} imágenes tuyas no viajan`} con el pack: solo se ${lost === 1 ? "ve" : "ven"} en tu cuenta.`}</Note>}
    </ActionSheet>
  );
}

export function EditSheet({ open, onClose, pack }: SheetProps & { pack: Pack }) {
  const { savePack, trashPack } = usePieces(), router = useRouter();
  const [draft, setDraft] = useState(pack), edit = (change: Partial<Pack>) => setDraft({ ...draft, ...change });
  const save = async () => {
    const saved = await savePack({ ...draft, title: draft.title.trim() }, "Pack guardado.");
    if (saved) showPackView({ name: "pack", id: saved.id });
  };
  const trash = async () => {
    if (!(await confirm({ title: `¿Quitar «${pack.title}»?`, body: "Va a la papelera de tu Biblioteca. Lo que ya añadiste a un Entorno se queda.", action: "A la papelera", danger: true }))) return;
    onClose();
    if (await trashPack(pack.id, true)) toast.info("El pack está en la papelera.", { label: "Deshacer", run: () => void trashPack(pack.id, false) });
  };
  return (
    <Sheet open={open} onClose={onClose} title="Tu pack" size="tall" footer={<Button full disabled={!draft.title.trim() || !draft.pieces.length} onPress={() => void save()}>Guardar</Button>}>
      <Field label="Nombre" value={draft.title} maxLength={packLimits.title} onChangeText={(title) => edit({ title })} />
      <Field label="Descripción" value={draft.description} multiline counter maxLength={packLimits.description} placeholder="Para qué sirve y para quién es" onChangeText={(description) => edit({ description })} />
      <PictureField label="Portada" value={draft.cover} none="Solo color" aspect={[16, 9]} onChange={(cover) => edit({ cover })} />
      <Field label="Firma" value={draft.author} maxLength={packLimits.author} hint="El nombre que verá quien lo reciba." onChangeText={(author) => edit({ author })} />
      <T variant="label" tone="muted">Qué lleva</T>
      <PieceList pieces={draft.pieces} right={(index) => <IconButton icon="close" size="sm" label={`Quitar ${draft.pieces[index].name}`} onPress={() => edit({ pieces: draft.pieces.filter((_, at) => at !== index) })} />} />
      <Button full variant="glass" icon="plus" onPress={() => { onClose(); router.push("/library?tab=packs" as Href); }}>Añadir de tu Biblioteca</Button>
      <Button full variant="danger" icon="trash" onPress={() => void trash()}>Quitar el pack</Button>
    </Sheet>
  );
}
/** Pack read from outside, with an identity of its own on this device. */
export const arrivedPack = (content: Omit<Pack, "id" | "updatedAt">): Pack => ({ ...content, id: randomUUID(), updatedAt: new Date().toISOString(), brought: true });
