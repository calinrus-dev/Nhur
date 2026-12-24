import { ok, type Failure, type Result } from "@nhur/core";
import { channelHandlers } from "../channels/handlers";
import { levelFor } from "../identity/member-view";
import type { RolePermission, SocialSpace, SocialState } from "../social/model";
import { hasSpacePermission, membershipRestriction } from "../social/roles";
import { charterError, charterOf, writeCharter } from "./charter";
import { isSteward } from "./measures";
import { DAY, fits, HOUR, no, put, spaceOf, type Op } from "./shared";
import type { GovernanceSettings, Proposal, ProposalChange } from "./types";

export const proposalLimits = { title: 100, detail: 1000, option: 60, options: 6, days: 14, quorum: 1000, open: 10 } as const;
export const defaultGovernance: GovernanceSettings = { log: "members", votes: { on: true, binding: false, roleIds: [], level: 3 } };
export const governanceOf = (state: SocialState, spaceId: string): GovernanceSettings => state.spaceGovernance?.find((item) => item.spaceId === spaceId) ?? defaultGovernance;

export function saveGovernance(state: SocialState, { spaceId, settings: { log, votes } }: Op<"governance_save">): Result<SocialState, Failure> {
  const space = spaceOf(state, spaceId);
  if (!space || !hasSpacePermission(state, space, "manage_space")) return no("Necesitas permiso para cambiar esto.");
  if (votes.binding !== governanceOf(state, spaceId).votes.binding && space.ownerId !== state.ownerId) return no("Que las votaciones obliguen lo decide la propiedad.");
  if (!["members", "team"].includes(log) || (votes.level !== null && (!Number.isSafeInteger(votes.level) || votes.level < 1 || votes.level > 20)) ||
    votes.roleIds.some((id) => !space.presentation?.roles.some((role) => role.id === id))) return no("Revisa quién puede proponer.");
  return ok({ ...state, spaceGovernance: put(state.spaceGovernance, { id: spaceId, spaceId, log, votes }) });
}
export const canReadLog = (state: SocialState, space: SocialSpace) =>
  isSteward(state, space) || (governanceOf(state, space.id).log === "members" && state.memberships.includes(space.id));

export function canPropose(state: SocialState, space: SocialSpace) {
  const { votes } = governanceOf(state, space.id);
  if (!votes.on || !state.memberships.includes(space.id) || membershipRestriction(state, space.id)) return false;
  if (isSteward(state, space) || hasSpacePermission(state, space, "manage_space")) return true;
  if (space.presentation?.roles.some((role) => votes.roleIds.includes(role.id) && role.memberIds.includes(state.ownerId))) return true;
  const reputation = state.spaceProfiles?.find((profile) => profile.spaceId === space.id && profile.userId === state.ownerId)?.reputation ?? 0;
  return votes.level !== null && levelFor(reputation) >= votes.level;
}
/** Permission that applies a change by hand. */
const changePermission: Record<Exclude<ProposalChange["kind"], "other">, RolePermission> = { rule: "manage_space", channel: "manage_channels", role: "manage_roles" };
/** A role with power over others, one that opens a Channel or one as high as the team is always confirmed by a person: a full room could vote itself in. */
const appliesAlone = (state: SocialState, space: SocialSpace, change: ProposalChange) => {
  if (change.kind !== "role") return change.kind !== "other";
  const role = space.presentation?.roles.find((item) => item.id === change.roleId);
  return !!role && !role.permissions?.length && !role.publishGlobal && (role.rank ?? 10) < 500 &&
    !state.channels.some((channel) => channel.spaceId === space.id && channel.roleAccess?.some((access) => access.roleId === role.id));
};
/** Whether the result would be applied by itself, as things are now. */
export const willBind = (state: SocialState, space: SocialSpace, change: ProposalChange) => governanceOf(state, space.id).votes.binding && appliesAlone(state, space, change);
/** Votes that one of those needs, whatever its author asks for: one in ten people and never fewer than three, unless there are not so many. */
export const bindingQuorum = ({ memberCount: people = 3 }: SocialSpace) => Math.min(proposalLimits.quorum, Math.max(1, people), Math.max(3, Math.ceil(people / 10)));

