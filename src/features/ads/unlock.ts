import { unlockFeature } from '@/src/features/billing/unlockFeature';

/** "Unlock advertising" -- see unlockFeature. */
export function unlockAds() {
  return unlockFeature('advertisement');
}
