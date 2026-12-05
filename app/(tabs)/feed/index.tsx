import { useCallback, useEffect, useMemo, useRef } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  View,
} from 'react-native';
import {
  COMPLETE_PROFILE_MESSAGE,
  COMPLETE_PROFILE_TITLE,
  ONBOARDING_EDIT_PROFILE,
  isProfileIncompleteError,
} from '@/src/features/profile/profileGate';
import { isConsumerRole } from '@/src/features/profile/profileLocks';
import { useAppTour } from '@/src/features/tour/useAppTour';
import { router, usePathname, type Href } from 'expo-router';
import { useInfiniteQuery, useQuery, useQueryClient } from '@tanstack/react-query';
import { Ionicons } from '@expo/vector-icons';
import { EmptyState, ErrorState } from '@/src/components/EmptyState';
import { DemoTourOverlay } from '@/src/features/tour/DemoTourOverlay';
import { TOUR_STEPS } from '@/src/features/tour/tourSteps';
import { ActivityPostCard } from '@/src/features/profile/ActivityPostCard';
import { eventsApi, normalizeEvent } from '@/src/api/events';
import { getErrorMessage } from '@/src/api/client';
import { feedKeys, flattenUnique, nextOffset, upsertEventAtTop } from '@/src/features/events/feedCache';
import { useSSE } from '@/src/hooks/useSSE';
import { useAuthStore } from '@/src/store/authStore';
import { colors, spacing } from '@/src/theme/tokens';
import type { EventItem } from '@/src/types/api';
import { adAfter, adsApi, trackAd, type AdCard } from '@/src/api/ads';
import { SponsoredPostCard } from '@/src/features/ads/SponsoredPostCard';

// Posts with sponsored posts interleaved (server-driven cadence, see
// adAfter and Backend-tech docs/ADVERTISEMENTS_PLAN.md).
type FeedRow = { kind: 'post'; key: string; item: EventItem } | { kind: 'ad'; key: string; ad: AdCard };

// An ad counts as seen once half of it has been on screen for a second.
const AD_VIEWABILITY = { itemVisiblePercentThreshold: 50, minimumViewTime: 1000 };

import { FeedSkeleton } from '@/src/components/Skeleton';
const PAGE_SIZE = 20;

