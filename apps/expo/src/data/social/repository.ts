import {
  CacheFailure,
  NetworkFailure,
  ServerFailure,
  Failure,
  err,
  ok,
  type Result,
} from '@nhur/core';
import {
  emptySocialState,
  isSocialSnapshot,
  mergeSnapshot,
  messageTime,
  queueMutation,
  replayPending,
  type MessageCursor,
  type SocialMutation,
  type SocialState,
} from '@nhur/domain';
import { randomUUID } from 'expo-crypto';
import { supabase } from '@/auth/supabase.client';
import { markRead } from './conversations';
import { demoState } from './fixtures';
import { addLatestPage, fillGap, noteGaps, type HistoryPage, type RemotePage } from './history';
import type { LocalSocialState } from './local-state';
import { openSocialStore, type SocialLocalStore } from './local-store';
import { applyRemoteChange, mergeMessages, parseFeatures, validMessages, validRemoteChange, type RemoteChange } from './remote-change';
export const newId = () => randomUUID();
export interface SocialRemote {
  pull(): Promise<Result<unknown, Failure>>;
  /** Undefined when the server does not have the function yet. */
  features(): Promise<Result<unknown, Failure>>;
  /** Messages before the cursor, or the latest ones without it. */
  history(conversationId: string, before: MessageCursor | null): Promise<Result<RemotePage, Failure>>;
  push(id: string, payload: SocialMutation): Promise<Result<null, Failure>>;
}
const HISTORY_PAGE = 50;
/** Pages requested in a row to fill what is missing when a conversation opens. */
const GAP_PAGES = 4;
const MISSING_FUNCTION = 'PGRST202';
const incompatible = () =>
  new ServerFailure('El servidor devolvió datos incompatibles. Se conserva tu copia local.');
