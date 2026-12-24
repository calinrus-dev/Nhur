import type { ReportCategory } from "../safety/types";
import type { SocialMessage } from "../social/model";

// Every row has an `id`, so the stores can keep them like any other collection.

// ── Rules ───────────────────────────────────────────────────────────────────
export interface CharterRule { id: string; title: string; detail: string; example?: string }
/** Rules of a Space. `SocialSpace.rules` always carries the same ones as plain text, for whoever only reads. */
export interface SpaceCharter {
  /** Same as `spaceId`. */
  id: string;
  spaceId: string;
  version: number;
  rules: CharterRule[];
  /** What the team says about the last change. */
  note: string;
  at: string;
  /** Earlier versions, newest first. */
  previous: { version: number; rules: CharterRule[]; at: string }[];
}
/** Only its account receives it. */
export interface CharterAcceptance {
  /** `spaceId:userId`. */
  id: string;
  spaceId: string;
  userId: string;
  version: number;
  at: string;
}

// ── Measures ────────────────────────────────────────────────────────────────
/** From mild to severe. `remove` only withdraws what was published. */
export const measureKinds = ["remove", "warn", "mute", "kick", "ban"] as const;
export type MeasureKind = (typeof measureKinds)[number];
export type AppealOutcome = "upheld" | "reduced" | "lifted";
export interface MeasureAppeal {
  text: string;
  at: string;
  decision?: {
    outcome: AppealOutcome;
    reply: string;
    at: string;
    /** Only for the team. */
    deciderId?: string;
    /** There was nobody else in the team, so the owner decided. Everyone who reads the decision sees it. */
    alone?: boolean;
  };
}
/** One decision of the team about one person. The team reads it whole; the person, without `actorId`, `reportId` or `before`. */
export interface MeasureCase {
  id: string;
  spaceId: string;
  targetId: string;
  targetName: string;
  /** `FILTERS_ACTOR` when an automatic filter paused the person. */
  actorId?: string;
  /** The owner decided it, so an appeal goes to the operators of the installation. */
  byOwner: boolean;
  kind: MeasureKind;
  /** Null when no rule covers it. The title is a copy: the rule may change later. */
  ruleId: string | null;
  ruleTitle: string;
  reason: string;
  at: string;
  expiresAt: string | null;
  content?: {
    kind: "message" | "entry";
    id: string;
    excerpt: string;
    /** The message as it was, to put it back. The server keeps it while it can be appealed and never sends it. */
    kept?: SocialMessage;
  };
  /** What the person had, to give it back. */
  before?: { member: boolean; staff: "admin" | "moderator" | null; roleIds: string[] };
  reportId?: string;
  /** What it was before an appeal reduced it. */
  original?: { kind: MeasureKind; expiresAt: string | null };
  lifted?: { at: string; reason: string };
  appeal?: MeasureAppeal;
}
export interface NewMeasure {
  id: string;
  spaceId: string;
  targetId: string;
  kind: MeasureKind;
  ruleId: string | null;
  reason: string;
  expiresAt: string | null;
  /** Withdraws it too. Required by `remove`. */
  content: { kind: "message" | "entry"; id: string } | null;
  /** Report that led here. It is closed as attended. */
  reportId: string | null;
  /** Withheld message that led here. It is discarded. */
  heldId: string | null;
}
/** Line of the log for the members. It names nobody and gives the day, not the hour. */
export interface LogLine {
  id: string;
  spaceId: string;
  kind: MeasureKind;
  ruleTitle: string;
  /** `YYYY-MM-DD`. */
  day: string;
  /** Days that it lasts. Null has no end, 0 is for what does not last. */
  days: number | null;
  outcome: "standing" | "reduced" | "lifted";
}

// ── Desk of the team ────────────────────────────────────────────────────────
/** Open report about an Entry. Only for whoever can hide it. */
export interface EntryReport {
  id: string;
  spaceId: string;
  entryId: string;
  reason: string;
  category?: ReportCategory;
  createdAt: string;
}
/** «Lo cojo yo». It expires by itself, so nothing stays taken by someone who left. */
export interface DeskClaim {
  /** `spaceId:item`, where `item` is the key of a `DeskItem`. */
  id: string;
  spaceId: string;
  item: string;
  userId: string;
  at: string;
}
export interface MemberNote {
  id: string;
  spaceId: string;
  /** Who it is about. Never receives it. */
  userId: string;
  authorId: string;
  body: string;
  at: string;
}

