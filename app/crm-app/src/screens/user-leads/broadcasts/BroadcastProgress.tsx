import { Text, YStack } from 'tamagui';
import { waPercent } from '@duncit/utils';

import { ProgressLine } from '@/components/ProgressLine';
import type { BroadcastRowData } from '@/features/wa-leads/types';
import { useTranslation } from '@/hooks/useTranslation';

/** How far a bulk send is: what is sent out of who was picked. */
export function BroadcastProgress({
  row,
}: Readonly<{ row: Pick<BroadcastRowData, 'name' | 'sent' | 'total'> }>) {
  const { t } = useTranslation();
  return (
    <YStack gap="$1">
      <ProgressLine
        value={waPercent(row.sent, row.total)}
        label={t('crmWaLeads.broadcast.progressLabel', { vars: { name: row.name } })}
        tone="success"
      />
      <Text color="$muted" fontSize="$2">
        {t('crmWaLeads.broadcast.sentOf', { vars: { sent: row.sent, total: row.total } })}
      </Text>
    </YStack>
  );
}
