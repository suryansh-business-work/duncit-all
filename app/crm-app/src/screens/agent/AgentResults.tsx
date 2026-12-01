import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack, useTheme } from 'tamagui';

import { ToneChip } from '@/components/ToneChip';
import { MOBILE } from '@/constants/design';
import { keyed } from '@/features/agent/keyed';
import type { AgentResultItem } from '@/features/agent/useAgent';
import { displayDateTime } from '@/features/reminders/reminderTime';
import { useTranslation } from '@/hooks/useTranslation';

function ResultRow({ item }: Readonly<{ item: AgentResultItem }>) {
  const { t } = useTranslation();
  const theme = useTheme();
  const when = displayDateTime(item.when);
  return (
    <XStack gap="$2" alignItems="flex-start" testID={`agent-result-${item.ref ?? item.title}`}>
      <MaterialIcons
        name={item.ok ? 'check-circle-outline' : 'error-outline'}
        size={MOBILE.iconSm}
        color={item.ok ? theme.success?.val : theme.danger?.val}
        accessibilityElementsHidden
      />
      <YStack flex={1} gap="$1">
        <XStack gap="$2" alignItems="center" flexWrap="wrap">
          <Text fontWeight="600">{item.title}</Text>
          {item.ref ? <ToneChip label={item.ref} tone="default" /> : null}
          {item.ok ? null : <ToneChip label={t('shell.agent.failedLabel')} tone="error" />}
        </XStack>
        <Text color="$muted" fontSize="$2">
          {when ? `${when} · ${item.detail}` : item.detail}
        </Text>
      </YStack>
    </XStack>
  );
}

/**
 * What the run actually made. Every item is listed, created or not: a batch
 * that made seven of ten has to show which three did not and what stopped
 * them, the only thing that says what to fix before asking again.
 */
export function AgentResults({ items }: Readonly<{ items: readonly AgentResultItem[] }>) {
  const { t } = useTranslation();
  if (items.length === 0) return null;
  return (
    <YStack gap="$2" testID="agent-results">
      <Text color="$muted" fontSize="$2">
        {t('shell.agent.resultsTitle')}
      </Text>
      {/* Two items that failed have no reference, and may share a title. */}
      {keyed(items, (item) => item.ref ?? item.title).map(({ key, item }) => (
        <ResultRow key={key} item={item} />
      ))}
    </YStack>
  );
}
