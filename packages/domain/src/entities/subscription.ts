/** Free is the default account state; Glow and Glow Up are the two paid plans. */
export enum SubscriptionPlan {
  Free = 'free',
  Glow = 'glow',
  GlowUp = 'glow_up',
}

export type PaidSubscriptionPlan = SubscriptionPlan.Glow | SubscriptionPlan.GlowUp;

// Billing and verified entitlements will be separate backend-backed contracts.
// Neither this enum nor a local UI selection grants privileges.
