import { Text, XStack, YStack } from 'tamagui';

import { DuncitButton } from '@/components/DuncitButton';
import type { RowTicks } from '@/features/list-tools';
import { useTranslation } from '@/hooks/useTranslation';

interface Props {
  ticks: RowTicks;
  /** Every row read so far, for "select all loaded". */
  loadedIds: readonly string[];
  onApprove: () => void;
  onReject: () => void;
}

/** Pinned under the queue while candidates are ticked: "Add N to CRM" and "Reject N", as the portal's toolbar. */
export function QueueBulkBar({ ticks, loadedIds, onApprove, onReject }: Readonly<Props>) {
  const { t } = useTranslation();
  if (ticks.count === 0) return null;
  return (
    <YStack
      role="region"
      aria-label={t('crmApp.listTools.selectionLabel')}
      backgroundColor="$surface"
      borderTopWidth={1}
      borderColor="$borderColor"
      paddingVertical="$2"
      paddingHorizontal="$3"
      gap="$2"
      testID="queue-bulk"
    >
      <XStack alignItems="center" gap="$2">
        <Text flex={1} fontWeight="700" role="status" aria-live="polite">
          {t('crmApp.listTools.selected', { count: ticks.count })}
        </Text>
        {ticks.count < loadedIds.length ? (
          <DuncitButton
            label={t('crmApp.listTools.selectLoaded', { count: loadedIds.length })}
            onPress={() => ticks.setAll(loadedIds)}
            variant="ghost"
            size="sm"
            testID="queue-bulk-all"
          />
        ) : null}
        <DuncitButton
          label={t('crmApp.listTools.clear')}
          onPress={ticks.clear}
          variant="ghost"
          size="sm"
          testID="queue-bulk-clear"
        />
      </XStack>
      <XStack gap="$2">
        <YStack flex={1}>
          <DuncitButton
            label={t('crm.leadResearch.rejectSelected', { count: ticks.count })}
            onPress={onReject}
            variant="outline"
            tone="danger"
            fullWidth
            testID="bulk-reject"
          />
        </YStack>
        <YStack flex={1}>
          <DuncitButton
            label={t('crm.leadResearch.approveSelected', { count: ticks.count })}
            onPress={onApprove}
            fullWidth
            testID="bulk-approve"
          />
        </YStack>
      </XStack>
    </YStack>
  );
}
