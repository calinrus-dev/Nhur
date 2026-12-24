import { err, ok, NetworkFailure, ServerFailure, type Failure, type Result } from "@nhur/core";
import { supabase } from "@/auth/supabase.client";

export type InvitationSummary = {
  id: string;
  createdAt: string;
  expiresAt: string;
  uses: number;
  maxUses: number;
};
export type IssuedInvitation = { id: string; code: string };

const tokenFormat = /^[a-f0-9]{64}$/;
const uuid = (value: unknown): value is string =>
  typeof value === "string" && /^[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12}$/i.test(value);
const record = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === "object";
const date = (value: unknown): boolean =>
  typeof value === "string" && Number.isFinite(Date.parse(value));
const invalid = () => err(new ServerFailure("El servidor devolvió una invitación incompatible."));

function isSummary(value: unknown): value is InvitationSummary {
  return record(value) && uuid(value.id) && date(value.createdAt) && date(value.expiresAt) &&
    typeof value.uses === "number" && Number.isInteger(value.uses) &&
    typeof value.maxUses === "number" && [1, 5, 25].includes(value.maxUses) &&
    value.uses >= 0 && value.uses <= value.maxUses;
}

async function call(owner: string, rpc: string, args: Record<string, string | number>): Promise<Result<unknown, Failure>> {
  try {
    const { data: { session }, error: sessionError } = await supabase.auth.getSession();
    if (sessionError || session?.user.id !== owner)
      return err(new ServerFailure("La sesión ha cambiado. Vuelve a entrar."));
    const { data, error } = await supabase.rpc(rpc, args).setHeader("Authorization", "Bearer " + session.access_token);
    if (!error) return ok(data);
    if (error.code === "NH404") return err(new ServerFailure("El código de invitación no está disponible."));
    if (error.code === "NH429") return err(new ServerFailure("Este Entorno tiene 20 invitaciones activas. Revoca una para crear otra."));
    if (error.code === "42501") return err(new ServerFailure("Solo la cuenta propietaria puede gestionar las invitaciones de este Entorno."));
    return err(new ServerFailure("No se pudo confirmar la operación. Comprueba la conexión y actualiza las invitaciones."));
  } catch {
    return err(new NetworkFailure("Se necesita conexión para gestionar las invitaciones."));
  }
}

export async function issueInvitation(owner: string, spaceId: string, hours: number, uses: number): Promise<Result<IssuedInvitation, Failure>> {
  const result = await call(owner, "nhur_issue_invitation", { space_key: spaceId, lifetime_hours: hours, use_limit: uses });
  if (!result.ok) return result;
  const value = result.value;
  return record(value) && uuid(value.id) && typeof value.code === "string" && tokenFormat.test(value.code)
    ? ok({ id: value.id, code: value.code }) : invalid();
}

export async function listInvitations(owner: string, spaceId: string): Promise<Result<InvitationSummary[], Failure>> {
  const result = await call(owner, "nhur_list_invitations", { space_key: spaceId });
  if (!result.ok) return result;
  return Array.isArray(result.value) && result.value.length <= 20 && result.value.every(isSummary)
    ? ok(result.value) : invalid();
}

export async function revokeInvitation(owner: string, spaceId: string, id: string) {
  return call(owner, "nhur_revoke_invitation", { space_key: spaceId, invitation_id: id });
}

export async function redeemSpaceCode(owner: string, input: string): Promise<Result<string, Failure>> {
  const code = input.trim().toLowerCase();
  if (!tokenFormat.test(code)) return err(new ServerFailure("Pega el código completo de 64 caracteres."));
  const result = await call(owner, "nhur_redeem_invitation", { invite_code: code });
  if (!result.ok) return result;
  return typeof result.value === "string" && result.value.length > 0 && result.value.length <= 128
    ? ok(result.value) : invalid();
}
