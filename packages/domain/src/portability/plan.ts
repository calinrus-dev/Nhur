import { err, ok, type Failure, type Result } from "@nhur/core";
import { applyMutation, type SocialMutation, type SocialState } from "../social/model";
import type { TransferPlan, TransferStep } from "./types";

/** A step that was applied just before the cut must not be applied twice. */
export function stepApplied(state: SocialState, mutation: SocialMutation): boolean {
  switch (mutation.type) {
    case "create_space": return state.spaces.some((space) => space.id === mutation.space.id);
    case "create_channel": return state.channels.some((channel) => channel.id === mutation.channel.id);
    case "channel_forward": return !!state.channelForwards?.some((row) => row.channelId === mutation.forward.channelId && row.toSpaceId === mutation.forward.toSpaceId);
    case "channel_archive": return state.channels.some((channel) => channel.id === mutation.channelId && !!channel.archivedAt === mutation.archived);
    default: return false;
  }
}
/** Runs the whole plan on a copy. What would fail leaves the plan before anyone sees it, unless it creates the place itself. */
export function rehearse(state: SocialState, steps: readonly TransferStep[]): Result<{ steps: TransferStep[]; failed: { label: string; reason: string }[] }, Failure> {
  const kept: TransferStep[] = [], failed: { label: string; reason: string }[] = [];
  let next = state;
  for (const step of steps) {
    if ("drafts" in step) {
      kept.push(step);
      continue;
    }
    const result = applyMutation(next, step.mutation);
    if (result.ok) {
      next = result.value;
      kept.push(step);
    } else if (step.mutation.type === "create_space" || step.mutation.type === "channel_forward") return err(result.error);
    else failed.push({ label: step.label, reason: result.error.message });
  }
  return ok({ steps: kept, failed });
}
/** Steps already applied of the import or move under way. */
export const transferDone = (state: SocialState) => state.transferMarks?.find((mark) => mark.planId === state.transfers?.[0]?.id)?.done ?? 0;
export const markTransfer = (state: SocialState, done: number): SocialState => ({ ...state, transferMarks: (state.transfers ?? []).map((plan) => ({ planId: plan.id, done })) });
export const startTransfer = (state: SocialState, plan: TransferPlan): SocialState => markTransfer({ ...state, transfers: [plan] }, 0);
export const endTransfer = (state: SocialState): SocialState => ({ ...state, transfers: [], transferMarks: [] });
/** Drafts of a step go in and count as done in the same change. */
export function keepDrafts(state: SocialState, step: Extract<TransferStep, { drafts: unknown }>, index: number): SocialState {
  const known = new Set(state.drafts.map((draft) => draft.id));
  return markTransfer({ ...state, drafts: [...state.drafts, ...step.drafts.filter((draft) => !known.has(draft.id))] }, index + 1);
}
