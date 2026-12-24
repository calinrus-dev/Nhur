import { useState } from "react";
import {
  channelRating, isPlainRating, placedRating, spaceRating, strictestRating,
  type ContentRating, type RatedKind, type SocialState,
} from "@nhur/domain";
import { useSocialActions, useSocialSelector } from "@/features/social/social-context";
import { Button, Sheet, toast } from "@/ui";
import { RatingField } from "./rating-field";
import { useRating } from "./use-age";

export interface RateTarget { kind: RatedKind; id: string }
const titles: Record<RatedKind, string> = { entry: "Aviso de la Entrada", wiki: "Aviso de la página", mask: "Aviso de la Máscara", message: "Aviso del mensaje" };
const itemOf = (state: SocialState, { kind, id }: RateTarget) =>
  (kind === "entry" ? state.entries : kind === "wiki" ? state.wikiPages : kind === "mask" ? state.masks : state.messages)?.find((item) => item.id === id);
function floorOf(state: SocialState, target: RateTarget): ContentRating | undefined {
  if (target.kind === "entry") {
    const entry = state.entries.find((item) => item.id === target.id), channel = state.channels.find((item) => item.id === entry?.channelId);
    return entry && (channel ? channelRating(state, channel) : spaceRating(state, entry.spaceId));
  }
  // A message only answers for itself: whoever reads it is already in the Channel.
  if (target.kind === "message") return undefined;
  const placed = (target.kind === "wiki" ? state.wikiPages : state.masks)?.find((item) => item.id === target.id);
  return placed && placedRating(state, { spaceId: placed.spaceId });
}
/** Its author or the team say who something is for after it was published. Show it when `ratingRole` answers. */
export function RateSheet({ target, open, onClose }: { target: RateTarget; open: boolean; onClose: () => void }) {
  const { mutate } = useSocialActions(), floor = useRating((s) => strictestRating(floorOf(s, target)));
  const stored = useSocialSelector((s) => itemOf(s, target)?.rating);
  const [value, setValue] = useState<ContentRating | undefined>(stored), [busy, setBusy] = useState(false), [shown, setShown] = useState(open);
  // Starts again from what is stored each time it opens.
  if (open !== shown) {
    setShown(open);
    if (open) setValue(stored);
  }
  async function save() {
    setBusy(true);
    const result = await mutate({ type: "content_rate", target, rating: value ?? null, at: new Date().toISOString() });
    setBusy(false);
    if (!result.ok) return toast.error(result.error.message);
    toast.success(isPlainRating(value) ? "Ya no lleva aviso." : "Se verá después de un aviso.");
    onClose();
  }
  return (
    <Sheet open={open} onClose={onClose} title={titles[target.kind]} subtitle="Se tapa hasta que cada persona decida verlo" footer={<Button full loading={busy} onPress={() => void save()}>Guardar</Button>}>
      <RatingField open value={value} floor={floor} onChange={setValue} />
    </Sheet>
  );
}
