import { err, ok, ServerFailure, type Failure, type Result } from "@nhur/core";
import type { SpacePatch } from "@nhur/domain";
import { publishPictures } from "@/data/media/publish-pictures";
import { useOwnerId } from "@/data/social/selectors";
import { useSocialActions, useSocialStatus } from "@/features/social/social-context";

/** Saves a change of a Space. With an account, its own pictures go up first: other people cannot open files of this device. */
export function useSaveSpace() {
  const { mutate, sync } = useSocialActions(), { demo } = useSocialStatus(), ownerId = useOwnerId();
  const publish = async (spaceId: string, patch: SpacePatch): Promise<Result<SpacePatch, Failure>> => {
    if (demo || !JSON.stringify(patch).includes('"local:')) return ok(patch);
    // The server has to know a Space just created before it accepts files for it.
    await sync();
    try {
      return ok(await publishPictures(patch, { ownerId, place: { spaceId } }));
    } catch (reason) {
      return err(new ServerFailure(reason instanceof Error ? reason.message : "No se han podido subir las imágenes."));
    }
  };
  return async (spaceId: string, patch: SpacePatch) => {
    const ready = await publish(spaceId, patch);
    return ready.ok ? mutate({ type: "space_update", spaceId, patch: ready.value }) : ready;
  };
}
