import { err, NetworkFailure, ok, ServerFailure, type Failure, type Result } from '@nhur/core';
import type { AccountArchivePage, SocialConversation, SocialMessage, SocialState } from '@nhur/domain';
import { supabase } from '@/auth/supabase.client';
import { applyRemoteChange, validRemoteChange, type RemoteChange } from './remote-change';

/** What the account wrote, and its directs and groups with the other side. The files go apart, when the copy names them. */
const sections = ['entries', 'comments', 'masks', 'wikiPages', 'conversations', 'messages'] as const;
type Section = (typeof sections)[number];
const PAGE = 200, WAIT_MS = 5_000, WAITS = 24;
const incompatible = 'El servidor devolvió una copia incompatible.';

const changeOf = (section: Section, rows: unknown[]): RemoteChange => {
  if (section === 'messages') return { messages: rows as SocialMessage[] };
  // Directs are not stored as conversations: from them, only the name of the other person is new.
  if (section === 'conversations') return { upsert: { conversations: (rows as SocialConversation[]).filter(({ id }) => !id.startsWith('dm:')) } };
  return { upsert: { [section]: rows } };
};
function meetPeople(state: SocialState, rows: SocialConversation[]): SocialState {
  const known = new Set(state.directContacts?.map((contact) => contact.userId));
  const met = rows.filter(({ id }) => id.startsWith('dm:') && !known.has(id.slice(3)))
    .map(({ id, name }) => ({ userId: id.slice(3), name, canSend: false, hasHistory: true }));
  return met.length ? { ...state, directContacts: [...(state.directContacts ?? []), ...met] } : state;
}

/**
 * The state with everything that the account has on the server, which this device may have never received. It is only for
 * making the copy: nothing of it is stored.
 */
export async function wholeAccount(state: SocialState, onSection: (section: Section) => void, signal: AbortSignal): Promise<Result<SocialState, Failure>> {
  let whole = state;
  try {
    for (const section of sections) {
      onSection(section);
      let after: string | null = null, waits = 0;
      do {
        const { data: { session } } = await supabase.auth.getSession();
        if (session?.user.id !== state.ownerId) return err(new ServerFailure('La sesión ha cambiado. Vuelve a entrar.'));
        const { data, error }: { data: AccountArchivePage<unknown> | null; error: { code: string } | null } = await supabase
          .rpc('nhur_account_archive', { section, after_id: after, page_size: PAGE })
          .setHeader('Authorization', 'Bearer ' + session.access_token);
        if (signal.aborted) return err(new NetworkFailure('Copia cancelada.'));
        // Too fast in the middle of a long one: the server asks to wait a little. At the start it is the limit of copies.
        if (error?.code === 'PT429' && after && waits++ < WAITS) {
          await new Promise((next) => setTimeout(next, WAIT_MS));
          continue;
        }
        if (error?.code === 'PT429') return err(new ServerFailure('Ya has hecho varias copias en la última hora. Prueba un poco más tarde.'));
        if (error) return err(new NetworkFailure('No se ha podido pedir tu copia. Comprueba la conexión y vuelve a probar.'));
        if (!data || !Array.isArray(data.rows)) return err(new ServerFailure(incompatible));
        const change = changeOf(section, data.rows);
        if (!validRemoteChange(change)) return err(new ServerFailure(incompatible));
        whole = applyRemoteChange(section === 'conversations' ? meetPeople(whole, data.rows as SocialConversation[]) : whole, change);
        after = data.next;
      } while (after);
    }
  } catch {
    return err(new NetworkFailure('Sin conexión. Para guardar tu cuenta entera hace falta estar en línea.'));
  }
  return ok(whole);
}
