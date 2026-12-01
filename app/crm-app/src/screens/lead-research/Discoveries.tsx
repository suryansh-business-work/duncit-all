import { useCallback } from 'react';
import { FlatList } from 'react-native';
import { useFocusEffect, useNavigation, type NavigationProp } from '@react-navigation/native';
import { Text, YStack } from 'tamagui';
import { fireAndForget, logs } from '@duncit/logs';

import { DuncitButton } from '@/components/DuncitButton';
import { usePullRefresh } from '@/components/list-controls';
import { StatusBox } from '@/components/settings-editors/StatusBox';
import { StateView } from '@/components/StateView';
import { useTranslation } from '@/hooks/useTranslation';
import type { AppStackParamList } from '@/navigation/types';
import { DiscoveryJobCard } from './DiscoveryJobCard';
import { useDiscoveryJobs } from './useDiscoveryJobs';

const SCOPE = 'crm-app/Discoveries';

interface Props {
  onShowJob: (jobId: string) => void;
  /** The discovery just started from the form, named in a message above the list. */
  startedLabel?: string;
}

/** Recent discoveries, newest first: watch running ones fill up, cancel or run again, open their candidates. */
export function Discoveries({ onShowJob, startedLabel }: Readonly<Props>) {
  const { t } = useTranslation();
  const navigation = useNavigation<NavigationProp<AppStackParamList>>();
  const discoveries = useDiscoveryJobs();
  const { jobs, error, refetch } = discoveries;
  const pull = usePullRefresh(refetch, SCOPE);

  useFocusEffect(
    useCallback(() => fireAndForget(refetch(), logs.crmApp, SCOPE, 'focus'), [refetch]),
  );

  return (
    <FlatList
      data={jobs}
      keyExtractor={(job) => job.id}
      {...pull}
      contentContainerStyle={{ padding: 16, gap: 8 }}
      ListHeaderComponent={
        <YStack gap="$2" marginBottom="$2">
          <Text color="$muted" fontSize="$2">
            {t('crm.leadResearch.discoveriesHint')}
          </Text>
          <DuncitButton
            label={t('crm.leadResearch.discoverLeads')}
            onPress={() => navigation.navigate('LeadDiscovery')}
            fullWidth
            testID="discover-leads"
          />
          {startedLabel ? (
            <StatusBox
              tone="success"
              message={t('crm.leadResearch.discoveryStarted', { vars: { label: startedLabel } })}
              testID="discovery-started"
            />
          ) : null}
          {error && jobs.length > 0 ? (
            <StatusBox tone="danger" message={error} testID="discoveries-error" />
          ) : null}
        </YStack>
      }
      renderItem={({ item }) => (
        <DiscoveryJobCard
          job={item}
          busy={discoveries.busyId === item.id}
          error={
            discoveries.actionError?.jobId === item.id ? discoveries.actionError.message : null
          }
          onShow={() => onShowJob(item.id)}
          onCancel={() => fireAndForget(discoveries.cancel(item.id), logs.crmApp, SCOPE, 'cancel')}
          onRetry={() => fireAndForget(discoveries.retry(item.id), logs.crmApp, SCOPE, 'retry')}
        />
      )}
      ListEmptyComponent={
        <StateView
          loading={discoveries.loading && !discoveries.loaded}
          error={error}
          empty={t('crm.leadResearch.noDiscoveries')}
          emptyIcon="travel-explore"
          emptyHint={t('crm.leadResearch.noDiscoveriesBody')}
          onRetry={refetch}
        />
      }
    />
  );
}