// ── Filters ─────────────────────────────────────────────────────────────────
export const filterKinds = ["words", "links", "mentions", "repetition", "newcomer_images"] as const;
export type FilterKind = (typeof filterKinds)[number];
/** From mild to severe: tell the team, withhold until someone looks, or withhold and pause the person ten minutes. */
export const filterActions = ["flag", "hold", "pause"] as const;
export type FilterAction = (typeof filterActions)[number];
export interface SpaceFilter {
  kind: FilterKind;
  on: boolean;
  action: FilterAction;
  /** `words`: what it looks for. `links`: the domains that may pass. */
  list: string[];
  /** Mentions in one message, equal messages in ten minutes, or hours since joining. */
  limit: number;
}
/** Only for the team: whoever knows the list knows how to avoid it. */
export interface SpaceFilters {
  /** Same as `spaceId`. */
  id: string;
  spaceId: string;
  filters: SpaceFilter[];
}
/** Message that a filter withheld or pointed out. Its author receives it without `reasons`. */
export interface HeldMessage {
  id: string;
  spaceId: string;
  message: SocialMessage;
  action: FilterAction;
  reasons: { kind: FilterKind; found: string }[];
  at: string;
}

// ── Votes ───────────────────────────────────────────────────────────────────
export type ProposalChange =
  | { kind: "rule"; rule: CharterRule; replaces: string | null }
  | { kind: "channel"; channelId: string; name: string; description: string }
  | { kind: "role"; roleId: string; userId: string }
  | { kind: "other" };
export interface Proposal {
  id: string;
  spaceId: string;
  authorId: string;
  authorName: string;
  title: string;
  detail: string;
  /** With a change to apply, the first option is the one that applies it. */
  options: string[];
  change: ProposalChange;
  createdAt: string;
  closesAt: string;
  /** Least number of people that have to vote. */
  quorum: number;
  /** Fixed when it opens: changing the settings does not change a vote under way. */
  binding: boolean;
  /** Votes of each option. Who voted what is never sent. */
  tally: number[];
  withdrawnAt?: string;
  result?: { winner: number | null; reason: "decided" | "tie" | "quorum"; at: string; appliedAt?: string };
}
export type NewProposal = Pick<Proposal, "id" | "spaceId" | "title" | "detail" | "options" | "change" | "closesAt" | "quorum">;
/** Only its account receives it. */
export interface ProposalBallot {
  /** `proposalId:userId`. */
  id: string;
  proposalId: string;
  userId: string;
  option: number;
  at: string;
}

// ── Space ───────────────────────────────────────────────────────────────────
export interface GovernanceSettings {
  /** Who reads the log of measures. */
  log: "members" | "team";
  votes: {
    on: boolean;
    /** What wins is applied by itself. Otherwise it is advice for the team. */
    binding: boolean;
    /** Besides the team: these roles, or anyone from this level. Null leaves the level out. */
    roleIds: string[];
    level: number | null;
  };
}
export interface SpaceGovernance extends GovernanceSettings {
  /** Same as `spaceId`. */
  id: string;
  spaceId: string;
}
/** Only for the two people. */
export interface OwnershipOffer { id: string; spaceId: string; fromId: string; toId: string; at: string; expiresAt: string }
/** Who inherits the Space if the owner deletes the account, in order. Only for the owner and those people. */
export interface SpaceSuccession {
  /** Same as `spaceId`. */
  id: string;
  spaceId: string;
  heirIds: string[];
  at: string;
}
/** The Space closes. It can be read until `erasesAt`, and the owner can undo it until then. For every member. */
export interface SpaceClosure {
  /** Same as `spaceId`. */
  id: string;
  spaceId: string;
  at: string;
  erasesAt: string;
}

