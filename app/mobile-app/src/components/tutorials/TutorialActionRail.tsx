import type { ComponentProps } from 'react';
import { MaterialIcons } from '@expo/vector-icons';
import { Text, YStack } from 'tamagui';
import { PRESS_STYLE } from '@duncit/buttons-native';

import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';
import type { TutorialOptionFlags } from '@duncit/utils';
import type { TutorialItem } from '@/hooks/useTutorialFeed';

type IconName = ComponentProps<typeof MaterialIcons>['name'];

interface RailButtonProps {
  icon: IconName;
  label: string;
  count?: number;
  active?: boolean;
  testID: string;
  onPress: () => void;
}

/** One round button. Its count sits inside the disc, so it reads over a light video too. */
function RailButton({
  icon,
  label,
  count,
  active = false,
  testID,
  onPress,
}: Readonly<RailButtonProps>) {
  const { color, accent } = useThemeColors();
  return (
    <YStack
      testID={testID}
      role="button"
      tabIndex={0}
      aria-label={label}
      aria-pressed={active}
      onPress={onPress}
      pressStyle={PRESS_STYLE.control}
      width={48}
      height={48}
      borderRadius={24}
      backgroundColor="$background"
      opacity={0.85}
      alignItems="center"
      justifyContent="center"
    >
      <MaterialIcons
        name={icon}
        size={count === undefined ? 26 : 22}
        color={active ? accent : color}
      />
      {count === undefined ? null : (
        <Text fontSize={12} lineHeight={14} fontWeight="700" color="$color">
          {count}
        </Text>
      )}
    </YStack>
  );
}

interface Props {
  item: TutorialItem;
  options: TutorialOptionFlags;
  soundOn: boolean;
  onLike: () => void;
  onComment: () => void;
  onShare: () => void;
  onToggleSound: () => void;
  onMore: () => void;
}

/** The right-hand action column on a tutorial: like, comments, share, sound and the three-dot menu. mWeb twin: LearningActionRail. */
export function TutorialActionRail({
  item,
  options,
  soundOn,
  onLike,
  onComment,
  onShare,
  onToggleSound,
  onMore,
}: Readonly<Props>) {
  const { t } = useTranslation();
  return (
    <YStack gap={12} alignItems="center">
      <RailButton
        testID={`tutorial-like-${item.id}`}
        icon={item.liked_by_me ? 'favorite' : 'favorite-border'}
        label={`${item.liked_by_me ? t('mweb.tutorials.unlike') : t('mweb.tutorials.like')}, ${t('mweb.tutorials.likesA11y', { vars: { count: item.like_count } })}`}
        count={item.like_count}
        active={item.liked_by_me}
        onPress={onLike}
      />
      {options.allow_comments ? (
        <RailButton
          testID={`tutorial-comments-${item.id}`}
          icon="chat-bubble-outline"
          label={`${t('mweb.tutorials.comment')}, ${t('mweb.tutorials.commentsA11y', { vars: { count: item.comment_count } })}`}
          count={item.comment_count}
          onPress={onComment}
        />
      ) : null}
      {options.allow_share ? (
        <RailButton
          testID={`tutorial-share-${item.id}`}
          icon="share"
          label={t('mweb.tutorials.share')}
          onPress={onShare}
        />
      ) : null}
      <RailButton
        testID={`tutorial-sound-${item.id}`}
        icon={soundOn ? 'volume-up' : 'volume-off'}
        label={soundOn ? t('mweb.tutorials.mute') : t('mweb.tutorials.unmute')}
        onPress={onToggleSound}
      />
      <RailButton
        testID={`tutorial-more-${item.id}`}
        icon="more-vert"
        label={t('mweb.tutorials.menuLabel')}
        onPress={onMore}
      />
    </YStack>
  );
}
