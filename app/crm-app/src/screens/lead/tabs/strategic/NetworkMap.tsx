import { useState } from 'react';
import { Text, XStack, YStack } from 'tamagui';
import { NEARBY_TYPE_TAB_KEY, STRATEGIC_TYPES, type NearbyType } from '@duncit/utils';

import { StateView } from '@/components/StateView';
import type { MapAnchor, MapNetwork } from '@/features/strategic/strategicTypes';
import { CrmAppMapsKeyDocument } from '@/graphql/strategic';
import { useGqlQuery } from '@/hooks/useGqlQuery';
import { useTranslation } from '@/hooks/useTranslation';
import { TabAlert } from '../TabAlert';
import { MAP_COLORS, MapView } from './MapView';

const DOT = 12;

interface LegendProps {
  types: readonly NearbyType[];
  centreLabel: string;
}

/** What each pin colour means, in words. */
function Legend({ types, centreLabel }: Readonly<LegendProps>) {
  const { t } = useTranslation();
  const entries = [
    { key: 'anchor', color: MAP_COLORS.anchor, label: centreLabel },
    ...types.map((type) => ({
      key: type,
      color: MAP_COLORS.types[type],
      label: t(NEARBY_TYPE_TAB_KEY[type]),
    })),
  ];
  return (
    <XStack flexWrap="wrap" columnGap="$3" rowGap="$1" testID="strategic-map-legend">
      {entries.map(({ key, color, label }) => (
        <XStack key={key} alignItems="center" gap="$1.5">
          <YStack
            width={DOT}
            height={DOT}
            borderRadius={DOT / 2}
            style={{ backgroundColor: color }}
          />
          <Text fontSize="$2">{label}</Text>
        </XStack>
      ))}
    </XStack>
  );
}

/** What the map leaves out, so nobody reads it as the whole list. */
function MapNotes({ network }: Readonly<{ network: MapNetwork }>) {
  const { t } = useTranslation();
  const { total, unplaced, truncated, nodes } = network;
  const notes = [
    total === 0 ? t('strategic.map.empty') : '',
    unplaced > 0 ? t('strategic.map.unplaced', { count: unplaced }) : '',
    truncated ? t('strategic.map.truncated', { vars: { shown: nodes.length, total } }) : '',
  ].filter(Boolean);
  return notes.map((note) => (
    <Text key={note} color="$muted" fontSize="$2" role="status">
      {note}
    </Text>
  ));
}

interface Props {
  anchor: MapAnchor;
  network: MapNetwork | null;
  radiusKm: number | null;
  selectedId: string | null;
  onSelect: (id: string) => void;
  /** The kinds of partner this map can show, for its legend. */
  types?: readonly NearbyType[];
  /** What the centre is; the research centre unless the screen says otherwise. */
  centreLabel?: string;
  /** The zone's readiness shade, which fills the radius circle. */
  areaColor?: string;
}

/** The partners around one centre. The list holds the same matches, so nothing depends on the map. */
export function NetworkMap({
  anchor,
  network,
  radiusKm,
  selectedId,
  onSelect,
  types = STRATEGIC_TYPES,
  centreLabel,
  areaColor,
}: Readonly<Props>) {
  const { t } = useTranslation();
  const [failed, setFailed] = useState(false);
  const config = useGqlQuery(CrmAppMapsKeyDocument, {});
  const key = config.data?.publicClientConfig.google_maps_api_key;
  const { lat, lng } = anchor;

  if (typeof lat !== 'number' || typeof lng !== 'number') {
    return (
      <TabAlert tone="info" testID="strategic-map-no-anchor">
        {t('strategic.map.noAnchor')}
      </TabAlert>
    );
  }
  if (failed || config.error) {
    return (
      <TabAlert tone="warning" testID="strategic-map-failed">
        {t('strategic.map.failed')}
      </TabAlert>
    );
  }
  if (!config.data || !network) return <StateView inline loading />;
  if (!key) {
    return (
      <TabAlert tone="info" testID="strategic-map-no-key">
        {t('strategic.map.noKey')}
      </TabAlert>
    );
  }
  return (
    <YStack gap="$2">
      <MapView
        apiKey={key}
        name={anchor.name}
        centre={{ lat, lng }}
        nodes={network.nodes}
        radiusKm={radiusKm}
        selectedId={selectedId}
        onSelect={onSelect}
        onFailed={() => setFailed(true)}
        areaColor={areaColor}
      />
      <Legend types={types} centreLabel={centreLabel ?? t('strategic.map.anchor')} />
      <MapNotes network={network} />
    </YStack>
  );
}