/** Operations of this area. Their JSON is what `nhur_apply_operation` receives. */
export type GovernanceMutation =
  // `manage_space`. The server also writes `spaces.rules` with `ruleLine`, adds one to the version and keeps ten earlier ones.
  // `version` is the one the edit started from: another one fails with NH409.
  | { type: "charter_save"; spaceId: string; version: number; rules: CharterRule[]; note: string; at: string }
  // Anyone who can see the Space and is not banned. Only for the current version. It never blocks reading or writing.
  | { type: "charter_accept"; spaceId: string; version: number; at: string }
  // Permission of the measure (`measurePermissions`), more rank than the person and never about oneself. In one transaction:
  // sanction, withdrawal of the content, report and withheld message. Notify the person.
  | { type: "measure_apply"; measure: NewMeasure; at: string }
  // Who decided it, or someone with the permission and at least the same rank. Never the person affected. Gives everything back.
  | { type: "measure_lift"; caseId: string; reason: string; at: string }
  // The person affected, once per measure and within 30 days. If the owner acted, it goes to `report_operators`.
  | { type: "appeal_send"; caseId: string; text: string; at: string }
  // `canDecideAppeal`: someone else from the team, never who acted nor the person. The server fills in `alone`.
  // `reduced` goes only with that outcome and has to be milder than the measure. `lifted` gives everything back.
  | { type: "appeal_decide"; caseId: string; outcome: AppealOutcome; reply: string; reduced: { kind: MeasureKind; expiresAt: string | null } | null; at: string }
  // Whoever can see that item of the desk. Fails if someone else holds it for less than 30 minutes; `on: false`, only one's own.
  | { type: "desk_claim"; spaceId: string; item: string; on: boolean; at: string }
  // `hide_entries` and more rank than the author. Closes every open report about the same Entry without touching it.
  | { type: "entry_report_dismiss"; reportId: string; note: string; at: string }
  // `review_entries`, only for a pending Entry and never one's own. Rejecting needs a reason, which the author reads.
  | { type: "entry_review"; entryId: string; approve: boolean; reason: string; at: string }
  // `delete_messages` and more rank than the author. Approving publishes the message with its original date.
  | { type: "held_review"; heldId: string; approve: boolean; at: string }
  // `mute_members`, `kick_members` or `ban_members`, and more rank than the person. Never sent to that person.
  | { type: "note_save"; note: Pick<MemberNote, "id" | "spaceId" | "userId" | "body">; at: string }
  // Who wrote it, or `manage_space`; always with more rank than the person.
  | { type: "note_remove"; noteId: string }
  // `manage_space`. The server runs `evaluateFilters` on each message of someone outside the team, before publishing it.
  | { type: "filters_save"; spaceId: string; filters: SpaceFilter[] }
  // `manage_space`; `binding` is only for the owner.
  | { type: "governance_save"; spaceId: string; settings: GovernanceSettings }
  // `canPropose`: team, chosen roles or level. One open per person and ten per Space. The server fixes `binding` and an empty tally.
  | { type: "proposal_open"; proposal: NewProposal; at: string }
  // Members who joined before it opened and are not silenced. One vote each, which can change until it closes.
  | { type: "proposal_vote"; proposalId: string; option: number; at: string }
  // Its author or `manage_space`, before it closes.
  | { type: "proposal_withdraw"; proposalId: string; at: string }
  // Any member once the time is over; a scheduled job does it anyway. Counts, and applies the change if it was binding.
  | { type: "proposal_close"; proposalId: string; at: string }
  // The permission of that change. Only when the first option won and nobody applied it yet.
  | { type: "proposal_apply"; proposalId: string; at: string }
  // Owner, towards a member without active measures. One open per Space; it lasts 14 days.
  | { type: "ownership_offer"; id: string; spaceId: string; userId: string; at: string }
  // Only who receives it. Accepting makes them owner and leaves the previous one in administration.
  | { type: "ownership_answer"; offerId: string; accept: boolean; at: string }
  // Only the owner who sent it.
  | { type: "ownership_cancel"; offerId: string }
  // Owner. Up to five members, in order. Deleting the account hands the Space to the first one who is still there.
  | { type: "succession_save"; spaceId: string; heirIds: string[]; at: string }
  // Someone named there who does not want it.
  | { type: "succession_decline"; spaceId: string }
  // Owner. Read only for 30 days and then erased; `on: false` undoes it. If the owner deletes the account meanwhile, the
  // installation answers for it. Deleting an account fails while one of its Spaces has neither heir nor closure.
  | { type: "space_close"; spaceId: string; on: boolean; at: string };

/** Rows this area adds to `SocialState`. */
export interface GovernanceCollections {
  charters?: SpaceCharter[];
  charterAcceptances?: CharterAcceptance[];
  /** Whole for the team; for everyone else, only their own. */
  measureCases?: MeasureCase[];
  /** Everyone else's, for members of a Space that shows its log. */
  measureLog?: LogLine[];
  entryReports?: EntryReport[];
  deskClaims?: DeskClaim[];
  memberNotes?: MemberNote[];
  spaceFilters?: SpaceFilters[];
  heldMessages?: HeldMessage[];
  proposals?: Proposal[];
  proposalBallots?: ProposalBallot[];
  spaceGovernance?: SpaceGovernance[];
  ownershipOffers?: OwnershipOffer[];
  successions?: SpaceSuccession[];
  closures?: SpaceClosure[];
  /** Only for whoever attends the appeals against owners: one row with the id of that account. */
  installationOperators?: { id: string }[];
}
