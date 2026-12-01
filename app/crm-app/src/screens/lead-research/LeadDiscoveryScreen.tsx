import { useState } from 'react';
import { ScrollView } from 'react-native';
import { useNavigation, type NavigationProp } from '@react-navigation/native';
import { Text } from 'tamagui';
import { fireAndForget, logs } from '@duncit/logs';

import { Card } from '@/components/Card';
import { jobStarted } from '@/features/background-jobs/jobsStore';
import {
  LeadDiscoveryForm,
  toLeadDiscoveryInput,
  type LeadDiscoveryValues,
} from '@/forms/lead-discovery';
import { CrmAppStartDiscoveryDocument } from '@/graphql/leadResearch';
import { useTranslation } from '@/hooks/useTranslation';
import type { AppStackParamList } from '@/navigation/types';
import { gqlRequest } from '@/services/graphql.client';
import { errorCode } from '@/utils/errors';
import { discoveryErrorMessage } from './useDiscoveryJobs';

/**
 * Discover leads: the portal's request form. A started discovery runs in the
 * background: its progress shows in Discoveries, where a message names it. A
 * missing search key is called out on its own, so the person knows an
 * administrator has to fix it.
 */
export function LeadDiscoveryScreen() {
  const { t } = useTranslation();
  const navigation = useNavigation<NavigationProp<AppStackParamList>>();
  const [error, setError] = useState<{ message: string; notConfigured: boolean } | null>(null);

  const start = async (values: LeadDiscoveryValues) => {
    setError(null);
    try {
      const { startCrmLeadDiscovery: job } = await gqlRequest(CrmAppStartDiscoveryDocument, {
        input: toLeadDiscoveryInput(values),
      });
      fireAndForget(jobStarted(job.id), logs.crmApp, 'crm-app/LeadDiscovery', 'jobStarted');
      // Back to the list this form was opened from, not a second copy of it.
      navigation.navigate('LeadResearch', { startedLabel: job.label }, { pop: true });
    } catch (err) {
      setError({
        message: discoveryErrorMessage(err, t),
        notConfigured: errorCode(err) === 'NOT_CONFIGURED',
      });
    }
  };

  return (
    <ScrollView
      contentContainerStyle={{ padding: 16, gap: 12 }}
      keyboardShouldPersistTaps="handled"
    >
      <Text color="$muted">{t('crm.leadResearch.discoverIntro')}</Text>
      {error?.notConfigured ? (
        <Card title={t('crm.leadResearch.notConfiguredTitle')} testID="discovery-not-configured">
          <Text role="alert">{error.message}</Text>
        </Card>
      ) : null}
      {error && !error.notConfigured ? (
        <Text color="$danger" role="alert" testID="discovery-error">
          {error.message}
        </Text>
      ) : null}
      <LeadDiscoveryForm onSubmit={start} />
    </ScrollView>
  );
}
