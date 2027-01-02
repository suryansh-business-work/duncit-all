import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack } from 'tamagui';
import { radii } from '@duncit/auth-tokens';
import { PRESS_STYLE } from '@duncit/buttons-native';
import { MEDIA_SCRIM } from '@duncit/utils';

import { AppImage } from '@/components/AppImage';
import type { ProfilePost } from '@/hooks/useProfile';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';

/** One post on the profile grid, with its likes on the photo. */
export function ProfilePostTile({
  post,
  ratio,
  onPress,
}: Readonly<{ post: ProfilePost; ratio: number; onPress: () => void }>) {
  const { t } = useTranslation();
  const { muted, onPrimary } = useThemeColors();
  return (
    <YStack
      testID={`post-${post.id}`}
      role="button"
      aria-label={t('mweb.common.openPost')}
      tabIndex={0}
      onPress={onPress}
      width="100%"
      aspectRatio={ratio}
      borderRadius={radii.xs}
      overflow="hidden"
      backgroundColor="$soft"
      alignItems="center"
      justifyContent="center"
      pressStyle={PRESS_STYLE.control}
    >
      {post.image_url ? (
        <AppImage
          source={{ uri: post.image_url }}
          style={{ width: '100%', height: '100%' }}
          resizeMode="cover"
        />
      ) : (
        <MaterialIcons name="image" size={28} color={muted} />
      )}
      <XStack
        testID={`post-${post.id}-likes`}
        position="absolute"
        left={8}
        bottom={8}
        alignItems="center"
        gap={4}
        paddingHorizontal={8}
        paddingVertical={2}
        borderRadius={12}
        backgroundColor={MEDIA_SCRIM.text}
      >
        <MaterialIcons name="favorite" size={13} color={onPrimary} />
        <Text
          testID={`post-${post.id}-like-count`}
          fontSize={11.5}
          fontWeight="700"
          color={onPrimary}
        >
          {post.likes_count}
        </Text>
        {post.comments_count > 0 ? (
          <>
            <MaterialIcons name="chat-bubble" size={12} color={onPrimary} />
            <Text
              testID={`post-${post.id}-comment-count`}
              fontSize={11.5}
              fontWeight="700"
              color={onPrimary}
            >
              {post.comments_count}
            </Text>
          </>
        ) : null}
      </XStack>
    </YStack>
  );
}
