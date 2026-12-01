import { useEffect, useState } from 'react';
import { useRoute, type RouteProp } from '@react-navigation/native';
import { YStack } from 'tamagui';

import { TabBar } from '@/components/TabBar';
import { useTranslation } from '@/hooks/useTranslation';
import type { AppStackParamList } from '@/navigation/types';
import { Discoveries } from './Discoveries';
import { ReviewQueue } from './ReviewQueue';

type Tab = 'queue' | 'discoveries';

/**
 * CRM › Leads › Lead Research: the review queue of researched candidates and
 * the discoveries that find them — the portal page's two tabs. Showing a
 * discovery's candidates switches to the queue, narrowed to that job; a
 * discovery just started opens the discoveries with a message.
 */
export function LeadResearchScreen() {
  const { t } = useTranslation();
  const { params } = useRoute<RouteProp<AppStackParamList, 'LeadResearch'>>();
  const startedLabel = params?.startedLabel;
  const [tab, setTab] = useState<Tab>('queue');
  const [jobId, setJobId] = useState<string | null>(null);

  useEffect(() => {
    if (startedLabel) setTab('discoveries');
  }, [startedLabel]);

  return (
    <YStack flex={1} backgroundColor="$background">
      <YStack paddingHorizontal="$4">
        <TabBar
          tabs={[
            { key: 'queue', label: t('crm.leadResearch.tabQueue') },
            { key: 'discoveries', label: t('crm.leadResearch.tabDiscoveries') },
          ]}
          active={tab}
          onChange={(key) => setTab(key === 'discoveries' ? 'discoveries' : 'queue')}
          testID="research-tab"
        />
      </YStack>
      {tab === 'queue' ? (
        <ReviewQueue jobId={jobId} onClearJob={() => setJobId(null)} />
      ) : (
        <Discoveries
          startedLabel={startedLabel}
          onShowJob={(id) => {
            setJobId(id);
            setTab('queue');
          }}
        />
      )}
    </YStack>
  );
}
