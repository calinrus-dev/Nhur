/** Why something is not for everyone. Explicit sexual content is not one of them: Nhur does not allow it. */
export const sensitiveReasons = ["violence", "gore", "horror", "distress", "substances", "language", "suggestive", "flashing", "spoiler"] as const;
export type SensitiveReason = (typeof sensitiveReasons)[number];
/** Who something is for. Missing means everyone. */
export interface ContentRating {
  /** 0 has no minimum age and only covers the picture or the text, as with a spoiler. */
  age: 0 | 16 | 18;
  reasons: SensitiveReason[];
  /** The team set it, so its author can make it stricter but not milder. Only the server and the domain write this. */
  team?: true;
}
/** What a report is about. The urgent ones also reach the operators of the installation. */
export const reportCategories = ["minor_risk", "self_harm", "threat", "illegal", "harassment", "hate", "sexual", "impersonation", "spam", "rules", "other"] as const;
export type ReportCategory = (typeof reportCategories)[number];

// ── Age ─────────────────────────────────────────────────────────────────────
/** What the birth date says. `unknown` is never treated as an adult. */
export type AgeBand = "under16" | "teen" | "adult" | "unknown";
/** How an age was checked. `demo` only exists in the local demonstration. */
export const ageMethods = ["eu_wallet", "provider", "system", "demo"] as const;
export type AgeMethod = (typeof ageMethods)[number];
/** All that is kept of a check: neither the document nor the date that it showed. */
export interface AgeProof { threshold: 16 | 18; method: AgeMethod; at: string }
/** Only its own account receives it. Neither other people nor the teams ever see any part of it. */
export interface AgeRecord {
  /** `YYYY-MM-DD`. Missing when the account was refused, because then it is not kept. */
  birthDate?: string;
  declaredAt: string;
  /** Below the minimum age: the account cannot be used, and answering again does not change it. */
  refused?: true;
  /** Date that waits for a person to look at it. The previous one counts meanwhile. */
  correction?: { birthDate: string; at: string };
  proof?: AgeProof;
}
/** What to do with each reason. It stays on the device. */
export type SensitiveChoice = "show" | "cover" | "hide";
export type SensitiveChoices = Partial<Record<SensitiveReason, SensitiveChoice>>;

// ── Operations ──────────────────────────────────────────────────────────────
export type RatedKind = "entry" | "wiki" | "mask" | "message";
/** Report of this account about something that is neither a person, a message nor an Entry. */
export interface CareReport {
  id: string;
  target: { kind: "wiki" | "space"; id: string };
  category: ReportCategory;
  reason: string;
  createdAt: string;
}
/** Operations of this area. Their JSON is what `nhur_apply_operation` receives. */
export type SafetyMutation =
  // The account itself, once: with a date already saved it fails. The server works out the age with its own clock. Under 14 it
  // keeps `refused` without the date and suspends the account.
  | { type: "age_declare"; birthDate: string; at: string }
  // The account itself, with a date already saved or refused, and no other correction waiting. It changes nothing until an operator accepts it.
  | { type: "age_correct"; birthDate: string; at: string }
  // Only for the demonstration: the server always rejects it. A real proof is written by the callback of the verifier.
  | { type: "age_prove"; proof: AgeProof }
  // Its author, or the team with more rank: `hide_entries` for an Entry, `review_entries` for the wiki, `hide_profiles` for a
  // Mask and `delete_messages` for a message. The server sets `team` itself and rejects an author who goes below it.
  // Null leaves it for everyone. With a message, it also empties the preview of the answers that quote it.
  | { type: "content_rate"; target: { kind: RatedKind; id: string }; rating: ContentRating | null; at: string }
  // Whoever can see it and is not its author. The page goes to whoever reviews the wiki; a Space, to `report_operators`.
  // The urgent categories always reach `report_operators` too.
  | { type: "care_report"; report: CareReport };
/** Rows this area adds to `SocialState`. */
export interface SafetyCollections {
  /** Only the ones this account sent. */
  careReports?: CareReport[];
}
