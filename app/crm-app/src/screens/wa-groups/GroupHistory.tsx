import { Text, YStack } from 'tamagui';

import { Card } from '@/components/Card';
import { StateView } from '@/components/StateView';
import { waWhen } from '@/features/wa/when';
import type { WaGroupRef } from '@/features/wa-groups/useGroupAdmin';
import { CrmAppWaGroupHistoryDocument } from '@/graphql/waGroupAdmin';
import { useGqlQuery } from '@/hooks/useGqlQuery';
import { useTranslation } from '@/hooks/useTranslation';

/** The last twenty things said in the group, the portal panel's "Recent messages". */
export function GroupHistory({ groupRef }: Readonly<{ groupRef: WaGroupRef }>) {
  const { t } = useTranslation();
  const { data, loading, error, refetch } = useGqlQuery(
    CrmAppWaGroupHistoryDocument,
    { input: groupRef, limit: 20 },
    { fallbackError: t('crmApp.common.loadFailed') },
  );
  const messages = data?.waGroupHistory ?? [];
  return (
    <Card title={t('marketing.waHub.recent')} testID="wa-group-history">
      {messages.length === 0 ? (
        <StateView
          loading={loading}
          error={error}
          empty={t('marketing.waHub.noRecent')}
          onRetry={refetch}
          inline
        />
      ) : (
        messages.map((message) => (
          <YStack
            key={message.id}
            backgroundColor="$background"
            borderRadius="$3"
            padding="$3"
            gap="$1"
          >
            <Text color="$muted" fontSize="$2">
              {`${message.from_me ? t('marketing.waHub.fromMe') : message.author_name || message.author} · ${waWhen(t, message.sent_at)}`}
            </Text>
            <Text>{message.text || message.kind}</Text>
          </YStack>
        ))
      )}
    </Card>
  );
}
