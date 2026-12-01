import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack } from 'tamagui';
import { roleLabelKey } from '@duncit/utils';

import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';
import { AskIconButton } from './AskIconButton';

interface Props {
  roleKey: string | null;
  showHistory: boolean;
  canHandOver: boolean;
  onHistory: () => void;
  onNew: () => void;
  onHandOver: () => void;
}

/**
 * Title bar with its Beta tag and, under it, the role the assistant acts for —
 * the twin of mWeb's AskDuncitHeader. Both are labels, not controls, so they
 * are drawn as text with room between them.
 */
export function AskHeader({
  roleKey,
  showHistory,
  canHandOver,
  onHistory,
  onNew,
  onHandOver,
}: Readonly<Props>) {
  const { t } = useTranslation();
  const { primary } = useThemeColors();
  return (
    <XStack
      alignItems="center"
      gap={12}
      paddingHorizontal={16}
      paddingVertical={12}
      borderBottomWidth={1}
      borderColor="$borderColor"
    >
      {/* A third button takes the picture's place, so the title and the role keep theirs. */}
      {canHandOver ? null : <MaterialIcons name="assistant" size={24} color={primary} />}
      <YStack flex={1} minWidth={0} gap={4}>
        <XStack alignItems="center" gap={8} minWidth={0}>
          <Text
            fontSize={16}
            fontWeight="700"
            color="$color"
            role="heading"
            numberOfLines={1}
            flexShrink={1}
          >
            {t('askDuncit.title')}
          </Text>
          <Text
            testID="ask-duncit-beta"
            accessibilityLabel={t('askDuncit.betaHint')}
            flexShrink={0}
            fontSize={11}
            lineHeight={18}
            fontWeight="700"
            color="$warning"
            backgroundColor="$soft"
            borderRadius={8}
            overflow="hidden"
            paddingHorizontal={8}
          >
            {t('askDuncit.beta')}
          </Text>
        </XStack>
        {roleKey ? (
          <Text fontSize={12} lineHeight={16} color="$muted" numberOfLines={1}>
            {t('askDuncit.actingAs')}{' '}
            <Text testID="ask-duncit-role" fontSize={12} fontWeight="700" color="$color">
              {t(roleLabelKey(roleKey))}
            </Text>
          </Text>
        ) : null}
      </YStack>
      <XStack flexShrink={0}>
        {canHandOver && (
          <AskIconButton
            icon="support-agent"
            label={t('askDuncit.handover.open')}
            onPress={onHandOver}
          />
        )}
        <AskIconButton icon="add-comment" label={t('askDuncit.newChat')} onPress={onNew} />
        {showHistory && (
          <AskIconButton icon="history" label={t('askDuncit.history.open')} onPress={onHistory} />
        )}
      </XStack>
    </XStack>
  );
}
