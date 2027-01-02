import { useMemo } from 'react';
import { radii } from '@duncit/auth-tokens';
import { useMutation, useQuery } from '@apollo/client/react';
import { Alert, Skeleton, Stack, Typography } from '@mui/material';
import FavoriteBorderIcon from '@mui/icons-material/FavoriteBorderRounded';
import { TOGGLE_LIKE } from '../profile-page/queries';
import IconDisc from '../account-page/IconDisc';
import FeedPostCard from './FeedPostCard';
import { FOLLOWING_FEED } from './queries';
import { useTranslation } from '../../i18n/useTranslation';
import type { FeedClub, FeedPost, FollowingFeedSource } from './queries';
import { RISE_CHILDREN_SX } from '../../components/motion/riseChildren';

interface FollowFeedListProps {
  source: FollowingFeedSource;
  emptyText: string;
  /** CLUBS tab only: resolves post.club_id → club for the card header. */
  clubsById?: ReadonlyMap<string, FeedClub>;
  /** CLUBS tab only: header super-category filter (null = show all). */
  superCategoryId?: string | null;
  onOpenComments: (postId: string) => void;
  onReport?: (postId: string) => void;
}

export default function FollowFeedList({
  source,
  emptyText,
  clubsById,
  superCategoryId,
  onOpenComments,
  onReport,
}: Readonly<FollowFeedListProps>) {
  const { t } = useTranslation();
  const { data, loading, error } = useQuery<{ followingFeed: FeedPost[] }>(FOLLOWING_FEED, {
    variables: { source, limit: 60 },
    fetchPolicy: 'cache-and-network',
  });
  const [toggleLike] = useMutation<any>(TOGGLE_LIKE);

  const posts = useMemo(() => {
    const items = data?.followingFeed ?? [];
    if (!superCategoryId) return items;
    return items.filter(
      (post) => post.club_id && clubsById?.get(post.club_id)?.super_category_id === superCategoryId
    );
  }, [data, superCategoryId, clubsById]);

  const onToggleLike = (post: FeedPost) => {
    toggleLike({
      variables: { id: post.id },
      optimisticResponse: {
        togglePostLike: {
          __typename: 'Post',
          id: post.id,
          liked_by_me: !post.liked_by_me,
          likes_count: post.likes_count + (post.liked_by_me ? -1 : 1),
        },
      },
    }).catch(() => {
      /* Apollo rolls the optimistic update back on failure. */
    });
  };

  if (loading && !data) {
    return (
      <Stack data-testid="following-feed-loading" role="progressbar" aria-busy aria-label={t('mweb.a11y.loading')} spacing={2}>
        <Skeleton variant="rounded" height={320} sx={{ borderRadius: `${radii.xs}px` }} />
        <Skeleton variant="rounded" height={320} sx={{ borderRadius: `${radii.xs}px` }} />
      </Stack>
    );
  }

  if (error) {
    return <Alert data-testid="following-feed-error" severity="error">{error.message}</Alert>;
  }

  if (posts.length === 0) {
    return (
      <Stack data-testid="following-feed-empty" role="status" spacing={1.5} sx={{ alignItems: 'center', textAlign: 'center', py: 5 }}>
        <IconDisc size={64}>
          <FavoriteBorderIcon />
        </IconDisc>
        <Typography variant="body2" sx={{ color: 'text.secondary', fontWeight: 500 }}>
          {emptyText}
        </Typography>
      </Stack>
    );
  }

  return (
    <Stack data-testid="following-feed" spacing={2} sx={RISE_CHILDREN_SX}>
      {posts.map((post) => {
        const club = post.club_id ? (clubsById?.get(post.club_id) ?? null) : null;
        return (
          <FeedPostCard
            key={post.id}
            post={post}
            club={club}
            onToggleLike={onToggleLike}
            onOpenComments={onOpenComments}
            onReport={onReport}
          />
        );
      })}
    </Stack>
  );
}
