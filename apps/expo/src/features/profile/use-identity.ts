import { useEffect } from "react";
import { identityLimits, pinKey, profilePins, type PictureRef, type ProfileCard, type ProfilePin, type SocialState } from "@nhur/domain";
import { pictureProblem } from "@/data/media/pick-picture";
import { publishPictures } from "@/data/media/publish-pictures";
import { useSocialActions, useSocialSelector, useSocialStatus, useSocialStore } from "@/features/social/social-context";
import { toast } from "@/ui";

export interface IdentityPatch {
  name?: string;
  bio?: string;
  photo?: PictureRef | null;
  cover?: PictureRef | null;
}
/** Saves pieces of the own profile. Each one explains itself when it fails and answers whether it was saved. */
export function useIdentity() {
  const store = useSocialStore(), { mutate } = useSocialActions(), { demo } = useSocialStatus();
  const send = async (change: Parameters<typeof mutate>[0]) => {
    const result = await mutate(change);
    if (!result.ok) toast.error(result.error.message);
    return result.ok;
  };
  const saveCard = async (patch: Partial<ProfileCard>) => {
    let ready = patch;
    // Other people cannot open files of this device, and the server refuses them.
    if (!demo)
      try {
        ready = await publishPictures(patch, { ownerId: store.getState().ownerId, place: {} });
      } catch (reason) {
        toast.error(pictureProblem(reason));
        return false;
      }
    return send({ type: "profile_card", card: { ...store.getState().profile.card, ...ready } });
  };
  return {
    saveCard,
    savePins: (pins: ProfilePin[]) => saveCard({ pins }),
    /** In Global, or only inside a Space. */
    async save(spaceId: string | null, { name, bio, photo, cover }: IdentityPatch) {
      if (spaceId)
        return send({
          type: "space_profile_save",
          spaceId,
          patch: { ...(name !== undefined && { name }), ...(bio !== undefined && { bio }), ...(photo !== undefined && { avatar: photo }), ...(cover !== undefined && { cover }) },
        });
      if (name !== undefined || bio !== undefined) {
        const { profile } = store.getState();
        if (!(await send({ type: "profile", profile: { ...profile, name: name ?? profile.name, bio: bio ?? profile.bio } }))) return false;
      }
      return photo === undefined && cover === undefined ? true : saveCard({ ...(photo !== undefined && { photo }), ...(cover !== undefined && { cover }) });
    },
  };
}

let pinner: ((pin: ProfilePin) => void) | null = null;
/**
 * Keeps something at the top of the own profile, from any screen and without hooks.
 * It tells the person what happened, so the caller only offers the action.
 */
export const pinToProfile = (pin: ProfilePin) => pinner?.(pin);
const ownPins = (state: SocialState) => profilePins(state, state.ownerId);
/** Whether the own profile already shows it, to offer «Quitar de mi perfil» instead. */
export const useIsPinned = (pin: ProfilePin) => useSocialSelector((s) => ownPins(s).some((item) => pinKey(item) === pinKey(pin)));
let unpinner: ((pin: ProfilePin) => void) | null = null;
export const unpinFromProfile = (pin: ProfilePin) => unpinner?.(pin);

/** Gives `pinToProfile` its store. Mounted once, with the quick card of people. */
export function usePinHost() {
  const store = useSocialStore(), { savePins } = useIdentity();
  useEffect(() => {
    const remove = async (pin: ProfilePin) => {
      if (await savePins(ownPins(store.getState()).filter((item) => pinKey(item) !== pinKey(pin)))) toast.info("Ya no está en tu perfil.");
    };
    const add = async (pin: ProfilePin) => {
      const pins = ownPins(store.getState());
      const undo = { label: "Quitar", run: () => void remove(pin) };
      if (pins.some((item) => pinKey(item) === pinKey(pin))) return toast.info("Ya lo tienes en tu perfil.", undo);
      if (pins.length >= identityLimits.pins) return toast.error(`Tu perfil admite ${identityLimits.pins} cosas fijadas. Quita alguna para hacer sitio.`);
      if (await savePins([...pins, pin])) toast.success("Fijado en tu perfil.", undo);
    };
    pinner = (pin) => void add(pin);
    unpinner = (pin) => void remove(pin);
    return () => {
      pinner = null;
      unpinner = null;
    };
  });
}
