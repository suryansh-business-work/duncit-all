import type { ReactNode } from 'react';
import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack } from 'tamagui';
import { spacing } from '@duncit/auth-tokens';
import { chatRoomInitials } from '@duncit/utils';

import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';
import { PRESS_STYLE } from '@duncit/buttons-native';

interface Props {
  title: string;
  /** A club's room, not a pod's. */
  isClub: boolean;
  onBack: () => void;
  /** Opens the linked pod's detail page (the title is tappable). */
  onOpenPod: () => void;
  /** Buttons at the right end — the mute bell. */
  actions?: ReactNode;
}

/** The chat room's top bar: a round back button, the room's initials with its
 * name (tap to open the club or pod) and the room's actions. mWeb twin:
 * chat-room-page/ChatRoomHeader. */
export function ChatRoomHeaderBar({ title, isClub, onBack, onOpenPod, actions }: Readonly<Props>) {
  const { t } = useTranslation();
  const { color: ink } = useThemeColors();
  const hint = t(isClub ? 'mweb.chatRoom.clubHint' : 'mweb.chatRoom.podHint');
  return (
    <XStack alignItems="center" gap={12} paddingHorizontal={spacing.screen} paddingVertical={8}>
      <XStack
        testID="chat-room-back"
        role="button"
        tabIndex={0}
        hitSlop={2}
        aria-label={t('mweb.common.goBack')}
        onPress={onBack}
        width={40}
        height={40}
        alignItems="center"
        justifyContent="center"
        borderRadius={20}
        backgroundColor="$surface"
        pressStyle={PRESS_STYLE.control}
      >
        <MaterialIcons name="arrow-back" size={22} color={ink} />
      </XStack>
      <XStack
        testID="chat-room-title"
        role="button"
        tabIndex={0}
        aria-label={`${title}, ${hint}`}
        onPress={onOpenPod}
        flex={1}
        alignItems="center"
        gap={10}
        pressStyle={PRESS_STYLE.row}
      >
        <XStack
          width={40}
          height={40}
          borderRadius={14}
          alignItems="center"
          justifyContent="center"
          backgroundColor="$primary"
          aria-hidden
        >
          <Text fontSize={15} fontWeight="700" color="$onPrimary">
            {chatRoomInitials(title)}
          </Text>
        </XStack>
        <YStack flex={1} minWidth={0}>
          <Text fontSize={16} fontWeight="700" color="$color" numberOfLines={1}>
            {title}
          </Text>
          <Text fontSize={12} color="$muted" numberOfLines={1}>
            {hint}
          </Text>
        </YStack>
      </XStack>
      {actions}
    </XStack>
  );
}
