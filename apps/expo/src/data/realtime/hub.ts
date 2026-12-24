import type { RealtimeChannel } from "@supabase/supabase-js";
import { isSupabaseConfigured, supabase } from "@/auth/supabase.client";

/** Release builds keep this off until its cost is approved. Without it, the periodic sync remains. */
export const realtimeEnabled = isSupabaseConfigured && process.env.EXPO_PUBLIC_ENABLE_REALTIME === "true";

export type PresenceStatus = "online" | "away";
/** `userId` → status. People who hide their status are absent. */
export type SpacePresence = Readonly<Record<string, PresenceStatus>>;
export const nobody: SpacePresence = {};

export interface TopicListener {
  onEvent?: (event: string, payload: unknown) => void;
  onPresence?: () => void;
  /** `again` is true after a disconnection, when events may have been missed. */
  onJoined?: (again: boolean) => void;
}
export interface OwnPresence { userId: string; status: PresenceStatus }

const LINGER_MS = 3000;
const MAX_RETRY_MS = 60_000;

/** One private topic with as many listeners as needed. It reconnects by itself. */
class Topic {
  presence = nobody;
  private listeners = new Set<TopicListener>();
  private channel: RealtimeChannel | null = null;
  private joined = false;
  private joinedBefore = false;
  private attempts = 0;
  private retry: ReturnType<typeof setTimeout> | undefined;
  private linger: ReturnType<typeof setTimeout> | undefined;
  private closing: Promise<unknown> = Promise.resolve();
  /** Identifies the current opening, so a late one cannot revive a closed topic. */
  private opening = 0;
  private open = false;
  private own: OwnPresence | null = null;

  constructor(private name: string) {}

  /** Its events are arriving right now. */
  get live() {
    return this.joined;
  }

  watch(listener: TopicListener) {
    this.listeners.add(listener);
    clearTimeout(this.linger);
    if (!this.open) {
      this.open = true;
      void this.connect();
    }
    return () => {
      this.listeners.delete(listener);
      // Moving between two screens of the same place should not close and open it again.
      if (!this.listeners.size) this.linger = setTimeout(() => this.close(), LINGER_MS);
    };
  }

  /** Skips the remaining wait, for example when the connection is back. */
  wake() {
    if (this.retry === undefined) return;
    this.attempts = 0;
    void this.connect();
  }

  send(event: string, payload: object) {
    if (this.joined) void this.channel?.send({ type: "broadcast", event, payload });
  }

  track(own: OwnPresence | null) {
    this.own = own;
    if (!this.joined) return;
    void (own ? this.channel?.track(own) : this.channel?.untrack());
  }

  private async connect() {
    clearTimeout(this.retry);
    this.retry = undefined;
    const opening = ++this.opening;
    await this.closing;
    // Private topics are authorised with the token of the session at the time of joining.
    await supabase.realtime.setAuth().catch(() => {});
    if (opening !== this.opening) return;
    const channel = supabase.channel(this.name, { config: { private: true, broadcast: { self: false, ack: false } } });
    this.channel = channel;
    channel.on("broadcast", { event: "*" }, (message: { event: string; payload?: unknown }) => {
      this.listeners.forEach((listener) => listener.onEvent?.(message.event, message.payload));
    });
    if (this.name.startsWith("space:"))
      channel.on("presence", { event: "sync" }, () => this.setPresence(readPresence(channel)));
    channel.subscribe((status) => {
      if (this.channel !== channel) return;
      if (status === "SUBSCRIBED") this.handleJoined();
      else this.reconnectLater();
    });
  }

  private handleJoined() {
    const again = this.joinedBefore;
    this.joined = this.joinedBefore = true;
    this.attempts = 0;
    if (this.own) this.track(this.own);
    this.listeners.forEach((listener) => listener.onJoined?.(again));
  }

  private reconnectLater() {
    this.disconnect();
    const wait = Math.min(MAX_RETRY_MS, 1000 * 2 ** this.attempts++);
    this.retry = setTimeout(() => void this.connect(), wait * (0.75 + Math.random() / 2));
  }

  private disconnect() {
    const channel = this.channel;
    this.channel = null;
    this.joined = false;
    this.setPresence(nobody);
    if (channel) this.closing = supabase.removeChannel(channel).catch(() => {});
  }

  private close() {
    this.open = this.joinedBefore = false;
    this.opening++;
    this.attempts = 0;
    this.own = null;
    clearTimeout(this.retry);
    this.retry = undefined;
    this.disconnect();
  }

  private setPresence(next: SpacePresence) {
    if (this.presence === next) return;
    this.presence = next;
    this.listeners.forEach((listener) => listener.onPresence?.());
  }
}

function readPresence(channel: RealtimeChannel): SpacePresence {
  const people: Record<string, PresenceStatus> = {};
  for (const { userId, status } of Object.values(channel.presenceState<Partial<OwnPresence>>()).flat())
    // Someone with several devices is online when any of them is.
    if (userId && (status === "online" || (status === "away" && !people[userId]))) people[userId] = status;
  return people;
}

const topics = new Map<string, Topic>();
export function topic(name: string): Topic {
  let found = topics.get(name);
  if (!found) topics.set(name, (found = new Topic(name)));
  return found;
}
export const wakeTopics = () => topics.forEach((item) => item.wake());
