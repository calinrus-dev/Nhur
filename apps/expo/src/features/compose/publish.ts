import { useState } from "react";
import { useRouter } from "@/hooks/use-router";
import {
  canWriteChannel,
  coversRating,
  ENTRY_BODY_LIMIT,
  identityFor,
  publicationError,
  entryEdit,
  isPlainRating,
  type Block,
  type EntryAudience,
  type EntryDraft,
  type SocialChannel,
  type SocialEntry,
  type SocialState,
} from "@nhur/domain";
import { blocksToText, COVER_EFFECT } from "@nhur/blocks";
import { loadLocalMedia, releaseLocalMedia } from "@/data/media/local-media";
import { entryMediaPlace, publishPictures } from "@/data/media/publish-pictures";
import { MediaError, uploadRemoteMedia, type MediaPlace } from "@/data/media/remote-media";
import { fileOf } from "@/features/library/files";
import { useSocialActions, useSocialStatus, useSocialStore } from "@/features/social/social-context";
import { celebrate, haptics, routes, toast } from "@/ui";
import { pageBlocks, titleKey, useComposer, type Composer } from "./composer";
import { findBlock, finishDocument, makeBlock, textOf, withExtras } from "./document";
import { reason } from "./pictures";

/** Who will read it when nobody has chosen yet: the place where it is published. */
export const reachOf = (draft: Pick<EntryDraft, "audience" | "spaceId">, channel?: SocialChannel): EntryAudience =>
  !draft.spaceId ? "global" : draft.audience ?? (channel?.access === "invite" ? "channel" : "space");

/** Why it cannot go to the chosen place, or null when it can. */
export function placeProblem(state: SocialState, draft: EntryDraft): string | null {
  const channel = state.channels.find((item) => item.id === draft.channelId);
  if (draft.spaceId && !state.memberships.includes(draft.spaceId)) return "Únete a este Entorno para publicar en él.";
  if (channel) {
    const allowed = canWriteChannel(state, channel);
    if (!allowed.ok) return allowed.error.message;
  }
  return publicationError(state, { ...toEntry(state, draft, draft.title, draft.body), audience: reachOf(draft, channel) });
}
const toEntry = (state: SocialState, draft: EntryDraft, title: string, body: string): SocialEntry => ({
  id: draft.id,
  title,
  body,
  spaceId: draft.spaceId,
  channelId: draft.channelId,
  art: draft.art,
  authorId: state.ownerId,
  ...(draft.rating ? { rating: draft.rating } : {}),
  authorName: identityFor(state, draft.spaceId, draft.channelId),
  createdAt: new Date().toISOString(),
});

type Mark = EntryDraft["rating"] | null;
const sameMark = (a: Mark, b: Mark) => coversRating(a, b ?? { age: 0, reasons: [] }) && coversRating(b, a ?? { age: 0, reasons: [] });
/** Marks what is missing, next to each thing. The finished document, or null when something has to be fixed. */
export function checkPage(composer: Composer) {
  const state = composer.getState(), format = state.draft.format ?? "blog";
  const { blocks, problems } = finishDocument(pageBlocks(state), format);
  const found: Record<string, string> = { ...problems };
  if (!state.title.trim()) found[titleKey] = format === "question" ? "Escribe tu pregunta." : "Ponle un título.";
  // A question can stand on its title alone. The stored text still cannot be empty.
  const document = !blocks.length && format === "question" ? [makeBlock("effect", { effect: COVER_EFFECT, focus: state.focus })] : withExtras(blocks, state);
  const body = blocksToText(document).trim();
  if (!blocks.length && format !== "question" && !Object.keys(problems).length) found.body = "Escribe algo o añade un bloque antes de publicar.";
  else if (body.length > ENTRY_BODY_LIMIT)
    found.body = `Ocupa ${body.length.toLocaleString("es-ES")} caracteres con su formato y el máximo es ${ENTRY_BODY_LIMIT.toLocaleString("es-ES")}. Acórtala o divídela en dos partes.`;
  const first = found[titleKey] || found.body ? titleKey : state.order.find((id) => Object.keys(found).some((key) => !!findBlock(state.blocks[id], key)));
  composer.setState({ problems: found, ...(first ? { reveal: { id: first } } : {}) });
  if (!first) return document;
  haptics.warning();
  return null;
}

