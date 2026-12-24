import { randomUUID } from "expo-crypto";
import { blocksToText, textToBlocks } from "@nhur/blocks";
import { keepPiece, type PlanStep, type SocialMutation } from "@nhur/domain";
import { publishPictures } from "@/data/media/publish-pictures";
import { useOwnerId } from "@/data/social/selectors";
import { useAreaReady } from "@/features/social/areas";
import { useSocialActions, useSocialStatus } from "@/features/social/social-context";

const hasOwnPicture = (value: unknown) => /\blocal:[a-f0-9-]{36}/.test(JSON.stringify(value));
/** What the server of this account cannot keep yet. */
export function useMissingAreas() {
  const roleLook = useAreaReady("roleLook"), rating = useAreaReady("age");
  return { roleLook: !roleLook, rating: !rating };
}
/** Does what a plan says, step by step. What fails comes back, to try it again without repeating the rest. */
export function usePlanRunner() {
  const { mutate, update, sync } = useSocialActions(), { demo } = useSocialStatus(), ownerId = useOwnerId();
  return async (steps: readonly PlanStep[], spaceId: string): Promise<{ missing: PlanStep[]; reason: string }> => {
    const missing: PlanStep[] = [];
    let reason = "", known = false;
    /** With an account, the pictures of this device go up first: nobody else could open them. */
    const ready = async (operation: SocialMutation): Promise<SocialMutation> => {
      if (demo || !hasOwnPicture(operation)) return operation;
      // The server has to know a Space just created before it takes files for it.
      if (!known) await sync();
      known = true;
      const place = { ownerId, place: { spaceId } }, sent = await publishPictures(operation, place);
      if (sent.type !== "wiki_page_save") return sent;
      return { ...sent, page: { ...sent.page, body: blocksToText(await publishPictures(textToBlocks(sent.page.body), place)) } };
    };
    for (const [index, step] of steps.entries()) {
      const { library } = step;
      if (library && !step.skipped) {
        const kept = await update((s) => keepPiece(s, library, { id: randomUUID(), at: new Date().toISOString() }));
        if (!kept.ok) {
          missing.push(step);
          reason ||= kept.error.message;
        }
      }
      for (const [at, operation] of step.operations.entries()) {
        let problem = "";
        try {
          const result = await mutate(await ready(operation));
          if (!result.ok) problem = result.error.message;
        } catch (error) {
          problem = error instanceof Error ? error.message : "No se han podido subir las imágenes.";
        }
        if (!problem) continue;
        reason ||= problem;
        const left = { ...step, operations: step.operations.slice(at) };
        // Nothing can go into a Space that was not created.
        if (operation.type === "create_space") return { missing: [left, ...steps.slice(index + 1)], reason };
        missing.push(left);
        break;
      }
    }
    return { missing, reason };
  };
}
