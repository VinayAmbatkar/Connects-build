import type { Href } from 'expo-router';

/**
 * The Plans & billing screen, with the plan behind a locked feature
 * highlighted. `target` is a plan ('VERIFIED' | 'PREMIUM') or a feature key
 * (the screen looks up which plan unlocks it).
 */
export function plansHref(target?: string): Href {
  return (target ? `/premium?highlight=${encodeURIComponent(target)}` : '/premium') as Href;
}
