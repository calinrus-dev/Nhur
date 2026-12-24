import type { SocialActions, SocialStore } from "@/features/social/social-context";
import { parseFeatures, validMessages, type RemoteChange } from "@/data/social/remote-change";
import { announceArrival } from "./open-conversations";

type MessageChange = Required<Pick<RemoteChange, "messages" | "patches">>;
const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/** Turns live events into changes of the local copy. */
export class LiveFeed {
  private messages: MessageChange | null = null;
  private syncTimer: ReturnType<typeof setTimeout> | undefined;
  private catchUps = new Map<string, ReturnType<typeof setTimeout>>();

  constructor(
    private store: SocialStore,
    private actions: Pick<SocialActions, "applyRemote" | "sync" | "history">,
  ) {}

  /** Asks for the whole copy once, however many events request it. `spread` avoids everyone asking at once. */
  refresh(spread = 0) {
    this.syncTimer ??= setTimeout(() => {
      this.syncTimer = undefined;
      void this.actions.sync();
    }, 250 + Math.random() * spread);
  }

  /** Brings what a conversation missed. */
  catchUpSoon(channelId: string, spread = 0) {
    if (this.catchUps.has(channelId)) return;
    this.catchUps.set(
      channelId,
      setTimeout(() => {
        this.catchUps.delete(channelId);
        this.actions.history.refresh(channelId);
      }, Math.random() * spread),
    );
  }

  receive(event: string, payload: unknown) {
    const data = isRecord(payload) ? payload : {};
    if (event === "message" || event === "direct") {
      const messages: unknown = [data.message];
      // One malformed row would reject everything that arrived with it.
      if (!validMessages(messages)) return;
      this.pending().messages.push(...messages);
      const { channelId, authorId } = messages[0];
      announceArrival(channelId, authorId);
      if (event === "direct" && !this.knowsDirect(channelId)) this.refresh();
    } else if (event === "message_patch") {
      if (typeof data.id === "string" && isRecord(data.patch)) this.pending().patches.push({ id: data.id, patch: data.patch });
    } else if (event === "feature") {
      const upsert = parseFeatures(data.upsert ?? {});
      if (upsert && (data.remove === undefined || isRecord(data.remove)))
        void this.actions.applyRemote({ upsert, remove: data.remove as RemoteChange["remove"] });
    }
  }

  stop() {
    clearTimeout(this.syncTimer);
    this.syncTimer = undefined;
    this.catchUps.forEach((timer) => clearTimeout(timer));
    this.catchUps.clear();
  }

  private knowsDirect(channelId: string) {
    const { directContacts, conversations } = this.store.getState();
    return !!directContacts?.some((contact) => contact.hasHistory && "dm:" + contact.userId === channelId) ||
      !!conversations?.some((group) => group.id === channelId);
  }

  /** Messages of the same moment are written once. */
  private pending(): MessageChange {
    if (!this.messages) {
      this.messages = { messages: [], patches: [] };
      setTimeout(() => {
        const change = this.messages!;
        this.messages = null;
        void this.actions.applyRemote(change);
      }, 30);
    }
    return this.messages;
  }
}
