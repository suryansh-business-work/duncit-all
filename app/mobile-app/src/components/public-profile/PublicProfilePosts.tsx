import { useState } from 'react';
import { useWindowDimensions } from 'react-native';
import { AppImage } from '@/components/AppImage';

import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack } from 'tamagui';

import { PostViewerSheet } from '@/components/profile/post-viewer/PostViewerSheet';
import { PublicProfileStories } from '@/components/public-profile/PublicProfileStories';
import { ProfilePodsPanel } from '@/components/profile/ProfilePodsPanel';
import { ProfileTabs, type ProfileTab } from '@/components/profile/ProfileTabs';
import { useThemeColors } from '@/hooks/useThemeColors';
import type { PublicProfilePost, PublicProfileStory } from '@/hooks/usePublicProfile';
import { useTranslation } from '@/hooks/useTranslation';
import { radii } from '@duncit/auth-tokens';
import { PRESS_STYLE } from '@duncit/buttons-native';
import { RiseItem } from '@/animations/RiseItem';

/** Posts grid + active stories on a member's public profile. Shows a lock card
 * for a private account the viewer doesn't follow. */
export function PublicProfilePosts({
  posts,
  stories,
  canView,
  authorId,
  authorName,
  authorPhoto,
  isHost,
  isOwner,
  meId,
  onPostsChanged,
}: Readonly<{
  posts: PublicProfilePost[];
  stories: PublicProfileStory[];
  canView: boolean;
  /** Author of the stories — names the story viewer's header. */
  authorId: string;
  authorName: string;
  authorPhoto?: string | null;
  /** Whether the profile holds the HOST role — the third tab exists only then. */
  isHost: boolean;
  isOwner: boolean;
  /** The signed-in viewer, so the post viewer can offer Delete on their own
   * post and Report on anyone else's. */
  meId?: string;
  /** Fired after a post is deleted from the viewer, so the grid reloads. */
  onPostsChanged?: () => void;
}>) {
  const { t } = useTranslation();
  const { width } = useWindowDimensions();
  const { muted } = useThemeColors();
  // The post open in the full viewer — the same like/comment viewer the own
  // profile grid opens, and what mWeb's PostDialog is on this page (rule 27).
  const [openPostId, setOpenPostId] = useState<string | null>(null);
  const [tab, setTab] = useState<ProfileTab>('posts');

  if (!canView) {
    return (
      <YStack
        testID="public-profile-private"
        alignItems="center"
        gap={8}
        paddingVertical={32}
        paddingHorizontal={24}
      >
        <YStack
          width={56}
          height={56}
          borderRadius={28}
          alignItems="center"
          justifyContent="center"
          backgroundColor="$soft"
          marginBottom={4}
        >
          <MaterialIcons name="lock-outline" size={26} color={muted} />
        </YStack>
        <Text fontSize={16} fontWeight="600" color="$color">
          This account is private
        </Text>
        <Text fontSize={14} color="$muted" textAlign="center">
          Follow this account to see their posts and status.
        </Text>
      </YStack>
    );
  }

  const cell = Math.floor((Math.min(width, 520) - 32 - 8) / 3);

  return (
    <YStack gap={12}>
      <PublicProfileStories
        authorId={authorId}
        name={authorName}
        photo={authorPhoto}
        stories={stories}
        canReport={!isOwner}
      />

      <ProfileTabs value={tab} onChange={setTab} isHost={isHost} isOwner={isOwner} />

      {tab === 'joined' ? <ProfilePodsPanel userId={authorId} kind="joined" /> : null}
      {tab === 'hosted' && isHost ? (
        <ProfilePodsPanel
          userId={authorId}
          kind="hosted"
          requestFromHost={isOwner ? undefined : authorName}
        />
      ) : null}
      {tab === 'posts' &&
        (posts.length === 0 ? (
          <Text
            testID="public-profile-no-posts"
            fontSize={14}
            fontWeight="500"
            color="$muted"
            textAlign="center"
            paddingVertical={40}
          >
            No posts yet.
          </Text>
        ) : (
          <XStack flexWrap="wrap" gap={4} justifyContent="flex-start">
            {posts.map((post, index) => (
              <RiseItem key={post.id} index={index}>
                <XStack
                  pressStyle={PRESS_STYLE.surface}
                  testID={`public-profile-post-${index}`}
                  role="button"
                  tabIndex={0}
                  aria-label={t('mweb.common.openPost')}
                  onPress={() => setOpenPostId(post.id)}
                >
                  <AppImage
                    source={{ uri: post.image_url }}
                    style={{ width: cell, height: cell, borderRadius: radii.xs }}
                    resizeMode="cover"
                  />
                </XStack>
              </RiseItem>
            ))}
          </XStack>
        ))}

      {openPostId ? (
        <PostViewerSheet
          postId={openPostId}
          meId={meId}
          onClose={() => setOpenPostId(null)}
          onDeleted={() => {
            setOpenPostId(null);
            onPostsChanged?.();
          }}
        />
      ) : null}
    </YStack>
  );
}
