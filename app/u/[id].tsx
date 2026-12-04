import { useState } from 'react';
import { Redirect, router, useLocalSearchParams, type Href } from 'expo-router';
import { setPendingLink } from '@/src/features/profile/pendingProfileLink';
import { useAuthStore } from '@/src/store/authStore';

/** Target of shared profile links: https://www.cobilds.com/u/:id and
 *  connexbuild://u/:id. */
export default function SharedProfileLinkRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const accessToken = useAuthStore((s) => s.accessToken);

  // Decided once, so a later re-render can't change where we're going.
  const [target] = useState<Href>(() => {
    if (!id) return '/';
    // App already open with screens behind this one: go straight there.
    if (accessToken && router.canGoBack()) {
      return `/public-profile/${encodeURIComponent(id)}` as Href;
    }
    // Otherwise the tabs open the profile on top of themselves, after
    // login if needed, so Back has somewhere to go.
    setPendingLink(`/public-profile/${encodeURIComponent(id)}`);
    return accessToken ? '/(tabs)/feed' : '/';
  });

  return <Redirect href={target} />;
}
