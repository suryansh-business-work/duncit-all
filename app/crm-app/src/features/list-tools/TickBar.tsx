import { useState } from 'react';
import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack, useTheme } from 'tamagui';

import { DuncitButton } from '@/components/DuncitButton';
import { MOBILE } from '@/constants/design';
import { useJobsStore } from '@/features/background-jobs/jobsStore';
import { useTranslation } from '@/hooks/useTranslation';
import { BulkDeleteDialog } from './BulkDeleteDialog';
import type { ListTable } from './listSource';
import type { RowTicks } from './useRowTicks';

interface Props {
  ticks: RowTicks;
  /** Every row read so far, for "select all loaded". */
  loadedIds: readonly string[];
  table: ListTable;
  label: string;
  onStarted?: () => void;
  testID: string;
}

/**
 * Pinned under a list while rows are ticked: how many, all the loaded ones,
 * clear, and "Delete N selected" where the server offers bulk delete.
 */
export function TickBar({ ticks, loadedIds, table, label, onStarted, testID }: Readonly<Props>) {
  const { t } = useTranslation();
  const theme = useTheme();
  const deletable = useJobsStore((s) => s.deletable.has(table.name));
  const [confirming, setConfirming] = useState(false);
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
      testID={testID}
    >
      <XStack alignItems="center" gap="$2" flexWrap="wrap">
        <Text flex={1} fontWeight="700" role="status" aria-live="polite">
          {t('crmApp.listTools.selected', { count: ticks.count })}
        </Text>
        {ticks.count < loadedIds.length ? (
          <DuncitButton
            label={t('crmApp.listTools.selectLoaded', { count: loadedIds.length })}
            onPress={() => ticks.setAll(loadedIds)}
            variant="ghost"
            size="sm"
            testID={`${testID}-all`}
          />
        ) : null}
        <DuncitButton
          label={t('crmApp.listTools.clear')}
          onPress={ticks.clear}
          variant="ghost"
          size="sm"
          testID={`${testID}-clear`}
        />
      </XStack>
      {deletable ? (
        <DuncitButton
          label={t('shell.table.bulkDeleteSelected', {
            count: ticks.count,
            vars: { count: ticks.count },
          })}
          icon={<MaterialIcons name="delete" size={MOBILE.iconSm} color={theme.danger?.val} />}
          onPress={() => setConfirming(true)}
          variant="outline"
          tone="danger"
          size="sm"
          testID={`${testID}-delete`}
        />
      ) : null}
      <BulkDeleteDialog
        open={confirming}
        mode="SELECTED"
        table={table}
        label={label}
        count={ticks.count}
        ids={ticks.ids}
        onClose={() => setConfirming(false)}
        onStarted={() => {
          setConfirming(false);
          ticks.clear();
          onStarted?.();
        }}
      />
    </YStack>
  );
}
