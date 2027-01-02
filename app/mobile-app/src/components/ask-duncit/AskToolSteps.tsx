import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack } from 'tamagui';
import {
  repeatKeys,
  toolStatusKey,
  visibleToolCalls,
  type AskDuncitMessageView,
} from '@duncit/utils';

import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';

function StepIcon({ status }: Readonly<{ status: string }>) {
  const { danger, success, warning } = useThemeColors();
  if (status === 'OK')
    return <MaterialIcons name="check-circle-outline" size={14} color={success} />;
  if (status === 'AWAITING_APPROVAL') {
    return <MaterialIcons name="schedule" size={14} color={warning} />;
  }
  return <MaterialIcons name="error-outline" size={14} color={danger} />;
}

/** What the assistant did for this answer, as quiet lines — the twin of mWeb's ToolSteps. */
export function AskToolSteps({ calls }: Readonly<{ calls: AskDuncitMessageView['tool_calls'] }>) {
  const { t } = useTranslation();
  const shown = visibleToolCalls(calls).filter((call) => call.status !== 'RUNNING');
  if (!shown.length) return null;
  const keys = repeatKeys(shown.map((call) => call.name));
  return (
    <YStack gap={4} marginBottom={8}>
      {shown.map((call, i) => (
        <XStack key={keys[i]} alignItems="center" gap={8} minWidth={0}>
          <StepIcon status={call.status} />
          <Text fontSize={12} color="$muted" flexShrink={1}>
            {`${call.title} · ${t(toolStatusKey(call.status))}`}
          </Text>
        </XStack>
      ))}
    </YStack>
  );
}
