import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack } from 'tamagui';
import { PRESS_STYLE } from '@duncit/buttons-native';

import { useThemeColors } from '@/hooks/useThemeColors';
import { AskIconButton } from './AskIconButton';

interface Props {
  /** Draws the chat mark, and keeps a long title to one line. */
  chat?: boolean;
  title: string;
  detail?: string;
  current?: boolean;
  removeLabel: string;
  onOpen?: () => void;
  onRemove: () => void;
}

/** One chat, or one remembered fact, as a card with its delete button — the twin of mWeb's HistoryRow. */
export function AskHistoryRow({
  chat = false,
  title,
  detail,
  current = false,
  removeLabel,
  onOpen,
  onRemove,
}: Readonly<Props>) {
  const { primary } = useThemeColors();
  return (
    <XStack
      alignItems="center"
      paddingRight={8}
      borderRadius={20}
      borderWidth={1}
      borderColor={current ? '$primary' : 'transparent'}
      backgroundColor="$surface"
    >
      <XStack
        flex={1}
        minWidth={0}
        alignItems="center"
        gap={12}
        padding={12}
        role={onOpen ? 'button' : undefined}
        tabIndex={onOpen ? 0 : undefined}
        aria-selected={onOpen ? current : undefined}
        pressStyle={onOpen ? PRESS_STYLE.control : undefined}
        onPress={onOpen}
      >
        {chat && (
          <YStack
            width={44}
            height={44}
            borderRadius={22}
            alignItems="center"
            justifyContent="center"
            backgroundColor="$soft"
          >
            <MaterialIcons name="chat-bubble-outline" size={20} color={primary} />
          </YStack>
        )}
        <YStack flex={1} minWidth={0}>
          <Text fontSize={14} fontWeight="700" color="$color" numberOfLines={chat ? 1 : undefined}>
            {title}
          </Text>
          {detail ? (
            <Text fontSize={12} color="$muted" numberOfLines={1}>
              {detail}
            </Text>
          ) : null}
        </YStack>
      </XStack>
      <AskIconButton icon="delete-outline" size={18} label={removeLabel} onPress={onRemove} />
    </XStack>
  );
}
