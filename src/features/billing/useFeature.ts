import { useQuery } from '@tanstack/react-query';
import { billingApi, type BillingTier } from '@/src/api/billing';

/**
 * Which plan unlocks each gated feature -- mirrors the launch matrix in
 * Backend-tech internal/billing/catalog.go (seedMatrix). Only a fallback
 * for older backends: /billing/me's offered_features carries the real,
 * admin-edited answer per role.
 */
const REQUIRED_TIER: Record<string, 'verified' | 'premium'> = {
  search: 'verified',
  connect: 'verified',
  message: 'verified',
  full_profile: 'verified',
  project_upload: 'verified',
  group_chat: 'premium',
  message_attachments: 'premium',
  visibility_check: 'premium',
  profile_views: 'premium',
  advertisement: 'verified',
};

/** Gated even while billing enforcement is switched off (backend:
 *  billing.AlwaysEnforced). Everything else is free for all until it's on. */
const ALWAYS_ENFORCED = new Set(['message_attachments', 'group_chat']);

export type FeatureState = {
  /** The viewer may use it right now. True while unknown, so nothing flashes a lock. */
  enabled: boolean;
  /** The viewer's plan includes it (ignores the enforcement switch). */
  inPlan: boolean;
  /** Some plan this role can get includes it (admin feature matrix). False:
   *  hide the control entirely rather than show a lock -- e.g. Premium-only
   *  features for consumers, who can't buy Premium. True while unknown. */
  offered: boolean;
  /** /billing/me has answered. */
  known: boolean;
  /** Set when locked: the plan that unlocks it (drives the badge colour). */
  lockedTier: 'verified' | 'premium' | null;
};

function tierName(tier: BillingTier | undefined): 'verified' | 'premium' | null {
  if (tier === 'VERIFIED') return 'verified';
  if (tier === 'PREMIUM') return 'premium';
  return null;
}

/** The viewer's access to one plan feature, from the shared billing query. */
export function useFeature(key: string): FeatureState {
  const { data } = useQuery({ queryKey: ['billing-me'], queryFn: billingApi.me, staleTime: 60_000 });
  if (!data) return { enabled: true, inPlan: false, offered: true, known: false, lockedTier: null };
  const f = data.features.find((x) => x.key === key);
  const inPlan = !!f && f.enabled && (f.kind !== 'LIMIT' || f.limit > 0);
  // /billing/me reports the plan matrix; with enforcement off the backend
  // still lets everyone use all but the always-enforced features.
  const enabled = inPlan || (!data.enforced && !ALWAYS_ENFORCED.has(key));
  const offered = data.offered_features ? key in data.offered_features : true;
  const lockedTier = inPlan
    ? null
    : tierName(data.offered_features?.[key]) ?? REQUIRED_TIER[key] ?? 'premium';
  return { enabled, inPlan, offered, known: true, lockedTier: enabled ? null : lockedTier };
}
