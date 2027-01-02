import { Text, XStack, YStack } from 'tamagui';
import { spacing } from '@duncit/auth-tokens';
import { roleLabelKey } from '@duncit/utils';

import { useGoBack } from '@/hooks/useGoBack';
import { useTranslation } from '@/hooks/useTranslation';
import { AskBackButton } from './AskBackButton';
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
 * The title bar: back, the assistant's name with its Beta tag, and under it the
 * role it is acting for — the twin of mWeb's AskDuncitHeader. Both are labels,
 * not controls, so they are drawn as text.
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
  const goBack = useGoBack();
  return (
    <XStack alignItems="center" gap={8} paddingHorizontal={spacing.screen} paddingVertical={8}>
      <AskBackButton onPress={goBack} />
      <YStack flex={1} minWidth={0} paddingLeft={2}>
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
            color="$color"
            backgroundColor="$soft"
            borderRadius={999}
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
      {canHandOver && (
        <AskIconButton
          ringed
          icon="support-agent"
          label={t('askDuncit.handover.open')}
          onPress={onHandOver}
        />
      )}
      <AskIconButton ringed icon="add-comment" label={t('askDuncit.newChat')} onPress={onNew} />
      {showHistory && (
        <AskIconButton
          ringed
          icon="history"
          label={t('askDuncit.history.open')}
          onPress={onHistory}
        />
      )}
    </XStack>
  );
}