export default function FeedScreen() {
  const myId = useAuthStore((s) => s.user?.id);
  const role = useAuthStore((s) => s.user?.role);
  // Professionals' tour lives here; consumers get theirs on Find
  // Connections (ConnectRolePickerScreen).
  // It starts the first time they reach the feed, however they got here (new
  // professionals arrive from profile setup, with no ?tour=1).
  const onFeed = usePathname() === '/feed';
  const tour = useAppTour(onFeed && !isConsumerRole(role), TOUR_STEPS.length);

  const forYouQuery = useInfiniteQuery({
    queryKey: feedKeys.feed('forYou'),
    initialPageParam: 0,
    queryFn: ({ pageParam }) => eventsApi.feed(PAGE_SIZE, pageParam),
    getNextPageParam: nextOffset(PAGE_SIZE),
  });
  const feedQuery = forYouQuery;

  const data = useMemo<EventItem[]>(() => flattenUnique(feedQuery.data), [feedQuery.data]);

  // One ad set per feed load; refreshed with pull-to-refresh. Never errors.
  const adsQuery = useQuery({ queryKey: ['ads', 'feed'], queryFn: () => adsApi.feed(), staleTime: 5 * 60 * 1000 });
  const rows = useMemo<FeedRow[]>(() => {
    const out: FeedRow[] = [];
    data.forEach((item, i) => {
      out.push({ kind: 'post', key: `p:${String(item.id ?? i)}`, item });
      const ad = adAfter(adsQuery.data, i, data.length);
      if (ad) out.push({ kind: 'ad', key: `ad:${ad.id}`, ad });
    });
    return out;
  }, [data, adsQuery.data]);

  const onViewableItemsChanged = useRef(({ viewableItems }: { viewableItems: { item: FeedRow }[] }) => {
    for (const v of viewableItems) {
      if (v.item?.kind === 'ad' && !v.item.ad.own) trackAd(v.item.ad.id, 'IMPRESSION');
    }
  }).current;
  const renderRow = useCallback(({ item: row }: { item: FeedRow }) => {
    if (row.kind === 'ad') return <SponsoredPostCard ad={row.ad} />;
    return (
      <ActivityPostCard
        item={row.item}
        authorName={row.item.ownerName ?? row.item.authorName}
        variant="feed"
        hideDivider
      />
    );
  }, []);

  // A live post is inserted where it belongs instead of refetching -- a
  // refetch of an infinite query re-downloads every loaded page.
  const queryClient = useQueryClient();
  useSSE({
    path: '/events/stream',
    enabled: true,
    onMessage: (raw) => {
      try {
        const event = normalizeEvent(JSON.parse(raw) as Record<string, unknown>);
        if (event.id == null || event.id === '') return;
        if (String(event.userId ?? '') === String(myId ?? '')) return;
        upsertEventAtTop(queryClient, event);
      } catch {
        // Malformed frame -- ignore; the next pull-to-refresh catches up.
      }
    },
  });

  if (feedQuery.isLoading) return <FeedSkeleton />;

  if (feedQuery.isError) {
    // Profile gate: offer the fix, not a retry that can only fail again.
    if (isProfileIncompleteError(feedQuery.error)) {
      return (
        <ErrorState
          title={COMPLETE_PROFILE_TITLE}
          message={COMPLETE_PROFILE_MESSAGE}
          retryLabel="Complete profile"
          onRetry={() => router.push(ONBOARDING_EDIT_PROFILE)}
        />
      );
    }
    return (
      <ErrorState
        title="Feed unavailable"
        message={getErrorMessage(feedQuery.error)}
        onRetry={() => feedQuery.refetch()}
      />
    );
  }

  return (
    <View style={styles.screen}>
      <FlatList
        data={rows}
        keyExtractor={(row) => row.key}
        viewabilityConfig={AD_VIEWABILITY}
        onViewableItemsChanged={onViewableItemsChanged}
        contentContainerStyle={data.length === 0 ? styles.emptyList : styles.list}
        ItemSeparatorComponent={FeedSeparator}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        refreshControl={
          <RefreshControl
            refreshing={feedQuery.isRefetching && !feedQuery.isFetchingNextPage}
            onRefresh={() => {
              void feedQuery.refetch();
              void adsQuery.refetch();
            }}
            tintColor={colors.primary}
            colors={[colors.primary]}
          />
        }
        onEndReached={() => {
          if (feedQuery.hasNextPage && !feedQuery.isFetchingNextPage) {
            void feedQuery.fetchNextPage();
          }
        }}
        onEndReachedThreshold={0.4}
        ListEmptyComponent={
          <EmptyState
            title="No posts yet"
            message="Create a post or connect with professionals to fill your feed."
          />
        }
        ListFooterComponent={
          feedQuery.isFetchingNextPage ? (
            <View style={styles.footerLoading}>
              <ActivityIndicator color={colors.primary} />
            </View>
          ) : null
        }
        renderItem={renderRow}
      />

      <Pressable
        style={styles.fab}
        onPress={() => router.push('/create-event' as Href)}
        accessibilityLabel="Create post"
      >
        <Ionicons name="add" size={28} color={colors.white} />
      </Pressable>

      <DemoTourOverlay
        steps={TOUR_STEPS}
        visible={tour.visible}
        stepIndex={tour.step}
        onNext={tour.next}
        onBack={tour.back}
        onSkip={() => void tour.skip()}
      />
    </View>
  );
}

function FeedSeparator() {
  return <View style={styles.separator} />;
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.surfaceMuted },
  list: {
    paddingTop: spacing.sm,
    paddingBottom: 96,
  },
  emptyList: { flexGrow: 1, paddingBottom: 88 },
  separator: {
    height: spacing.sm,
  },
  footerLoading: {
    paddingVertical: spacing.md,
    alignItems: 'center',
  },
  fab: {
    position: 'absolute',
    right: spacing.lg,
    bottom: spacing.lg,
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 4,
    shadowColor: '#000',
    shadowOpacity: 0.2,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 3 },
  },
});
