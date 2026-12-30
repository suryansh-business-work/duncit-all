import { useEffect, useMemo, useRef, useState } from 'react';
import { WebView, type WebViewMessageEvent } from 'react-native-webview';
import { YStack } from 'tamagui';
import { light } from '@duncit/auth-tokens';
import { tokens } from '@duncit/theme/tokens';
import {
  NEARBY_TYPE_KEY,
  strategicBounds,
  strategicDistanceText,
  type StrategicPoint,
} from '@duncit/utils';

import { ActionSheet } from '@/components/ActionSheet';
import { DuncitButton } from '@/components/DuncitButton';
import { config } from '@/constants/config';
import { RADII } from '@/constants/design';
import {
  fitScript,
  mapDocument,
  readMapMessage,
  selectScript,
  type MapColors,
  type MapPin,
} from '@/features/strategic/mapDocument';
import type { MapNetwork } from '@/features/strategic/strategicTypes';
import { useTranslation } from '@/hooks/useTranslation';
import { stayOnMap } from '../overview/LeadMap';

const MAP_HEIGHT = 360;

/** Duncit Red for the centre, then green hosts, blue venues, amber creators and purple communities, as on the portals. */
export const MAP_COLORS: MapColors = {
  anchor: light.brand,
  ring: light.onPrimary,
  types: {
    HOST: tokens.semantic.success,
    VENUE: tokens.semantic.info,
    CREATOR: tokens.semantic.warning,
    COMMUNITY: tokens.semantic.secondary,
  },
};

interface Props {
  apiKey: string;
  name: string;
  centre: StrategicPoint;
  nodes: MapNetwork['nodes'];
  radiusKm: number | null;
  selectedId: string | null;
  onSelect: (id: string) => void;
  onFailed: () => void;
  /** Fills the radius circle instead of the centre's colour. */
  areaColor?: string;
}

/** Google's map in a frame of its own. A press on a crowded pin asks which partner is meant. */
export function MapView({
  apiKey,
  name,
  centre,
  nodes,
  radiusKm,
  selectedId,
  onSelect,
  onFailed,
  areaColor,
}: Readonly<Props>) {
  const { t } = useTranslation();
  const page = useRef<WebView>(null);
  const [crowd, setCrowd] = useState<readonly string[]>([]);
  const { lat, lng } = centre;

  const pins = useMemo<MapPin[]>(
    () =>
      nodes.flatMap(({ entity, distance_km }) => {
        if (typeof entity.lat !== 'number' || typeof entity.lng !== 'number') return [];
        const known = typeof distance_km === 'number';
        const approximate = entity.location_precision === 'AREA';
        return [
          {
            id: entity.id,
            type: entity.entity_type,
            name: entity.name,
            lat: entity.lat,
            lng: entity.lng,
            distance: known ? strategicDistanceText(t, distance_km, approximate) : '',
          },
        ];
      }),
    [nodes, t],
  );
  const html = useMemo(() => {
    const middle = { lat, lng };
    // With nothing around it, one point has no box to open on.
    const spread = pins.length > 0 || radiusKm !== null;
    const bounds = spread ? strategicBounds([middle, ...pins], radiusKm ?? 0) : null;
    return mapDocument(apiKey, {
      centre: middle,
      name,
      radiusKm,
      bounds,
      pins,
      colors: { ...MAP_COLORS, area: areaColor },
    });
  }, [apiKey, lat, lng, name, pins, radiusKm, areaColor]);

  const run = (script: string) => page.current?.injectJavaScript(script);
  useEffect(() => {
    page.current?.injectJavaScript(selectScript(selectedId));
  }, [selectedId]);

  const onMessage = (event: WebViewMessageEvent) => {
    const message = readMapMessage(event.nativeEvent.data);
    if (message?.type === 'failed') onFailed();
    if (message?.type !== 'press') return;
    const [only, ...others] = message.ids;
    if (only && others.length === 0) onSelect(only);
    else setCrowd(message.ids);
  };
  const label = (pin: MapPin) => {
    const vars = { name: pin.name, type: t(NEARBY_TYPE_KEY[pin.type]) };
    return pin.distance
      ? t('strategic.map.pin', { vars: { ...vars, distance: pin.distance } })
      : t('strategic.map.pinNoDistance', { vars });
  };

  return (
    <YStack gap="$2">
      <YStack
        height={MAP_HEIGHT}
        borderRadius={RADII.sm}
        borderWidth={1}
        borderColor="$borderColor"
        overflow="hidden"
      >
        <WebView
          ref={page}
          source={{ html, baseUrl: config.portalUrl }}
          onShouldStartLoadWithRequest={stayOnMap}
          onLoadEnd={() => run(selectScript(selectedId))}
          onMessage={onMessage}
          onError={onFailed}
          setSupportMultipleWindows={false}
          nestedScrollEnabled
          accessibilityLabel={t('strategic.map.label', { vars: { name } })}
          testID="strategic-map"
        />
      </YStack>
      <DuncitButton
        label={t('strategic.map.fit')}
        size="sm"
        variant="outline"
        onPress={() => run(fitScript())}
        testID="strategic-map-fit"
      />
      <ActionSheet
        open={crowd.length > 0}
        title={t('strategic.map.cluster', { count: crowd.length })}
        actions={[
          {
            key: 'zoom',
            label: t('strategic.map.zoomIn'),
            icon: 'zoom-in',
            onPress: () => run(fitScript(crowd)),
          },
          ...pins
            .filter((pin) => crowd.includes(pin.id))
            .map((pin) => ({
              key: pin.id,
              label: label(pin),
              icon: 'place' as const,
              onPress: () => onSelect(pin.id),
            })),
        ]}
        onClose={() => setCrowd([])}
        testID="strategic-crowd"
      />
    </YStack>
  );
}
