import { useCallback, useState } from 'react';
import { Text, XStack, YStack } from 'tamagui';
import { fireAndForget, logs } from '@duncit/logs';
import { STRATEGIC_TYPE_TAB_KEY, STRATEGIC_TYPES } from '@duncit/utils';

import { SelectChip } from '@/components/mobile/SelectChip';
import type { StrategicEntity } from '@/features/strategic/strategicTypes';
import { useStrategicJob } from '@/features/strategic/useStrategicJob';
import { useStrategicResults } from '@/features/strategic/useStrategicResults';
import { CrmAppStrategicEntityDocument } from '@/graphql/strategic';
import { useTranslation } from '@/hooks/useTranslation';
import { gqlRequest } from '@/services/graphql.client';
import { AnchorSection } from './AnchorSection';
import { ContactSheet } from './ContactSheet';
import { NetworkMap } from './NetworkMap';
import { HistoryPicker, NetworkToolbar } from './NetworkToolbar';
import { PartnerContact } from './PartnerContact';
import { ResearchProgress } from './ResearchProgress';
import { ResultList } from './ResultList';
import { ScoreSheet } from './ScoreSheet';
import { SelectedPartner } from './SelectedPartner';

const SCOPE = 'crm-app/StrategicNetworkPanel';

/**
 * One centre and everything around it, as the portal's workspace lays it out,
 * stacked for a phone: the centre, its research, then the partners as a list or
 * on the map. Both show the same matches, and a pick in one is picked in the other.
 */
export function NetworkPanel({ initial }: Readonly<{ initial: StrategicEntity }>) {
  const { t } = useTranslation();
  const [anchor, setAnchor] = useState(initial);
  const [jobId, setJobId] = useState<string | null>(null);
  const [onMap, setOnMap] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [contactId, setContactId] = useState<string | null>(null);
  const [scoresId, setScoresId] = useState<string | null>(null);
  const results = useStrategicResults(anchor, jobId);
  const closeContact = () => setContactId(null);

  const { reload: reloadResults } = results;
  const reload = useCallback(() => {
    const readAnchor = async () => {
      const { strategicEntity } = await gqlRequest(CrmAppStrategicEntityDocument, {
        id: initial.id,
      });
      setAnchor(strategicEntity);
    };
    reloadResults();
    fireAndForget(readAnchor(), logs.crmApp, SCOPE, 'readAnchor');
  }, [initial.id, reloadResults]);
  const { job, refetch: readJob } = useStrategicJob(anchor.last_job_id, reload);
  const jobChanged = () => {
    fireAndForget(readJob(), logs.crmApp, SCOPE, 'readJob');
    reload();
  };
  const selected = selectedId ? (
    <SelectedPartner
      key={selectedId}
      anchorId={anchor.id}
      targetId={selectedId}
      onContact={setContactId}
      onScores={setScoresId}
      onClear={() => setSelectedId(null)}
    />
  ) : null;

  return (
    <YStack gap="$4" testID="strategic-network">
      <AnchorSection anchor={anchor} onChanged={reload} />
      <NetworkToolbar
        anchor={anchor}
        running={job?.status === 'RUNNING'}
        reportScope={results.reportScope}
        onChanged={jobChanged}
      />
      {job ? <ResearchProgress job={job} onChanged={jobChanged} /> : null}
      <YStack gap="$2">
        <Text fontWeight="700" fontSize="$5" role="heading">
          {t('strategic.results.title', { vars: { name: anchor.name } })}
        </Text>
        <PartnerContact onClose={closeContact}>
          {(requests) =>
            contactId ? (
              <ContactSheet
                key={contactId}
                entityId={contactId}
                onClose={closeContact}
                {...requests}
              />
            ) : null
          }
        </PartnerContact>
        <HistoryPicker
          key={`${anchor.last_job_id}|${job?.status}`}
          anchorId={anchor.id}
          value={jobId}
          onChange={setJobId}
        />
        <XStack gap="$2" flexWrap="wrap" role="group" aria-label={t('strategic.results.types')}>
          {STRATEGIC_TYPES.map((type) => (
            <SelectChip
              key={type}
              multiple
              label={t(STRATEGIC_TYPE_TAB_KEY[type])}
              selected={results.types.includes(type)}
              onPress={() => results.toggleType(type)}
              testID={`strategic-filter-${type}`}
            />
          ))}
        </XStack>
        <XStack gap="$2" role="radiogroup" aria-label={t('strategic.map.view')}>
          <SelectChip
            label={t('strategic.map.asList')}
            selected={!onMap}
            onPress={() => setOnMap(false)}
            testID="strategic-view-list"
          />
          <SelectChip
            label={t('strategic.map.asMap')}
            selected={onMap}
            onPress={() => setOnMap(true)}
            testID="strategic-view-map"
          />
        </XStack>
        {onMap ? (
          <>
            <NetworkMap
              anchor={anchor}
              network={results.network}
              radiusKm={job?.config.radius_km ?? null}
              selectedId={selectedId}
              onSelect={setSelectedId}
            />
            {selected}
          </>
        ) : (
          <ResultList
            anchorId={anchor.id}
            results={results}
            selectedId={selectedId}
            selected={selected}
            onSelect={setSelectedId}
            onMap={(id) => {
              setSelectedId(id);
              setOnMap(true);
            }}
            onContact={setContactId}
            onScores={setScoresId}
            onChanged={jobChanged}
          />
        )}
      </YStack>
      {scoresId ? (
        <ScoreSheet
          key={scoresId}
          anchorId={anchor.id}
          targetId={scoresId}
          onClose={() => setScoresId(null)}
          onChanged={reload}
        />
      ) : null}
    </YStack>
  );
}
