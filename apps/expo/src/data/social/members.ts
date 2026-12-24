import { useEffect, useRef, useState } from 'react';
import { err, NetworkFailure, ok, ServerFailure, type Failure, type Result } from '@nhur/core';
import type { SpaceProfile } from '@nhur/domain';
import { supabase } from '@/auth/supabase.client';
import { useSocialActions, useSocialStatus, useSocialStore } from '@/features/social/social-context';
import { parseFeatures, type RemoteChange } from './remote-change';

export interface MemberPage { members: SpaceProfile[]; hasMore: boolean }
const PAGE = 100;

/** Members of a Space by account id, after `after`. */
export async function loadMemberPage(ownerId: string, spaceId: string, after: string | null): Promise<Result<MemberPage, Failure>> {
  try {
    const { data: { session } } = await supabase.auth.getSession();
    if (session?.user.id !== ownerId) return err(new ServerFailure('La sesión ha cambiado. Vuelve a entrar.'));
    const { data, error } = await supabase
      .rpc('nhur_space_members', { space_key: spaceId, after_id: after, page_size: PAGE })
      .setHeader('Authorization', 'Bearer ' + session.access_token);
    if (error) return err(new ServerFailure('No se ha podido cargar la lista completa de miembros.'));
    const members = parseFeatures({ spaceProfiles: data?.members })?.spaceProfiles;
    return members && typeof data.hasMore === 'boolean'
      ? ok({ members, hasMore: data.hasMore })
      : err(new ServerFailure('El servidor devolvió una lista de miembros incompatible.'));
  } catch {
    return err(new NetworkFailure('Sin conexión. Se muestran los miembros que ya conocías.'));
  }
}

/** A page covers every account from `after` to its last one, so whoever is stored in between and missing has left. */
export function memberPageChange(stored: SpaceProfile[], spaceId: string, after: string | null, { members, hasMore }: MemberPage): RemoteChange {
  const listed = new Set(members.map((member) => member.userId));
  const last = members.at(-1)?.userId;
  const gone = stored.filter(({ userId, spaceId: place }) =>
    place === spaceId && !listed.has(userId) && (!after || userId > after) && (!hasMore || (!!last && userId < last)));
  return { upsert: { spaceProfiles: members }, remove: { spaceProfiles: gone.map(({ userId }) => `${spaceId}:${userId}`) } };
}

/** Brings the whole list of members, page by page, into the local copy. Without an account there is nothing to bring. */
export function useMemberPages(spaceId: string, member: boolean) {
  const store = useSocialStore(), { applyRemote } = useSocialActions(), { demo, ready, online } = useSocialStatus();
  const active = ready && online && !demo && member;
  const [page, setPage] = useState<{ after: string | null; hasMore: boolean; error: string | null }>({ after: null, hasMore: true, error: null });
  const [loading, setLoading] = useState(false);
  const busy = useRef(false);
  const load = async () => {
    if (!active || busy.current || !page.hasMore) return;
    busy.current = true;
    setLoading(true);
    const result = await loadMemberPage(store.getState().ownerId, spaceId, page.after);
    if (result.ok) await applyRemote(memberPageChange(store.getState().spaceProfiles ?? [], spaceId, page.after, result.value));
    setPage(result.ok
      ? { after: result.value.members.at(-1)?.userId ?? page.after, hasMore: result.value.hasMore, error: null }
      : { ...page, error: result.error.message });
    busy.current = false;
    setLoading(false);
  };
  const first = useRef(load);
  useEffect(() => {
    first.current = load;
  });
  useEffect(() => {
    if (active) void first.current();
  }, [active]);
  return { hasMore: active && page.hasMore, loading, error: page.error, loadMore: () => void load() };
}
