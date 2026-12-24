const CHAT_POLL_MS = 30_000;
const OTHER_POLL_MS = 120_000;

interface SyncRequest {
  pull: boolean;
  done: Promise<void>;
  finish: () => void;
}

export class SocialSyncScheduler {
  private available = false;
  private chatActive = false;
  private running = false;
  private waiting: SyncRequest | null = null;
  private lastPulled: number | null = null;
  private timer: ReturnType<typeof setTimeout> | undefined;

  constructor(
    private perform: (pull: boolean) => Promise<void>,
    private nextRetryAt: () => number | null,
    /** Whether the open conversation arrives by itself, without asking for it. */
    private live: () => boolean = () => false,
  ) {}

  setAvailable(available: boolean) {
    if (available === this.available) return;
    this.available = available;
    if (available) {
      void this.request();
    } else {
      clearTimeout(this.timer);
      this.waiting?.finish();
      this.waiting = null;
    }
  }

  setChatActive(chatActive: boolean) {
    if (chatActive === this.chatActive) return;
    this.chatActive = chatActive;
    this.schedule();
  }

  /** Without `pull` it only sends what is waiting, because its result comes back live. */
  request(pull = true): Promise<void> {
    if (!this.available) return Promise.resolve();
    if (this.waiting) this.waiting.pull ||= pull;
    else {
      let finish!: () => void;
      const done = new Promise<void>((resolve) => { finish = resolve; });
      this.waiting = { pull, done, finish };
    }
    const { done } = this.waiting;
    if (!this.running) void this.run();
    return done;
  }

  private async run() {
    this.running = true;
    clearTimeout(this.timer);
    while (this.available && this.waiting) {
      const request = this.waiting;
      this.waiting = null;
      try {
        await this.perform(request.pull);
      } catch {
        // A failed attempt must leave the scheduler available for the next one.
      } finally {
        if (request.pull) this.lastPulled = Date.now();
        request.finish();
      }
    }
    this.running = false;
    this.schedule();
  }

  private schedule() {
    clearTimeout(this.timer);
    if (!this.available || this.running || this.lastPulled === null) return;
    const now = Date.now();
    const pollAt = this.lastPulled + (this.chatActive && !this.live() ? CHAT_POLL_MS : OTHER_POLL_MS);
    const retryAt = this.nextRetryAt();
    const next = retryAt === null ? pollAt : Math.min(pollAt, Math.max(now + 1000, retryAt));
    this.timer = setTimeout(() => { void this.request(); }, Math.max(0, next - now));
  }
}
