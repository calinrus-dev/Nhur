import type { FeatureHandlers } from "../social/features";
import { acceptCharter, saveCharter } from "./charter";
import { claimDeskItem, dismissEntryReport, removeNote, reviewHeld, reviewPendingEntry, saveNote } from "./desk";
import { saveFilters } from "./filters";
import { applyMeasure, decideAppeal, liftMeasure, sendAppeal } from "./measures";
import { answerOwnership, cancelOwnership, closeSpace, declineSuccession, offerOwnership, saveSuccession } from "./ownership";
import type { GovernanceMutation } from "./types";
import { applyProposal, castBallot, closeProposal, openProposal, saveGovernance, withdrawProposal } from "./votes";

export * from "./types";
export { charterChanges, charterError, charterLimits, charterOf, pendingCharter, ruleLine, type CharterChanges } from "./charter";
export { canReadFile, canLift, canMeasure, canDecideAppeal, canWithdraw, affectedView, appealError, appealReviewers, appealRoute, APPEAL_DAYS, availableMeasures, FILTERS_ACTOR, findMeasure, isMilder, isOperator, isStanding, isSteward, measuresOf, MUTE_DAYS, publicLog, recommendMeasure, urgentCategories, type Recommendation } from "./measures";
export { CLAIM_MINUTES, claimOf, deskItems, NOTE_LIMIT, type DeskItem, type Urgency } from "./desk";
export { defaultFilters, editFiltered, evaluateFilters, filterLimits, filterOutcome, filterSample, filtersOf, PAUSE_MINUTES, publishFiltered, wordPacks, type FilterMatch, type FilterSample } from "./filters";
export { bindingQuorum, canApplyProposal, canPropose, canReadLog, defaultGovernance, governanceOf, isOpen as isProposalOpen, proposalLimits, resultOf, turnout, voteError, willBind } from "./votes";
export { CLOSURE_DAYS, handOver, HEIRS, heirCandidates, heirOf, homelessSpaces, OFFER_DAYS, openOffer } from "./ownership";
export { powerGroups, powerPresets, powerPresetOf, type PowerGroup } from "./powers";

export const governanceHandlers: FeatureHandlers<GovernanceMutation> = {
  charter_save: saveCharter,
  charter_accept: acceptCharter,
  measure_apply: applyMeasure,
  measure_lift: liftMeasure,
  appeal_send: sendAppeal,
  appeal_decide: decideAppeal,
  desk_claim: claimDeskItem,
  entry_report_dismiss: dismissEntryReport,
  entry_review: reviewPendingEntry,
  held_review: reviewHeld,
  note_save: saveNote,
  note_remove: removeNote,
  filters_save: saveFilters,
  governance_save: saveGovernance,
  proposal_open: openProposal,
  proposal_vote: castBallot,
  proposal_withdraw: withdrawProposal,
  proposal_close: closeProposal,
  proposal_apply: applyProposal,
  ownership_offer: offerOwnership,
  ownership_answer: answerOwnership,
  ownership_cancel: cancelOwnership,
  succession_save: saveSuccession,
  succession_decline: declineSuccession,
  space_close: closeSpace,
};
