import { Animated } from 'react-native';
import { Text, XStack, YStack } from 'tamagui';
import { actionStatusKey, canDecide, type AskDuncitActionView } from '@duncit/utils';

import { DuncitButton } from '@/components/DuncitButton';
import { useTranslation } from '@/hooks/useTranslation';
import { AskActionChanges } from './AskActionChanges';
import { useRiseIn } from './askMotion';

interface Props {
  action: AskDuncitActionView;
  canRollback: boolean;
  onDecide: (actionId: string, approve: boolean) => void;
  onRollback: (actionId: string) => void;
}

const STATUS_TONE: Record<string, string> = {
  PENDING: '$warning',
  EXECUTED: '$success',
  FAILED: '$danger',
};

/**
 * A change the assistant proposed — the twin of mWeb's ActionCard. Nothing
 * runs until Approve; the server re-checks permission when it does.
 */
export function AskActionCard({ action, canRollback, onDecide, onRollback }: Readonly<Props>) {
  const { t } = useTranslation();
  const pending = canDecide(action);
  const destructive = action.risk === 'DESTRUCTIVE';
  const rise = useRiseIn();
  return (
    <Animated.View style={rise}>
      <YStack
        testID="ask-duncit-action"
        role="group"
        aria-label={t('askDuncit.action.ariaLabel')}
        borderWidth={1}
        borderColor={destructive ? '$danger' : '$borderColor'}
        borderRadius={20}
        padding={14}
        gap={8}
        backgroundColor="$surface"
      >
        <XStack alignItems="center" justifyContent="space-between" gap={8}>
          <Text flex={1} fontSize={14} fontWeight="700" color="$color">
            {action.tool_title}
          </Text>
          <Text fontSize={12} fontWeight="600" color={STATUS_TONE[action.status] ?? '$muted'}>
            {t(actionStatusKey(action.status))}
          </Text>
        </XStack>
        {pending ? (
          <Text fontSize={12} color="$muted">
            {destructive ? t('askDuncit.action.destructiveHint') : t('askDuncit.action.hint')}
          </Text>
        ) : null}
        <AskActionChanges preview={action.args_preview} />
        {action.error_message ? (
          <Text fontSize={12} color="$danger" role="alert">
            {action.error_message}
          </Text>
        ) : null}
        {pending && (
          <XStack gap={8}>
            <YStack flex={1}>
              <DuncitButton
                testID="ask-duncit-reject"
                fullWidth
                variant="outline"
                tone="neutral"
                label={t('askDuncit.action.reject')}
                onPress={() => onDecide(action.id, false)}
              />
            </YStack>
            <YStack flex={1}>
              <DuncitButton
                testID="ask-duncit-approve"
                fullWidth
                tone={destructive ? 'danger' : 'primary'}
                label={t('askDuncit.action.approve')}
                onPress={() => onDecide(action.id, true)}
              />
            </YStack>
          </XStack>
        )}
        {canRollback && action.can_rollback && (
          <DuncitButton
            testID="ask-duncit-undo"
            size="sm"
            variant="ghost"
            tone="neutral"
            label={t('askDuncit.action.undo')}
            onPress={() => onRollback(action.id)}
          />
        )}
      </YStack>
    </Animated.View>
  );
}