/** Documents and audios know their type, which their bytes do not always tell. The pictures go afterwards. */
async function uploadFiles(blocks: Block[], ownerId: string, place: MediaPlace, onFile: (name: string) => void): Promise<Block[]> {
  const sent: Block[] = [];
  for (const block of blocks) {
    const file = fileOf(block), children = block.children.length ? await uploadFiles(block.children, ownerId, place, onFile) : block.children;
    if (!file?.mime || !file.url.startsWith("local:") || file.type === "image") {
      sent.push({ ...block, children });
      continue;
    }
    const id = file.url.slice("local:".length), uri = await loadLocalMedia(ownerId, id);
    if (!uri) throw new MediaError(`«${textOf(block.props.label)}» no está en este dispositivo. Quítalo o vuelve a elegirlo.`);
    onFile(textOf(block.props.label));
    try {
      sent.push({ ...block, children, props: { ...block.props, url: await uploadRemoteMedia({ ownerId, uri, id, mime: file.mime, place }) } });
    } finally {
      releaseLocalMedia(uri);
    }
  }
  return sent;
}
/** It was opened from its place, or is already published: there is nothing left to ask. */
export const knowsPlace = (state: SocialState, draft: EntryDraft) => !!draft.editingEntryId || (!!draft.spaceId && !placeProblem(state, draft));

export type Publishing = ReturnType<typeof usePublish>;
export function usePublish() {
  const composer = useComposer(), store = useSocialStore(), router = useRouter();
  const { demo } = useSocialStatus(), { mutate } = useSocialActions();
  const [busy, setBusy] = useState(false), [stage, setStage] = useState(""), [failure, setFailure] = useState("");
  async function send(document: NonNullable<ReturnType<typeof checkPage>>): Promise<string | null> {
    const { draft } = composer.getState(), title = composer.getState().title.trim();
    const channel = store.getState().channels.find((item) => item.id === draft.channelId);
    let blocks = document, cover = draft.cover ?? null;
    if (!demo) {
      try {
        const { ownerId } = store.getState(), place = entryMediaPlace({ ...draft, audience: reachOf(draft, channel) });
        blocks = await uploadFiles(blocks, ownerId, place, (name) => setStage(`Subiendo ${name}`));
        ({ blocks, cover } = await publishPictures({ blocks, cover }, {
          ownerId,
          place,
          onProgress: (done, total) => setStage(`Subiendo imagen ${done + 1} de ${total}`),
        }));
      } catch (error) {
        return reason(error);
      }
      setStage("");
    }
    const body = blocksToText(blocks).trim(), state = store.getState();
    if (body.length > ENTRY_BODY_LIMIT) return "Con las imágenes subidas supera el máximo de caracteres. Quita alguna.";
    if (draft.editingEntryId) {
      const edit = entryEdit(state, { ...draft, title, body, cover }, new Date().toISOString());
      if (!edit.ok) return edit.error.message;
      // Its mark goes first: the page must not be uncovered while the text that needs it arrives.
      const before = state.entries.find((entry) => entry.id === draft.editingEntryId), rating = isPlainRating(draft.rating) ? null : draft.rating!;
      if (before?.authorId === state.ownerId && !sameMark(before.rating, rating)) {
        const marked = await mutate({ type: "content_rate", target: { kind: "entry", id: before.id }, rating, at: new Date().toISOString() });
        if (!marked.ok) return marked.error.message;
      }
      const result = await mutate(edit.value);
      return result.ok ? null : result.error.message;
    }
    const result = await mutate({
      type: "entry",
      entry: {
        ...toEntry(state, draft, title, body),
        format: draft.format ?? "blog",
        cover,
        category: draft.category,
        tags: draft.tags ?? [],
        audience: reachOf(draft, channel),
        collaborators: draft.collaborators,
        coverStyle: draft.coverStyle,
        // The server does not keep these yet, so only the demonstration offers them.
        ...(demo
          ? { revision: 1, kind: draft.kind ?? "entry", unlockPrice: draft.unlockPrice ?? 0, creatorPlan: state.economy?.plan ?? "free" }
          : {}),
      },
    });
    return result.ok ? null : result.error.message;
  }
  async function publish(): Promise<boolean> {
    if (busy) return false;
    const document = checkPage(composer);
    if (!document) return false;
    setBusy(true);
    setFailure("");
    await composer.save();
    // From here the draft belongs to the publication: a late autosave would bring it back.
    composer.finish();
    const problem = await send(document);
    setBusy(false);
    setStage("");
    if (problem) {
      composer.resume();
      setFailure(problem);
      haptics.warning();
      return false;
    }
    const { draft } = composer.getState(), id = draft.editingEntryId ?? draft.id;
    const waiting = store.getState().entries.find((entry) => entry.id === id)?.reviewStatus === "pending";
    if (waiting) toast.info("Enviada. Aparecerá cuando el equipo del Entorno la revise.");
    else if (draft.editingEntryId) toast.success("Cambios guardados.");
    else {
      celebrate();
      const { spaces } = store.getState();
      toast.success(`Publicada en ${spaces.find((space) => space.id === draft.spaceId)?.name ?? "Global"}.`);
    }
    router.replace(routes.entry(id));
    return true;
  }
  return { publish, busy, stage, failure, clearFailure: () => setFailure("") };
}
