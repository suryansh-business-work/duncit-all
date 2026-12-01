import { memo } from 'react';
import { Text, XStack, YStack } from 'tamagui';
import { waRecipientStatusView } from '@duncit/utils';

import { SURFACE } from '@/components/surface';
import type { RecipientRowData } from '@/features/wa-leads/types';
import { reasonText } from '@/features/wa/reasonText';
import { waWhen } from '@/features/wa/when';
import { useTranslation } from '@/hooks/useTranslation';
import { CodeChip } from '@/screens/wa/CodeChip';

interface Props {
  row: RecipientRowData;
  onOpen: (leadId: string) => void;
}

/** One person of a bulk send: whether they got it, or why not, and whether they replied. A row opens the lead. */
function RecipientRowImpl({ row, onOpen }: Readonly<Props>) {
  const { t } = useTranslation();
  const phone = `+${row.phone}`;
  const facts = [
    row.reason ? reasonText(t, row.reason) : '',
    row.sent_at ? `${t('crmWaLeads.broadcast.sentAt')}: ${waWhen(t, row.sent_at)}` : '',
    row.replied_at ? `${t('crmWaLeads.broadcast.repliedAt')}: ${waWhen(t, row.replied_at)}` : '',
  ].filter(Boolean);
  return (
    <YStack
      {...SURFACE}
      role="button"
      aria-label={row.name || phone}
      onPress={() => onOpen(row.lead_id)}
      pressStyle={{ backgroundColor: '$soft' }}
      gap="$1"
      testID={`wa-recipient-${row.id}`}
    >
      <XStack gap="$2" alignItems="center">
        <Text flex={1} fontWeight="600">
          {row.name || phone}
        </Text>
        <CodeChip view={waRecipientStatusView(row.status)} />
      </XStack>
      {row.name ? (
        <Text color="$muted" fontSize="$2">
          {phone}
        </Text>
      ) : null}
      {facts.map((fact) => (
        <Text key={fact} color="$muted" fontSize="$2">
          {fact}
        </Text>
      ))}
    </YStack>
  );
}

export const RecipientRow = memo(RecipientRowImpl);
