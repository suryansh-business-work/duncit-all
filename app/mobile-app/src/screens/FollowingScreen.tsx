import { useMemo, useState } from 'react';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Text, XStack } from 'tamagui';
import { spacing } from '@duncit/auth-tokens';

import { EmptyState } from '@/components/EmptyState';
import { FeedList } from '@/components/FeedList';
import { FeedPostCard } from '@/components/following/FeedPostCard';
import { PostViewerSheet } from '@/components/profile/post-viewer/PostViewerSheet';
import { ReportContentSheet } from '@/components/content-report/ReportContentSheet';
import { StackScreen } from '@/components/StackScreen';
import { useDetailNav } from '@/hooks/useDetailNav';
import { useFollowing } from '@/hooks/useFollowing';
import { useFollowingFeed, type FeedPost, type FeedSource } from '@/hooks/useFollowingFeed';
import { useMe } from '@/hooks/useMe';
import { useTranslation } from '@/hooks/useTranslation';
import type { Translate } from '@/i18n/fallback';
import type { RootStackParamList } from '@/navigation/types';
import { fireAndForget } from '@/utils/fire-and-forget';
import { PRESS_STYLE } from '@duncit/buttons-native';
import { hitSlopFor } from '@/utils/hit-slop';

const TABS: FeedSource[] = ['PEOPLE', 'CLUBS'];
const TAB_LABELS: Record<FeedSource, string> = { PEOPLE: 'People', CLUBS: 'Clubs' };
const emptyText = (t: Translate): Record<FeedSource, string> => ({
  PEOPLE: t('mweb.followPage.followPeopleToSeeTheirPosts'),
  CLUBS: t('mweb.followPage.followClubsToSeeTheirPosts'),
});

/** Following tab — a social FEED of posts from the people and clubs the user
 * follows (like + comment via the existing post viewer). Stories are excluded
 * server-side and stay on the story rails. No pods. mWeb FollowPage parity. */
export function FollowingScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const { t } = useTranslation();
  const { openClub } = useDetailNav();
  const { followedClubs } = useFollowing();
  const { data: meData } = useMe();
  const meId = meData?.me?.user_id;
  const [tab, setTab] = useState<FeedSource>('PEOPLE');
  const people = useFollowingFeed('PEOPLE');
  const clubs = useFollowingFeed('CLUBS');
  const feed = tab === 'PEOPLE' ? people : clubs;
  const [viewerPostId, setViewerPostId] = useState<string | null>(null);
  const [reportPostId, setReportPostId] = useState<string | null>(null);

  // Feed posts carry the club's doc id, not its slug — resolve it against the
  // followed clubs so the club link opens the same /club/:clubSlug URL as mWeb.
  const clubSlugByDocId = useMemo(
    () => new Map(followedClubs.map((club) => [club.id, club.club_id])),
    [followedClubs],
  );

  const openAuthor = (post: FeedPost) => {
    if (post.club_id) {
      openClub(clubSlugByDocId.get(post.club_id));
    } else {
      navigation.navigate('PublicProfile', { userId: post.author_id });
    }
  };

  return (
    <StackScreen title={t('mweb.nav.following')} testID="following-screen">
      <XStack
        testID="following-tabs"
        role="tablist"
        gap={8}
        paddingHorizontal={spacing.screen}
        paddingVertical={8}
      >
        {TABS.map((value) => {
          const selected = tab === value;
          return (
            <XStack
              hitSlop={hitSlopFor(40)}
              key={value}
              testID={`following-tab-${value.toLowerCase()}`}
              role="tab"
              aria-selected={selected}
              tabIndex={0}
              onPress={() => setTab(value)}
              flex={1}
              height={40}
              alignItems="center"
              justifyContent="center"
              borderRadius={999}
              backgroundColor={selected ? '$primary' : '$surface'}
              pressStyle={PRESS_STYLE.control}
            >
              <Text fontSize={13} fontWeight="600" color={selected ? '$onPrimary' : '$color'}>
                {TAB_LABELS[value]}
              </Text>
            </XStack>
          );
        })}
      </XStack>

      <FeedList
        testID="following-feed"
        isLoading={feed.isLoading}
        isEmpty={feed.posts.length === 0}
        emptyText={emptyText(t)[tab]}
        emptyComponent={
          <EmptyState icon="group" title={emptyText(t)[tab]} testID="following-feed-empty" />
        }
        data={feed.posts}
        keyExtractor={(post) => post.id}
        renderItem={(post) => (
          <FeedPostCard
            post={post}
            onToggleLike={() => fireAndForget(feed.toggleLike(post))}
            onOpenComments={() => setViewerPostId(post.id)}
            onOpenAuthor={() => openAuthor(post)}
            onReport={() => setReportPostId(post.id)}
          />
        )}
      />

      {viewerPostId ? (
        <PostViewerSheet
          postId={viewerPostId}
          meId={meId}
          onClose={() => setViewerPostId(null)}
          onDeleted={() => {
            setViewerPostId(null);
            fireAndForget(feed.refetch());
          }}
        />
      ) : null}
      <ReportContentSheet
        kind="POST"
        targetId={reportPostId}
        onClose={() => setReportPostId(null)}
      />
    </StackScreen>
  );
}