export function remoteFor(ownerId: string): SocialRemote {
  async function authorization() {
    const { data, error } = await supabase.auth.getSession();
    return !error && data.session?.user.id === ownerId
      ? data.session.access_token
      : null;
  }
  return {
    pull: async () => {
      try {
        const token = await authorization();
        if (!token)
          return err(
            new ServerFailure('La sesión ha cambiado. Vuelve a entrar.'),
          );
        const { data, error } = await supabase
          .rpc('nhur_snapshot')
          .setHeader('Authorization', 'Bearer ' + token);
        return error
          ? err(
              new ServerFailure(
                'No se han podido cargar los datos. Comprueba que el esquema Nhur esté instalado.',
              ),
            )
          : ok(data);
      } catch {
        return err(
          new NetworkFailure('Sin conexión. Tu trabajo local se conserva.'),
        );
      }
    },
    features: async () => {
      try {
        const token = await authorization();
        if (!token) return err(new ServerFailure('La sesión ha cambiado. Vuelve a entrar.'));
        const { data, error } = await supabase.rpc('nhur_features').setHeader('Authorization', 'Bearer ' + token);
        if (error?.code === MISSING_FUNCTION) return ok(undefined);
        return error ? err(new ServerFailure('No se han podido cargar todos los datos del Entorno.')) : ok(data);
      } catch {
        return err(new NetworkFailure('Sin conexión. Tu trabajo local se conserva.'));
      }
    },
    history: async (conversationId, before) => {
      try {
        const token = await authorization();
        if (!token) return err(new ServerFailure('La sesión ha cambiado. Vuelve a entrar.'));
        const { data, error } = await supabase
          .rpc('nhur_channel_history', {
            channel_key: conversationId,
            page_size: HISTORY_PAGE,
            // Dates arrive cut to the millisecond. One more includes the neighbours of the cursor, which merge by id.
            ...(before && { before_at: new Date(messageTime(before.createdAt) + 1).toISOString(), before_id: before.id }),
          })
          .setHeader('Authorization', 'Bearer ' + token);
        // Without the function or without access there is nothing further back.
        if (error && [MISSING_FUNCTION, '42501', '22023', '22P02'].includes(error.code))
          return ok({ messages: [], hasOlder: false });
        if (error) return err(new NetworkFailure('No se han podido cargar los mensajes anteriores.'));
        return validMessages(data?.messages) && typeof data.hasOlder === 'boolean'
          ? ok({ messages: data.messages, hasOlder: data.hasOlder })
          : err(incompatible());
      } catch {
        return err(new NetworkFailure('Sin conexión. Tu trabajo local se conserva.'));
      }
    },
    push: async (id, payload) => {
      try {
        const token = await authorization();
        if (!token)
          return err(
            new ServerFailure('La sesión ha cambiado. Vuelve a entrar.'),
          );
        // Bind the request to the verified account even if the shared session changes now.
        const { error } = await supabase
          .rpc('nhur_apply_operation', { operation_id: id, operation: payload })
          .setHeader('Authorization', 'Bearer ' + token);
        if (error?.code === 'PT429')
          return err(new NetworkFailure('Has alcanzado el límite de envíos por minuto. Nhur volverá a intentarlo.'));
        if (error?.code === 'NH409')
          return err(new ServerFailure('Alguien guardó antes otra versión. Vuelve a abrirla para no pisar sus cambios.'));
        if (error)
          return err(
            [
              '42501',
              '22023',
              '22P02',
              '23514',
              '23503',
              '23505',
              '23502',
            ].includes(error.code)
              ? new ServerFailure(
                  'El servidor rechazó esta acción. Revisa tus permisos y el contenido.',
                )
              : new NetworkFailure(
                  'No se pudo confirmar el envío. Se reintentará.',
                ),
          );
        return ok(null);
      } catch {
        return err(
          new NetworkFailure('Sin conexión. Tu trabajo local se conserva.'),
        );
      }
    },
  };
}
export class SocialRepository {
  private active = true;
  private syncing = false;
  private retryAt: number | null = null;
  private chain: Promise<unknown> = Promise.resolve();
  private published: LocalSocialState | null = null;
  /** Screens reading each conversation. */
  private readers = new Map<string, number>();
  private loadingOlder = new Set<string>();
  /** Whether the server has something before what is stored here, once it has said so. */
  private remoteOlder = new Map<string, boolean>();
  constructor(
    private store: SocialLocalStore,
    private demo: boolean,
    private remote: SocialRemote | null,
    private changed: (state: LocalSocialState) => void,
    private paged: (conversationId: string, page: HistoryPage | null) => void = () => {},
  ) {}
  async load() {
    this.publish(await this.store.read());
  }
  /** Repeating the same state notifies nobody. */
  publish(state: LocalSocialState) {
    if (!this.active || state === this.published) return;
    this.published = state;
    this.changed(state);
  }
  stop() {
    if (!this.active) return;
    this.active = false;
    void this.chain.finally(() => this.store.close()).catch(() => {});
  }
  async update(
    transform: (state: LocalSocialState) => SocialState,
    include?: { messages: string[] },
  ): Promise<Result<LocalSocialState, Failure>> {
    if (!this.active) return err(new CacheFailure('La sesión ha cambiado.'));
    const job = this.chain.then(async () => {
      if (!this.active) return err(new CacheFailure('La sesión ha cambiado.'));
      try {
        const next = await this.store.update(transform, include);
        this.publish(next);
        return ok(next);
      } catch (error) {
        return err(
          error instanceof Failure
            ? error
            : new CacheFailure(
                'No se ha guardado el cambio. Revisa el almacenamiento del dispositivo y vuelve a intentar.',
              ),
        );
      }
    });
    this.chain = job;
    return job;
  }
  mutate(payload: SocialMutation) {
    const id = newId();
    return this.update((state) => {
      const result = queueMutation(state, payload, id, this.demo);
      if (!result.ok) throw result.error;
      return result.value;
    });
  }
  /** Rows from a live event. They are already on the server, so they do not go through the queue. */
  async applyRemote(
    change: RemoteChange | ((state: SocialState) => SocialState),
  ): Promise<Result<LocalSocialState, Failure>> {
    if (typeof change === 'function') return this.update((state) => replayPending(change(state)));
    if (!validRemoteChange(change)) return err(incompatible());
    return this.update((state) => applyRemoteChange(state, change), {
      messages: change.patches?.map(({ id }) => id) ?? [],
    });
  }
  markConversationRead(conversationId: string) {
    return this.update((state) => markRead(state, conversationId));
  }

