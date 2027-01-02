import { useState } from 'react';
import { gql } from '@apollo/client';
import { useQuery } from '@apollo/client/react';
import {
  Box,
  ButtonBase,
  ImageList,
  ImageListItem,
  Skeleton,
  Stack,
  Typography,
} from '@mui/material';
import LockIcon from '@mui/icons-material/LockOutlined';
import { radii } from '@duncit/auth-tokens';
import PostDialog from '../profile-page/post-dialog/PostDialog';
import PublicProfileStories, { type ProfileStory } from './PublicProfileStories';
import { ProfilePodsPanel, ProfileTabs, useProfileTabs } from '../../components/profile-tabs';
import { useTranslation } from '../../i18n/useTranslation';
import { RISE_CHILDREN_SX } from '../../components/motion/riseChildren';

const PUBLIC_USER_POSTS = gql`
  query PublicUserPosts($id: ID!) {
    posts(author_id: $id) {
      id
      image_url
      caption
      likes_count
      comments_count
    }
    stories(author_id: $id) {
      id
      image_url
      media_type
      caption
      created_at
      expires_at
    }
  }
`;

interface Props {
  userId: string;
  canView: boolean;
  meId: string;
  /** Author of the stories — names the story viewer's header. */
  name: string;
  photo?: string | null;
  /** Whether the profile holds the HOST role — the third tab exists only then. */
  isHost: boolean;
  isOwner: boolean;
}

/** Posts grid + active stories on a member's public profile. When the account
 * is private and the viewer is not a follower, a lock card is shown instead. */
export default function PublicProfilePosts({
  userId,
  canView,
  meId,
  name,
  photo,
  isHost,
  isOwner,
}: Readonly<Props>) {
  const { t } = useTranslation();
  const tabs = useProfileTabs(isHost, isOwner);
  const { data, loading } = useQuery<any>(PUBLIC_USER_POSTS, {
    variables: { id: userId },
    skip: !canView,
    fetchPolicy: 'cache-and-network',
  });
  const [openPostId, setOpenPostId] = useState<string | null>(null);

  if (!canView) {
    return (
      <Stack spacing={1} sx={{ alignItems: 'center', py: 5 }}>
        <Box
          sx={{
            width: 56,
            height: 56,
            borderRadius: '50%',
            bgcolor: 'action.hover',
            color: 'text.secondary',
            display: 'grid',
            placeItems: 'center',
            mb: 0.5,
          }}
        >
          <LockIcon />
        </Box>
        <Typography sx={{ fontSize: 16, fontWeight: 600 }}>This account is private</Typography>
        <Typography variant="body2" sx={{ color: 'text.secondary', textAlign: 'center' }}>
          Follow this account to see their posts and status.
        </Typography>
      </Stack>
    );
  }

  const posts = data?.posts ?? [];
  const isFirstLoad = loading && !data;
  const gridSkeleton = (
    <ImageList cols={3} gap={4} sx={{ m: 0 }} data-testid="public-posts-loading">
      {['a', 'b', 'c', 'd', 'e', 'f'].map((slot) => (
        <ImageListItem key={slot}>
          <Skeleton variant="rectangular" sx={{ width: '100%', aspectRatio: '1 / 1', borderRadius: `${radii.xs}px` }} />
        </ImageListItem>
      ))}
    </ImageList>
  );

  const stories: ProfileStory[] = data?.stories ?? [];

  const postsGrid = (
    <ImageList cols={3} gap={4} sx={{ m: 0, ...RISE_CHILDREN_SX }}>
      {posts.map((post: any) => (
        <ImageListItem
          key={post.id}
          sx={{ aspectRatio: '1 / 1', overflow: 'hidden', borderRadius: `${radii.xs}px` }}
        >
          {/* A real button, so a keyboard can open the post too (2.1.1). */}
          <ButtonBase
            data-testid={`public-profile-post-${post.id}`}
            aria-label={t('mweb.common.openPost')}
            onClick={() => setOpenPostId(post.id)}
            sx={{ width: '100%', height: '100%', display: 'block' }}
          >
            <Box
              component="img"
              src={post.image_url}
              alt={post.caption || 'post'}
              loading="lazy"
              sx={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
            />
          </ButtonBase>
        </ImageListItem>
      ))}
    </ImageList>
  );

  const emptyGrid = (
    <Typography
      variant="body2"
      sx={{
        color: "text.secondary",
        textAlign: "center",
        fontWeight: 500,
        py: 5
      }}>
      No posts yet.
    </Typography>
  );

  /**
   * Three states, decided above the return so the body stays a layout
   * (S3776) — and so the first fetch no longer renders "No posts yet." for a
   * beat on every profile that does have posts.
   */
  let grid = postsGrid;
  if (isFirstLoad) grid = gridSkeleton;
  else if (posts.length === 0) grid = emptyGrid;


  return (
    <Stack spacing={1.5}>
      <PublicProfileStories name={name} photo={photo} stories={stories} canReport={!isOwner} />

      <ProfileTabs tabs={tabs} />
      {tabs.value === 'posts' && grid}
      {tabs.value === 'joined' && <ProfilePodsPanel userId={userId} kind="joined" />}
      {tabs.value === 'hosted' && isHost && (
        <ProfilePodsPanel userId={userId} kind="hosted" requestFromHost={isOwner ? undefined : name} />
      )}

      <PostDialog
        postId={openPostId}
        meId={meId}
        onClose={() => setOpenPostId(null)}
        onDeleted={() => setOpenPostId(null)}
      />
    </Stack>
  );
}
