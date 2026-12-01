import { useState } from 'react';
import { RefreshControl, ScrollView } from 'react-native';
import { Text } from 'tamagui';
import { fireAndForget, logs } from '@duncit/logs';
import type { MyAiUsageView } from '@duncit/utils';

import { StateView } from '@/components/StateView';
import { AiUsageRequestForm } from '@/forms/ai-usage-request';
import { CrmAppMyAiUsageDocument } from '@/graphql/aiUsage';
import { useGqlQuery } from '@/hooks/useGqlQuery';
import { useTranslation } from '@/hooks/useTranslation';
import { AiUsageDetails } from './AiUsageDetails';
import { AiUsageSummary } from './AiUsageSummary';

const NO_VARIABLES = {};

/** More › AI usage: the person's AI limit, what they used and a request for more — the portal's Profile › AI usage. */
export function AiUsageScreen() {
  const { t } = useTranslation();
  const { data, loading, error, refetch } = useGqlQuery(CrmAppMyAiUsageDocument, NO_VARIABLES, {
    fallbackError: t('aiLimits.page.loadFailed'),
  });
  const [asking, setAsking] = useState(false);
  const usage = data?.myAiUsage as MyAiUsageView | undefined;
  const reload = () => fireAndForget(refetch(), logs.crmApp, 'crm-app/AiUsageScreen', 'refetch');

  return (
    <ScrollView
      contentContainerStyle={{ padding: 16, gap: 12 }}
      refreshControl={<RefreshControl refreshing={loading && Boolean(usage)} onRefresh={reload} />}
      testID="ai-usage-screen"
    >
      <Text color="$muted">{t('aiLimits.page.subtitle')}</Text>
      <StateView loading={loading && !usage} error={usage ? null : error} onRetry={reload} />
      {usage ? (
        <>
          <AiUsageSummary usage={usage} onRequest={() => setAsking(true)} />
          <AiUsageDetails usage={usage} />
        </>
      ) : null}
      {asking ? (
        <AiUsageRequestForm
          onCancel={() => setAsking(false)}
          onSent={() => {
            setAsking(false);
            reload();
          }}
        />
      ) : null}
    </ScrollView>
  );
}