function changeError(state: SocialState, space: SocialSpace, change: ProposalChange): string | null {
  switch (change.kind) {
    case "rule": {
      const { rules } = charterOf(state, space);
      if (change.replaces !== null && !rules.some((rule) => rule.id === change.replaces)) return "Esa norma ya no existe.";
      return charterError(change.replaces === null ? [...rules, change.rule] : rules.map((rule) => (rule.id === change.replaces ? { ...change.rule, id: rule.id } : rule)));
    }
    case "channel":
      if (state.channels.some((channel) => channel.id === change.channelId)) return "Ese Canal ya existe.";
      return fits(change.name, 1, 60) && fits(change.description, 0, 240) ? null : "Ponle un nombre de hasta 60 caracteres al Canal.";
    case "role": {
      const role = space.presentation?.roles.find((item) => item.id === change.roleId);
      return !role ? "Ese rol ya no existe." : !change.userId ? "Elige a la persona." : role.memberIds.includes(change.userId) ? "Esa persona ya tiene el rol." : null;
    }
    case "other": return null;
  }
}
export const isOpen = (proposal: Proposal, now: number) => !proposal.withdrawnAt && !proposal.result && Date.parse(proposal.closesAt) > now;
export function openProposal(state: SocialState, { proposal, at }: Op<"proposal_open">): Result<SocialState, Failure> {
  const space = spaceOf(state, proposal.spaceId), now = Date.parse(at);
  if (!space || !canPropose(state, space)) return no("Aún no puedes proponer votaciones aquí.");
  if (state.proposals?.some((item) => item.id === proposal.id)) return ok(state);
  const { title, detail, options, change, quorum, closesAt } = proposal;
  if (!fits(title, 1, proposalLimits.title) || !fits(detail, 0, proposalLimits.detail)) return no("Escribe la propuesta en una frase de hasta 100 caracteres.");
  const names = options.map((option) => option.trim().toLowerCase());
  if (options.length < 2 || options.length > proposalLimits.options || options.some((option) => !fits(option, 1, proposalLimits.option)) || new Set(names).size !== names.length)
    return no("Pon entre 2 y 6 opciones distintas.");
  const length = Date.parse(closesAt) - now;
  if (!(length >= HOUR && length <= proposalLimits.days * DAY + 60_000)) return no("Una votación dura entre una hora y 14 días.");
  if (!Number.isSafeInteger(quorum) || quorum < 1 || quorum > proposalLimits.quorum) return no("Revisa la participación mínima.");
  const problem = changeError(state, space, change);
  if (problem) return no(problem);
  const open = (state.proposals ?? []).filter((item) => item.spaceId === space.id && isOpen(item, now));
  if (open.some((item) => item.authorId === state.ownerId)) return no("Ya tienes una votación abierta. Espera a que termine.");
  if (open.length >= proposalLimits.open) return no("Hay diez votaciones abiertas. Espera a que termine alguna.");
  const authorName = state.spaceProfiles?.find((profile) => profile.spaceId === space.id && profile.userId === state.ownerId)?.name || state.profile.identities[space.id] || state.profile.name;
  const binding = willBind(state, space, change);
  return ok({
    ...state,
    proposals: put(state.proposals, {
      id: proposal.id, spaceId: space.id, title: title.trim(), detail: detail.trim(), options: options.map((option) => option.trim()), change, quorum: binding ? Math.max(quorum, bindingQuorum(space)) : quorum, closesAt,
      authorId: state.ownerId, authorName, createdAt: at, binding, tally: options.map(() => 0),
    }),
  });
}

/** Why this account cannot vote, or null when it can. */
export function voteError(state: SocialState, proposal: Proposal, now: number): string | null {
  if (!isOpen(proposal, now)) return "Esta votación ya ha terminado.";
  if (!state.memberships.includes(proposal.spaceId)) return "Únete al Entorno para votar.";
  if (membershipRestriction(state, proposal.spaceId, now)) return "No puedes votar mientras dure tu medida.";
  const joinedAt = state.spaceProfiles?.find((profile) => profile.spaceId === proposal.spaceId && profile.userId === state.ownerId)?.joinedAt;
  return joinedAt && joinedAt > proposal.createdAt ? "Votan quienes ya estaban cuando se abrió." : null;
}
export function castBallot(state: SocialState, { proposalId, option, at }: Op<"proposal_vote">): Result<SocialState, Failure> {
  const proposal = state.proposals?.find((item) => item.id === proposalId);
  if (!proposal) return no("Esta votación ya no está disponible.");
  const problem = voteError(state, proposal, Date.parse(at));
  if (problem) return no(problem);
  if (!Number.isSafeInteger(option) || option < 0 || option >= proposal.options.length) return no("Elige una de las opciones.");
  const id = `${proposalId}:${state.ownerId}`, before = state.proposalBallots?.find((ballot) => ballot.id === id);
  if (before?.option === option) return ok(state);
  const tally = proposal.tally.map((votes, index) => votes + (index === option ? 1 : 0) - (index === before?.option ? 1 : 0));
  return ok({ ...state, proposals: put(state.proposals, { ...proposal, tally }), proposalBallots: put(state.proposalBallots, { id, proposalId, userId: state.ownerId, option, at }) });
}
export function withdrawProposal(state: SocialState, { proposalId, at }: Op<"proposal_withdraw">): Result<SocialState, Failure> {
  const proposal = state.proposals?.find((item) => item.id === proposalId), space = spaceOf(state, proposal?.spaceId ?? "");
  if (!proposal || !space || (proposal.authorId !== state.ownerId && !hasSpacePermission(state, space, "manage_space"))) return no("Solo puede retirarla quien la propuso o el equipo.");
  return isOpen(proposal, Date.parse(at)) ? ok({ ...state, proposals: put(state.proposals, { ...proposal, withdrawnAt: at }) }) : no("Esta votación ya ha terminado.");
}

