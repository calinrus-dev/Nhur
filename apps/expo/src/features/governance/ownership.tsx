import { useState } from "react";
import { View } from "react-native";
import { randomUUID } from "expo-crypto";
import { CLOSURE_DAYS, HEIRS, heirCandidates, heirOf, homelessSpaces, OFFER_DAYS, openOffer, type SocialSpace } from "@nhur/domain";
import { useMember, useOwnerId } from "@/data/social/selectors";
import { useContentQuery } from "@/features/content/derived";
import { useSocialSelector, useSocialStore } from "@/features/social/social-context";
import { useNow } from "@/hooks/use-now";
import { Button, Card, confirm, IconButton, Notice, Section, Sheet, SpaceIcon, T } from "@/ui";
import { longDate } from "./labels";
import { Choice, PersonLine, stamp, useAct } from "./parts";
import { PeoplePicker } from "./people-picker";

function useCandidates(space: SocialSpace) {
  const store = useSocialStore();
  return (ids: string[]) => heirCandidates(store.getState(), space, ids);
}
function PickPerson({ space, open, title, subtitle, taken = [], onClose, onPick }: { space: SocialSpace; open: boolean; title: string; subtitle: string; taken?: readonly string[]; onClose: () => void; onPick: (userId: string, name: string) => void }) {
  const order = useCandidates(space);
  return (
    <Sheet open={open} onClose={onClose} title={title} subtitle={subtitle} size="tall">
      <PeoplePicker spaceId={space.id} value={[]} order={(ids) => order(ids).filter((id) => !taken.includes(id))} onPick={(id, name) => { onClose(); onPick(id, name); }} />
    </Sheet>
  );
}

/** The owner hands the Space over, names who inherits it, or closes it. */
export function Ownership({ space }: { space: SocialSpace }) {
  const act = useAct(), now = useNow(false);
  const offer = useSocialSelector((s) => openOffer(s, space.id, now)), closure = useSocialSelector((s) => s.closures?.find((item) => item.spaceId === space.id));
  const heirs = useSocialSelector((s) => s.successions?.find((item) => item.spaceId === space.id)?.heirIds) ?? [];
  const [picking, setPicking] = useState<"owner" | "heir" | null>(null);
  const saveHeirs = (heirIds: string[]) => void act({ type: "succession_save", spaceId: space.id, heirIds, at: stamp() });
  async function hand(userId: string, name: string) {
    if (!(await confirm({ title: `¿Traspasar ${space.name} a ${name}?`, body: `Si acepta, el Entorno será suyo y tú pasarás a administración. Tiene ${OFFER_DAYS} días para decidir.`, action: "Enviar" }))) return;
    await act({ type: "ownership_offer", id: randomUUID(), spaceId: space.id, userId, at: stamp() }, `Enviado. ${name} tiene que aceptarlo.`);
  }
  return (
    <>
      <Section title="Traspasar el Entorno" subtitle="Cambia de manos cuando la otra persona acepta.">
        {offer ? (
          <Card>
            <PersonLine userId={offer.toId} spaceId={space.id} subtitle={`Tiene hasta el ${longDate(offer.expiresAt)} para aceptar`} />
            <Button size="sm" variant="glass" onPress={() => void act({ type: "ownership_cancel", offerId: offer.id }, "Traspaso cancelado")}>Cancelar</Button>
          </Card>
        ) : <Button variant="glass" icon="gift" onPress={() => setPicking("owner")}>Elegir a quién</Button>}
      </Section>
      <Section title="Si un día faltas" subtitle="Quién se queda el Entorno si borras tu cuenta, en este orden.">
        {heirs.map((id, index) => <PersonLine key={id} userId={id} spaceId={space.id} subtitle={index ? `Opción ${index + 1}` : "Primera opción"} right={<IconButton icon="close" label="Quitar" onPress={() => saveHeirs(heirs.filter((item) => item !== id))} />} />)}
        {!heirs.length && <Notice tone="warning">Ahora mismo no hay nadie. Elige al menos a una persona de confianza.</Notice>}
        {heirs.length < HEIRS && <Button variant="glass" icon="userPlus" onPress={() => setPicking("heir")}>Añadir a alguien</Button>}
      </Section>
      <Section title="Cerrar el Entorno">
        {closure ? (
          <>
            <Notice tone="warning">{`Se borrará el ${longDate(closure.erasesAt)}. Hasta entonces se puede leer y llevarse lo de cada uno.`}</Notice>
            <Button variant="glass" icon="undo" onPress={() => void act({ type: "space_close", spaceId: space.id, on: false, at: stamp() }, "El Entorno sigue abierto")}>No cerrarlo</Button>
          </>
        ) : <CloseButton space={space} />}
      </Section>
      <PickPerson space={space} open={picking === "owner"} title="Traspasar a" subtitle="Quien ya cuida el Entorno sale primero" onClose={() => setPicking(null)} onPick={(id, name) => void hand(id, name)} />
      <PickPerson space={space} open={picking === "heir"} title="Quién lo hereda" subtitle="Se lo diremos, y puede decir que no" taken={heirs} onClose={() => setPicking(null)} onPick={(id) => saveHeirs([...heirs, id])} />
    </>
  );
}
const closeSpace = (space: SocialSpace) => confirm({ title: `¿Cerrar ${space.name}?`, body: `Durante ${CLOSURE_DAYS} días se podrá leer, pero nadie podrá escribir. Después se borra todo, también lo que han hecho los demás.`, action: "Cerrar", danger: true });
function CloseButton({ space }: { space: SocialSpace }) {
  const act = useAct();
  return <Button variant="danger" icon="archive" onPress={() => void closeSpace(space).then((yes) => yes && act({ type: "space_close", spaceId: space.id, on: true, at: stamp() }))}>Cerrar el Entorno</Button>;
}

