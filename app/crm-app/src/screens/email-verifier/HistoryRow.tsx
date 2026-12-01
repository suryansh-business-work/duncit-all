import { Text, XStack, YStack } from 'tamagui';

import { SURFACE } from '@/components/surface';
import { displayDateTime } from '@/features/reminders/reminderTime';
import { useTranslation } from '@/hooks/useTranslation';
import { EmailStatusChip } from './EmailStatusChip';
import { sourceText, type HistoryRowData } from './historyFields';

/** One past check: the address, the typo fix suggested for it, its verdict, how and by whom it was checked, and when. */
export function HistoryRow({ row }: Readonly<{ row: HistoryRowData }>) {
  const { t } = useTranslation();
  const facts = [
    sourceText(t, row.source),
    row.checked_by
      ? t('shell.a11y.fieldOf', {
          vars: { field: t('crm.emailVerifier.checkedBy'), name: row.checked_by },
        })
      : '',
    row.created_at ? displayDateTime(row.created_at) : '',
  ].filter(Boolean);
  return (
    <XStack alignItems="center" gap="$2" {...SURFACE} testID={`email-row-${row.id}`}>
      <YStack flex={1} gap="$0.5">
        <Text fontWeight="600">{row.email}</Text>
        {row.suggestion ? (
          <Text color="$muted" fontSize="$2">
            {t('crm.emailVerifier.didYouMean', { vars: { email: row.suggestion } })}
          </Text>
        ) : null}
        <Text color="$muted" fontSize="$2">
          {facts.join(' · ')}
        </Text>
      </YStack>
      <EmailStatusChip status={row.status} />
    </XStack>
  );
}
