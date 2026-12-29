import { useState } from 'react';
import { Text, XStack, YStack } from 'tamagui';
import { defaultNearbyView, nearbyShade, type NearbyView } from '@duncit/utils';

import { DuncitButton } from '@/components/DuncitButton';
import { StateView } from '@/components/StateView';
import type { NearbyMap } from '@/features/nearby/nearbyTypes';
import { useBandColors } from '@/features/nearby/useBandColors';
import { useNearbyMatches } from '@/features/nearby/useNearbyMatches';
import { useStrategicAction } from '@/features/strategic/useStrategicAction';
import { CrmAppMeasureNearbyDocument, CrmAppNearbyExportDocument } from '@/graphql/strategicNearby';
import { useTranslation } from '@/hooks/useTranslation';
import { gqlRequest } from '@/services/graphql.client';
import { ActionNotice } from '../strategic/ActionNotice';
import { ExportButton } from '../strategic/ExportButton';
import { NetworkMap } from '../strategic/NetworkMap';
import { PartnerContact } from '../strategic/PartnerContact';
import { MatchList } from './MatchList';
import { NearbyContactSheet } from './NearbyContactSheet';
import { SelectedMatch } from './SelectedMatch';
import { ViewChips } from './ViewChips';

interface Props {
  map: NearbyMap;
  /** Puts these on a shortlist; `done` once they are. */
  onShortlist: (ids: string[], done: () => void) => void;
}

/**
 * Everybody nearby, as a list or on the map with the radius drawn. Both show
 * the same matches, and a pick in one is picked in the other.
 */
export function MatchesSection({ map, onShortlist }: Readonly<Props>) {
  const { t } = useTranslation();
  const { anchor, centre, area, can_manage: manage } = map;
  const colors = useBandColors();
  const [view, setView] = useState<NearbyView>(() => defaultNearbyView(anchor.entity_type));
  const [mapShown, setMapShown] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [contactId, setContactId] = useState<string | null>(null);
  // Counted up when the rows changed, so an open match is read again.
  const [version, setVersion] = useState(0);
  const action = useStrategicAction();
  const matches = useNearbyMatches(map, mapShown, view);
  const closeContact = () => setContactId(null);

  const measure = (record_ids: string[]) =>
    action.act('measure', async () => {
      const variables = { anchor_id: anchor.id, record_ids };
      const answer = await gqlRequest(CrmAppMeasureNearbyDocument, variables);
      const { notes } = answer.measureStrategicNearby;
      matches.reload();
      setVersion((count) => count + 1);
      return notes.length > 0
        ? { message: notes.join(' '), tone: 'warning' }
        : { message: t('strategic.nearby.measured'), tone: 'success' };
    });
  const report = async (format: 'PDF' | 'XLSX') => {
    const variables = { ...matches.reportScope, format };
    return (await gqlRequest(CrmAppNearbyExportDocument, variables)).strategicNearbyExport;
  };

  const selected = selectedId ? (
    <SelectedMatch
      key={`${selectedId}|${version}|${map.refreshed_at}`}
      anchorId={anchor.id}
      recordId={selectedId}
      onContact={manage ? setContactId : undefined}
      onMeasure={manage ? measure : undefined}
      measuring={action.busy === 'measure'}
      onClear={() => setSelectedId(null)}
    />
  ) : null;

  return (
    <YStack gap="$2" testID="nearby-matches">
      <Text fontWeight="700" fontSize="$5" role="heading">
        {t('strategic.nearby.title')}
      </Text>
      <ViewChips
        map={map}
        value={view}
        onChange={(next) => {
          setView(next);
          setSelectedId(null);
        }}
      />
      <XStack gap="$2" flexWrap="wrap">
        <DuncitButton
          label={mapShown ? t('strategic.nearby.hideMap') : t('strategic.nearby.showMap')}
          size="sm"
          onPress={() => setMapShown(!mapShown)}
          testID="nearby-toggle-map"
        />
        {manage ? <ExportButton action={action} read={report} /> : null}
      </XStack>
      <ActionNotice action={action} testID="nearby-matches-notice" />
      <PartnerContact onClose={closeContact}>
        {(requests) =>
          contactId ? (
            <NearbyContactSheet
              key={contactId}
              anchorId={anchor.id}
              recordId={contactId}
              onClose={closeContact}
              {...requests}
            />
          ) : null
        }
      </PartnerContact>
      {mapShown ? (
        <>
          {matches.pinsError ? (
            <StateView inline error={matches.pinsError} onRetry={matches.reload} />
          ) : (
            <NetworkMap
              anchor={{ name: anchor.name, lat: centre?.lat, lng: centre?.lng }}
              network={matches.network}
              radiusKm={map.radius_km}
              selectedId={selectedId}
              onSelect={setSelectedId}
              types={map.types}
              areaColor={area ? nearbyShade(area.level, colors) : undefined}
              centreLabel={t('strategic.nearby.centrePin')}
            />
          )}
          {selected}
        </>
      ) : (
        <MatchList
          matches={matches}
          canManage={manage}
          selectedId={selectedId}
          selected={selected}
          measuring={action.busy === 'measure'}
          onSelect={(id) => setSelectedId(id === selectedId ? null : id)}
          onMap={(id) => {
            setSelectedId(id);
            setMapShown(true);
          }}
          onContact={setContactId}
          onMeasure={measure}
          onShortlist={onShortlist}
        />
      )}
    </YStack>
  );
}
