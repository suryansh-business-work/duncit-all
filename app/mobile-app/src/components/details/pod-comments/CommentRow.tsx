import { AppImage } from '@/components/AppImage';

import { MaterialIcons } from '@expo/vector-icons';
import { formatDistanceToNow } from 'date-fns';
import type { AccessibilityActionEvent } from 'react-native';
import { Text, XStack, YStack } from 'tamagui';

import { PressScale } from '@/animations/PressScale';
import type { PodComment } from '@/hooks/useDetails';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';
import { PRESS_STYLE } from '@duncit/buttons-native';
import { hitSlopFor } from '@/utils/hit-slop';

function relativeTime(iso: string): string {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? '' : formatDistanceToNow(date, { addSuffix: true });
}

interface Props {
  comment: PodComment;
  canDelete: boolean;
  onToggleLike: () => void;
  onRequestDelete: () => void;
  onOpenProfile: () => void;
}

/** One comment: profile picture · author · time · text, with a like reaction and
 * — for the viewer's own comments — a long-press to delete (explore items 3,4,5,11). */
export function CommentRow({
  comment,
  canDelete,
  onToggleLike,
  onRequestDelete,
  onOpenProfile,
}: Readonly<Props>) {
  const { muted, accent } = useThemeColors();
  const { t } = useTranslation();
  const liked = comment.liked_by_me;
  const authorName = comment.author_name || t('mweb.podDetails.anon');
  const deleteActions = canDelete
    ? [{ name: 'delete', label: t('mweb.podDetails.deleteComment') }]
    : undefined;
  return (
    <XStack
      testID={`comment-row-${comment.id}`}
      gap={10}
      paddingVertical={10}
      alignItems="flex-start"
      // Not one accessible element: the avatar, name and like inside stay
      // separately reachable, and the delete rides on the text below.
      accessible={false}
      onLongPress={canDelete ? onRequestDelete : undefined}
    >
      <PressScale
        testID={`comment-avatar-${comment.id}`}
        accessibilityLabel={comment.author_name || t('mweb.podDetails.openProfile')}
        onPress={onOpenProfile}
      >
        {comment.author_photo ? (
          <AppImage
            source={{ uri: comment.author_photo }}
            style={{ width: 36, height: 36, borderRadius: 18 }}
          />
        ) : (
          <YStack
            width={36}
            height={36}
            borderRadius={18}
            backgroundColor="$soft"
            alignItems="center"
            justifyContent="center"
          >
            <Text fontSize={15} fontWeight="700" color="$color">
              {(comment.author_name || '?').slice(0, 1).toUpperCase()}
            </Text>
          </YStack>
        )}
      </PressScale>
      <YStack
        flex={1}
        gap={2}
        paddingHorizontal={12}
        paddingVertical={8}
        borderRadius={16}
        backgroundColor="$soft"
      >
        <XStack gap={8} alignItems="center">
          <Text
            pressStyle={PRESS_STYLE.inline}
            testID={`comment-name-${comment.id}`}
            role="button"
            aria-label={t('mweb.podDetails.openProfileOf', { vars: { name: authorName } })}
            onPress={onOpenProfile}
            fontSize={13.5}
            fontWeight="600"
            color="$color"
          >
            {authorName}
          </Text>
          <Text fontSize={11.5} color="$muted">
            {relativeTime(comment.created_at)}
          </Text>
        </XStack>
        <Text
          fontSize={13.5}
          color="$color"
          // The long-press delete has no screen-reader gesture of its own, so
          // an own comment carries it as a named action — mWeb's twin shows a
          // delete button (2.1.1, 4.1.2).
          accessibilityActions={deleteActions}
          onAccessibilityAction={(event: AccessibilityActionEvent) => {
            if (event.nativeEvent.actionName === 'delete') onRequestDelete();
          }}
        >
          {comment.text}
        </Text>
      </YStack>
      <XStack
        hitSlop={hitSlopFor(20)}
        testID={`comment-like-${comment.id}`}
        role="button"
        tabIndex={0}
        aria-label={t('mweb.podDetails.likeComment')}
        onPress={onToggleLike}
        alignItems="center"
        gap={3}
        paddingHorizontal={4}
        paddingVertical={2}
        pressStyle={PRESS_STYLE.inline}
      >
        <MaterialIcons
          name={liked ? 'favorite' : 'favorite-border'}
          size={16}
          color={liked ? accent : muted}
        />
        {comment.like_count > 0 ? (
          <Text fontSize={11.5} fontWeight="600" color={liked ? '$accent' : '$muted'}>
            {comment.like_count}
          </Text>
        ) : null}
      </XStack>
    </XStack>
  );
}