/** Offer or legacy that waits for this account. Draws nothing for anyone else. */
export function OwnershipInvite({ space }: { space: SocialSpace }) {
  const act = useAct(), me = useOwnerId(), now = useNow(false);
  const offer = useSocialSelector((s) => openOffer(s, space.id, now)), named = useSocialSelector((s) => !!s.successions?.some((item) => item.spaceId === space.id && item.heirIds.includes(me)));
  const from = useMember(offer?.fromId ?? "", space.id);
  if (offer?.toId === me)
    return (
      <Card glow={0.5}>
        <T variant="heading">{`${from.name} quiere darte ${space.name}`}</T>
        <T variant="callout" tone="muted">Sería tuyo: podrás cambiarlo todo y responderás de lo que pase aquí. {from.name} seguirá en administración.</T>
        <View style={{ flexDirection: "row", gap: 8 }}>
          <Button variant="glass" onPress={() => void act({ type: "ownership_answer", offerId: offer.id, accept: false, at: stamp() }, "Has dicho que no")}>No, gracias</Button>
          <Button style={{ flex: 1 }} onPress={() => void act({ type: "ownership_answer", offerId: offer.id, accept: true, at: stamp() }, `${space.name} ya es tuyo`)}>Aceptar</Button>
        </View>
      </Card>
    );
  return named ? (
    <Card>
      <T variant="callout">Si quien lo lleva se va, este Entorno sería para ti.</T>
      <Button size="sm" variant="ghost" onPress={() => void act({ type: "succession_decline", spaceId: space.id }, "Ya no te tocará")}>Prefiero que no</Button>
    </Card>
  ) : null;
}
/** Notice for everyone while a Space is closing. */
export function ClosingNotice({ spaceId }: { spaceId: string }) {
  const closure = useSocialSelector((s) => s.closures?.find((item) => item.spaceId === spaceId));
  return closure ? <Notice tone="warning">{`Este Entorno cierra el ${longDate(closure.erasesAt)}. Hasta entonces puedes leerlo y llevarte lo tuyo.`}</Notice> : null;
}

const ownInputs = (s: Parameters<typeof homelessSpaces>[0]) => [s.spaces, s.successions, s.closures, s.moderationActions];
export const useOwnSpaces = () => useContentQuery("own-spaces", (s) => [s.spaces], (s) => s.spaces.filter((space) => space.ownerId === s.ownerId));
/** How many own Spaces would be left without anyone. While there is one, the account cannot go. */
export const useHomelessSpaces = () => useContentQuery("homeless-spaces", ownInputs, homelessSpaces);
/** Before deleting the account: what happens to each own Space. */
export function EstatePlanner() {
  const spaces = useOwnSpaces();
  return spaces.map((space) => <Estate key={space.id} space={space} />);
}
function Estate({ space }: { space: SocialSpace }) {
  const act = useAct(), { id } = space, [picking, setPicking] = useState(false);
  const heir = useSocialSelector((s) => heirOf(s, space)), closing = useSocialSelector((s) => !!s.closures?.some((item) => item.spaceId === id));
  const heirs = useSocialSelector((s) => s.successions?.find((item) => item.spaceId === id)?.heirIds) ?? [];
  const person = useMember(heir ?? "", id);
  const reopen = async () => !closing || act({ type: "space_close", spaceId: id, on: false, at: stamp() });
  return (
    <Card>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
        <SpaceIcon space={space} size={40} />
        <T variant="subheading" style={{ flex: 1 }}>{space.name}</T>
      </View>
      <Choice icon="gift" title={heir ? `Se lo queda ${person.name}` : "Dárselo a alguien"} subtitle="Sigue abierto y no se pierde nada." selected={!!heir && !closing} onPress={() => setPicking(true)} />
      <Choice icon="archive" title="Cerrarlo" subtitle={`Se podrá leer ${CLOSURE_DAYS} días más y después se borra.`} selected={closing} onPress={() => { if (!closing) void closeSpace(space).then((yes) => yes && act({ type: "space_close", spaceId: id, on: true, at: stamp() })); }} />
      <PickPerson space={space} open={picking} title={`Quién se queda ${space.name}`} subtitle="Quien ya cuida el Entorno sale primero" onClose={() => setPicking(false)} onPick={(userId) => void reopen().then((done) => done && act({ type: "succession_save", spaceId: id, heirIds: [userId, ...heirs.filter((item) => item !== userId)].slice(0, HEIRS), at: stamp() }))} />
    </Card>
  );
}
