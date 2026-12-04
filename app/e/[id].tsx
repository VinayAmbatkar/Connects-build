import { useState } from 'react';
import { Redirect, router, useLocalSearchParams, type Href } from 'expo-router';
import { setPendingLink } from '@/src/features/profile/pendingProfileLink';
import { useAuthStore } from '@/src/store/authStore';

/** Target of shared post links: https://www.cobilds.com/e/:id and
 *  connexbuild://e/:id. Works like shared profile links (app/u/[id]). */
export default function SharedPostLinkRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const accessToken = useAuthStore((s) => s.accessToken);

  const [target] = useState<Href>(() => {
    if (!id) return '/';
    const post = `/event/${encodeURIComponent(id)}`;
    if (accessToken && router.canGoBack()) return post as Href;
    // Opened by the tabs, after login if needed, so Back has somewhere to go.
    setPendingLink(post);
    return accessToken ? '/(tabs)/feed' : '/';
  });

  return <Redirect href={target} />;
}
