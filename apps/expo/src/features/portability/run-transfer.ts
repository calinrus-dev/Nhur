import { randomUUID } from "expo-crypto";
import { create } from "zustand";
import { blocksToText, textToBlocks } from "@nhur/blocks";
import { err, NetworkFailure, ok, ServerFailure, type Failure, type Result } from "@nhur/core";
import {
  endTransfer, filesNamed, keepDrafts, markTransfer, relinkFiles, startTransfer, stepApplied, transferDone, type SocialMutation, type TransferPlan, type TransferStep,
} from "@nhur/domain";
import { loadLocalMedia, releaseLocalMedia } from "@/data/media/local-media";
import { pictureMime } from "@/data/media/picture-mime";
import { MediaError, uploadRemoteMedia, type MediaPlace } from "@/data/media/remote-media";
import { useSocialActions, useSocialStatus, useSocialStore } from "@/features/social/social-context";
import { keepBytes, mediaBytes } from "./archive/files";
import { fileKind } from "./archive/kinds";

interface TransferView { phase: "idle" | "running" | "failed" | "done"; plan: TransferPlan | null; done: number; error: string }
const idle: TransferView = { phase: "idle", plan: null, done: 0, error: "" };
/** What the sheet of the transfer shows. The plan itself is kept with the rest of the data, so closing the app does not lose it. */
export const useTransfer = create<TransferView>(() => idle);
export const hideTransfer = () => useTransfer.setState(idle);

/** Uploads the files of this device named in a value and points it at them. The type of a document is the one written next to it. */
async function upload<T>(value: T, ownerId: string, place: MediaPlace, sent: Map<string, string>): Promise<T> {
  const send = async (ref: string, known?: string) => {
    const id = ref.slice("local:".length), uri = await loadLocalMedia(ownerId, id);
    if (!uri) throw new MediaError("Falta una imagen en este dispositivo.");
    try {
      const remote = await uploadRemoteMedia({ ownerId, uri, id, mime: known || (await pictureMime(uri)), place });
      sent.set(ref, remote);
      return remote;
    } finally {
      releaseLocalMedia(uri);
    }
  };
  const walk = async (item: unknown, mime?: string): Promise<unknown> => {
    if (typeof item === "string") return /^local:[a-f0-9-]{36}$/.test(item) ? (sent.get(item) ?? send(item, mime)) : item;
    if (Array.isArray(item)) {
      const rows: unknown[] = [];
      for (const row of item) rows.push(await walk(row));
      return rows;
    }
    if (typeof item !== "object" || !item) return item;
    const next: Record<string, unknown> = {}, beside = (item as { mime?: unknown }).mime;
    for (const [key, entry] of Object.entries(item)) next[key] = await walk(entry, typeof beside === "string" ? beside : undefined);
    return next;
  };
  return (await walk(value)) as T;
}
const placeOf = (mutation: SocialMutation, channels: readonly { id: string; spaceId: string }[]): MediaPlace => {
  switch (mutation.type) {
    case "space_update": return { spaceId: mutation.spaceId };
    case "channel_update": return { spaceId: channels.find((channel) => channel.id === mutation.channelId)?.spaceId ?? "" };
    case "wiki_page_save": return { spaceId: mutation.page.spaceId };
    case "wiki_category_save": return { spaceId: mutation.category.spaceId };
    case "mask_save": return { spaceId: mutation.mask.spaceId };
    default: return {};
  }
};

export function useTransferRunner() {
  const store = useSocialStore(), { update, mutate, sync } = useSocialActions(), { demo, online } = useSocialStatus();

  /** Other people cannot open files of this device, and the server has to know a new Space before it takes files for it. */
  const publish = async (mutation: SocialMutation): Promise<Result<SocialMutation, Failure>> => {
    if (demo || !filesNamed(JSON.stringify(mutation)).length) return ok(mutation);
    await sync();
    const { outbox, channels, ownerId } = store.getState();
    const place = placeOf(mutation, channels), spaceId = "spaceId" in place ? place.spaceId : null;
    if (outbox.some((item) => item.payload.type === "create_space" && item.payload.space.id === spaceId))
      return err(new NetworkFailure("Hace falta conexión para subir las imágenes. Lo que ya está hecho se conserva."));
    try {
      const sent = new Map<string, string>(), lifted = await upload(mutation, ownerId, place, sent);
      if (lifted.type !== "wiki_page_save" || !lifted.page.body.includes("local:")) return ok(lifted);
      const blocks = await upload(textToBlocks(lifted.page.body), ownerId, place, sent);
      return ok({ ...lifted, page: { ...lifted.page, body: blocksToText(blocks) } });
    } catch (reason) {
      return err(new ServerFailure(reason instanceof MediaError ? reason.message : "No se han podido subir las imágenes."));
    }
  };
  const apply = async (step: TransferStep, index: number): Promise<Result<unknown, Failure>> => {
    if ("drafts" in step) return update((s) => keepDrafts(s, step, index));
    if (!stepApplied(store.getState(), step.mutation)) {
      const ready = await publish(step.mutation);
      if (!ready.ok) return ready;
      const applied = await mutate(ready.value);
      if (!applied.ok) return applied;
    }
    return update((s) => markTransfer(s, index + 1));
  };
  const run = async () => {
    if (useTransfer.getState().phase === "running") return;
    for (;;) {
      const state = store.getState(), plan = state.transfers?.[0] ?? null, done = transferDone(state);
      if (!plan) return hideTransfer();
      const step = plan.steps.at(done);
      useTransfer.setState({ phase: "running", plan, done, error: "" });
      const result = step ? await apply(step, done) : await update(endTransfer);
      if (!result.ok) return useTransfer.setState({ phase: "failed", error: result.error.message });
      if (!step) return useTransfer.setState({ phase: "done" });
    }
  };
  return {
    run,
    start: async (plan: TransferPlan): Promise<Result<unknown, Failure>> => {
      const saved = await update((s) => startTransfer(s, plan));
      if (saved.ok) void run();
      return saved;
    },
    skip: async () => {
      await update((s) => markTransfer(s, transferDone(s) + 1));
      useTransfer.setState({ phase: "idle" });
      await run();
    },
    drop: async () => {
      await update(endTransfer);
      hideTransfer();
    },
    /** Pictures of a Channel are readable where it lives. For another Space they have to be copied. */
    rehome: async (plan: TransferPlan): Promise<TransferPlan> => {
      const ids = demo ? [] : filesNamed(JSON.stringify(plan.steps)), { ownerId } = store.getState();
      if (!ids.length) return plan;
      const found = new Map<string, string>(), never = new AbortController().signal;
      for (const old of ids) {
        const bytes = await mediaBytes(ownerId, old, online, never).catch(() => null);
        if (!bytes) continue;
        const id = randomUUID();
        await keepBytes(ownerId, id, bytes, fileKind(bytes).mime);
        found.set(old, `local:${id}`);
      }
      return { ...plan, steps: relinkFiles(plan.steps, found) };
    },
  };
}