export const turnout = (proposal: Proposal) => proposal.tally.reduce((total, votes) => total + votes, 0);
export function resultOf(proposal: Proposal): Pick<NonNullable<Proposal["result"]>, "winner" | "reason"> {
  if (turnout(proposal) < proposal.quorum) return { winner: null, reason: "quorum" };
  const most = Math.max(...proposal.tally);
  return proposal.tally.filter((votes) => votes === most).length > 1 ? { winner: null, reason: "tie" } : { winner: proposal.tally.indexOf(most), reason: "decided" };
}
/** Does what was voted. Whoever calls it has already checked that it is allowed. */
function applyChange(state: SocialState, space: SocialSpace, change: ProposalChange, at: string): Result<SocialState, Failure> {
  const problem = changeError(state, space, change);
  if (problem) return no(problem);
  switch (change.kind) {
    case "rule": {
      const { rules } = charterOf(state, space);
      const next = change.replaces === null ? [...rules, change.rule] : rules.map((rule) => (rule.id === change.replaces ? { ...change.rule, id: rule.id } : rule));
      return writeCharter(state, space, next, "Lo ha decidido una votación.", at);
    }
    case "channel":
      return ok({ ...state, channels: [...state.channels, { id: change.channelId, spaceId: space.id, name: change.name.trim(), description: change.description.trim() }] });
    case "role":
      return ok({
        ...state,
        spaces: state.spaces.map((item) => (item.id !== space.id || !item.presentation ? item : {
          ...item,
          presentation: { ...item.presentation, roles: item.presentation.roles.map((role) => (role.id === change.roleId ? { ...role, memberIds: [...role.memberIds, change.userId] } : role)) },
        })),
      });
    case "other": return ok(state);
  }
}
export function closeProposal(state: SocialState, { proposalId, at }: Op<"proposal_close">): Result<SocialState, Failure> {
  const proposal = state.proposals?.find((item) => item.id === proposalId), space = spaceOf(state, proposal?.spaceId ?? "");
  if (!proposal || !space || !state.memberships.includes(space.id)) return no("Esta votación ya no está disponible.");
  if (proposal.result || proposal.withdrawnAt) return ok(state);
  if (Date.parse(proposal.closesAt) > Date.parse(at)) return no("Todavía se puede votar.");
  const result = { ...resultOf(proposal), at };
  // Something may have changed since it opened, such as a role with new permissions: then the team decides.
  const applied = proposal.binding && result.winner === 0 && appliesAlone(state, space, proposal.change) ? applyChange(state, space, proposal.change, at) : null;
  const next = applied?.ok ? applied.value : state;
  return ok({ ...next, proposals: put(next.proposals, { ...proposal, result: { ...result, ...(applied?.ok && { appliedAt: at }) } }) });
}
/** Whether the team can apply by hand what won. */
export function canApplyProposal(state: SocialState, proposal: Proposal) {
  const space = spaceOf(state, proposal.spaceId);
  return !!space && proposal.change.kind !== "other" && proposal.result?.winner === 0 && !proposal.result.appliedAt && hasSpacePermission(state, space, changePermission[proposal.change.kind]);
}
export function applyProposal(state: SocialState, { proposalId, at }: Op<"proposal_apply">): Result<SocialState, Failure> {
  const proposal = state.proposals?.find((item) => item.id === proposalId), space = spaceOf(state, proposal?.spaceId ?? "");
  if (!proposal || !space || !canApplyProposal(state, proposal)) return no("No puedes aplicar este resultado.");
  // Rank and permissions of the role count as if it were given by hand.
  const applied = proposal.change.kind === "role"
    ? channelHandlers.role_assign(state, { type: "role_assign", spaceId: space.id, roleId: proposal.change.roleId, userId: proposal.change.userId, on: true })
    : applyChange(state, space, proposal.change, at);
  return applied.ok ? ok({ ...applied.value, proposals: put(applied.value.proposals, { ...proposal, result: { ...proposal.result!, appliedAt: at } }) }) : applied;
}
