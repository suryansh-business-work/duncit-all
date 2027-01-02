import { useState } from 'react';
import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack } from 'tamagui';
import { spacing } from '@duncit/auth-tokens';
import { profilePostColumns } from '@duncit/utils';

import { PostViewerSheet } from '@/components/profile/post-viewer/PostViewerSheet';
import { ProfilePostTile } from '@/components/profile/ProfilePostTile';
import { useThemeColors } from '@/hooks/useThemeColors';
import type { ProfilePost } from '@/hooks/useProfile';
import { useTranslation } from '@/hooks/useTranslation';
import { PRESS_STYLE } from '@duncit/buttons-native';
import { RiseItem } from '@/animations/RiseItem';

/** The user's posts in two staggered columns; tapping opens a full-screen
 * viewer. With none yet, it offers the first one. */
export function ProfilePostsGrid({
  posts,
  meId,
  onAddPost,
  onChanged,
  uploading,
}: Readonly<{
  posts: ProfilePost[];
  meId?: string;
  onAddPost?: () => void;
  onChanged?: () => void;
  uploading?: boolean;
}>) {
  const { t } = useTranslation();
  const { accent, onPrimary } = useThemeColors();
  const [active, setActive] = useState<ProfilePost | null>(null);

  return (
    <YStack padding={16} paddingHorizontal={spacing.screen} paddingBottom={96}>
      {posts.length === 0 ? (
        <YStack testID="profile-no-posts" alignItems="center" gap={12} paddingVertical={28}>
          <YStack
            width={64}
            height={64}
            borderRadius={32}
            alignItems="center"
            justifyContent="center"
            backgroundColor="$soft"
          >
            <MaterialIcons name="add-a-photo" size={28} color={accent} />
          </YStack>
          <Text fontSize={14} fontWeight="500" color="$muted" textAlign="center">
            {t('mweb.profile.sharePhotos')}
          </Text>
          {onAddPost ? (
            <XStack
              testID="profile-add-post-empty"
              role="button"
              aria-label={t('mweb.profile.shareYourFirstPhoto')}
              aria-disabled={uploading}
              tabIndex={0}
              onPress={uploading ? undefined : onAddPost}
              alignItems="center"
              gap={8}
              height={44}
              paddingHorizontal={16}
              borderRadius={999}
              backgroundColor="$primary"
              pressStyle={PRESS_STYLE.solid}
            >
              <MaterialIcons name="add" size={18} color={onPrimary} />
              <Text fontSize={14} fontWeight="600" color="$onPrimary">
                {t('mweb.profile.shareYourFirstPhoto')}
              </Text>
            </XStack>
          ) : null}
        </YStack>
      ) : (
        <XStack gap={12} alignItems="flex-start">
          {profilePostColumns(posts).map((column, index) => (
            // The two columns never change places, so their position names them.
            <YStack key={index === 0 ? 'left' : 'right'} flex={1} gap={12}>
              {column.map(({ post, ratio }, place) => (
                <RiseItem key={post.id} index={place}>
                  <ProfilePostTile post={post} ratio={ratio} onPress={() => setActive(post)} />
                </RiseItem>
              ))}
            </YStack>
          ))}
        </XStack>
      )}

      {active ? (
        <PostViewerSheet
          postId={active.id}
          meId={meId}
          onClose={() => setActive(null)}
          onDeleted={() => {
            setActive(null);
            onChanged?.();
          }}
        />
      ) : null}
    </YStack>
  );
}