  async openHistory(id: string) {
    const readers = (this.readers.get(id) ?? 0) + 1;
    this.readers.set(id, readers);
    if (readers > 1) return;
    await this.store.hold(id);
    await this.reportHistory(id);
  }
  async closeHistory(id: string) {
    const readers = (this.readers.get(id) ?? 0) - 1;
    if (readers > 0) {
      this.readers.set(id, readers);
      return;
    }
    if (!this.readers.delete(id)) return;
    this.paged(id, null);
    const state = await this.store.release(id);
    // It may have been opened again in the meantime.
    if (this.readers.has(id)) await this.store.hold(id);
    this.publish(state);
  }
  /** Brings the latest messages of a conversation and fills what is missing up to the stored ones. */
  async refreshHistory(id: string) {
    if (!this.remote) return;
    const page = await this.remote.history(id, null);
    if (!page.ok || !this.active) return;
    if (!page.value.hasOlder) this.remoteOlder.set(id, false);
    else if (!this.remoteOlder.has(id)) this.remoteOlder.set(id, true);
    await this.update((state) => addLatestPage(state, page.value), { messages: page.value.messages.map((m) => m.id) });
    for (let pages = 0; pages < GAP_PAGES && (await this.fillNewestGap(id)); pages++);
    await this.reportHistory(id);
  }
  async loadOlder(id: string) {
    if (this.loadingOlder.has(id) || !this.readers.has(id) || !this.active) return;
    this.loadingOlder.add(id);
    this.paged(id, { hasOlder: true, loadingOlder: true });
    try {
      await this.fillNewestGap(id);
      const local = await this.store.older(id, HISTORY_PAGE);
      this.publish(local.state);
      if (!local.hasOlder && this.remote && this.remoteOlder.get(id) !== false) {
        const oldest = local.state.messages.find((message) => message.channelId === id);
        const page = await this.remote.history(id, oldest ?? null);
        if (page.ok && this.active) {
          this.remoteOlder.set(id, page.value.hasOlder);
          await this.update((state) => mergeMessages(state, page.value.messages));
        }
      }
    } finally {
      this.loadingOlder.delete(id);
      await this.reportHistory(id);
    }
  }
  /** Returns whether it made progress and there may be more to fill. */
  private async fillNewestGap(id: string): Promise<boolean> {
    const gap = (await this.store.read()).historyGaps?.[id]?.[0];
    if (!gap || !this.remote) return false;
    const page = await this.remote.history(id, gap);
    if (!page.ok || !this.active) return false;
    const filled = await this.update((state) => fillGap(state, id, gap, page.value), {
      messages: page.value.messages.map((message) => message.id),
    });
    return filled.ok;
  }
  private async reportHistory(id: string) {
    if (!this.active || !this.readers.has(id)) return;
    const { hasOlder } = await this.store.older(id, 0);
    if (this.active && this.readers.has(id))
      this.paged(id, { hasOlder: hasOlder || !!this.remoteOlder.get(id), loadingOlder: this.loadingOlder.has(id) });
  }
  getNextRetryAt() {
    return this.retryAt;
  }
  /** Sends what is waiting and, with `pull`, brings the whole copy. */
  async sync(canReachRemote = () => true, pull = true): Promise<Result<null, Failure>> {
    if (this.demo || !this.remote || this.syncing || !this.active || !canReachRemote())
      return ok(null);
    this.syncing = true;
    this.retryAt = null;
    try {
      const state = await this.store.read();
      for (const operation of state.outbox) {
        if (!this.active || !canReachRemote()) return ok(null);
        // Retain terminal failures for recovery without blocking unrelated new work.
        if (operation.status === 'failed') continue;
        // Pending dependencies must be acknowledged before later operations proceed.
        if (operation.nextAttemptAt > Date.now()) {
          this.retryAt = operation.nextAttemptAt;
          break;
        }
        const result = await this.remote.push(operation.id, operation.payload);
        if (!this.active) return ok(null);
        if (result.ok) {
          const ack = await this.update((s) => ({
            ...s,
            outbox: s.outbox.filter((o) => o.id !== operation.id),
          }));
          if (!ack.ok) return ack;
        } else {
          const nextAttemptAt = Date.now() +
            Math.min(120000, 2000 * 2 ** operation.attempts) +
            Math.floor(Math.random() * 500);
          const saved = await this.update((s) => ({
            ...s,
            outbox: s.outbox.map((o) =>
              o.id !== operation.id
                ? o
                : {
                    ...o,
                    attempts: o.attempts + 1,
                    status:
                      result.error.code === 'SERVER_FAILURE'
                        ? 'failed'
                        : 'pending',
                    nextAttemptAt,
                    error: result.error.message,
                  },
            ),
          }));
          if (!saved.ok) return saved;
          this.retryAt = saved.value.outbox.find((o) => o.status === 'pending')?.nextAttemptAt ?? null;
          return result;
        }
      }
      if (!pull || !this.active || !canReachRemote()) return ok(null);
      const [result, extra] = await Promise.all([this.remote.pull(), this.remote.features()]);
      if (!this.active) return ok(null);
      if (!result.ok) return result;
      if (!isSocialSnapshot(result.value)) return err(incompatible());
      const snapshot = result.value;
      const features = extra.ok && extra.value !== undefined ? parseFeatures(extra.value) : undefined;
      const merged = await this.update((s) =>
        mergeSnapshot(noteGaps(s, snapshot.messages), snapshot, new Date().toISOString(), features ?? {}),
      );
      if (!merged.ok) return merged;
      if (features === null) return err(incompatible());
      return extra.ok ? ok(null) : extra;
    } catch {
      return err(
        new CacheFailure(
          'No se pudo actualizar. Tu trabajo local se conserva.',
        ),
      );
    } finally {
      this.syncing = false;
    }
  }
}
export function createSocialRepository(
  ownerId: string,
  changed: (state: LocalSocialState) => void,
  paged: (conversationId: string, page: HistoryPage | null) => void,
): SocialRepository {
  const demo = ownerId === 'demo-v1';
  const seed: LocalSocialState = demo
    ? demoState()
    : { ...emptySocialState(ownerId), lastRead: { '*': new Date().toISOString() } };
  const repository: SocialRepository = new SocialRepository(
    openSocialStore(ownerId, seed, (state) => repository.publish(state)),
    demo,
    demo ? null : remoteFor(ownerId),
    changed,
    paged,
  );
  return repository;
}
