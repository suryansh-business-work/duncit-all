import { useCallback, useMemo, useState } from 'react';
import { YStack } from 'tamagui';
import type { NearbyPlace } from '@duncit/utils';

import { SearchingNearby } from '@/components/searching-nearby';
import type { LatLng } from '@/hooks/useNearbyCentre';
import type { NearbyPod } from '@/hooks/useNearbyPods';
import { useReduceMotion } from '@/hooks/useReduceMotion';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';
import { useConfigStore } from '@/stores/config.store';

import { buildNearbyMapHtml, type MapMessage } from './nearby-map-html';
import { mapStylesFor, type MapLayer } from './nearby-map-styles';
import { NearbyMapView } from './NearbyMapView';
import { NearbyBanner, NearbyProblem } from './NearbyNotice';

interface Props {
  centre: LatLng;
  /** The header city the map fell back to, when the device location was off. */
  city?: string;
  radiusKm: number;
  places: NearbyPlace<NearbyPod>[];
  layer: MapLayer;
  onOpenPlace: (key: string) => void;
}

/**
 * The map with what floats on it: the radar until the map page says it is
 * drawn, the "nothing in range" or "centred on your city" note, and a retry
 * when Maps cannot load (no key, a refused key, no network). Every colour on
 * the map comes from the theme. mWeb twin: NearbyMap + the page's banners.
 */
export function NearbyMapSection({
  centre,
  city,
  radiusKm,
  places,
  layer,
  onOpenPlace,
}: Readonly<Props>) {
  const { t } = useTranslation();
  // Plain strings, so the page is rebuilt only when a colour really changes (a new page reloads the map).
  const { background, surface, color, muted, primary, borderColor, onPrimary } = useThemeColors();
  const reduceMotion = useReduceMotion();
  const apiKey = useConfigStore((s) => s.googleMapApiKey);
  const [status, setStatus] = useState<'loading' | 'ready' | 'failed'>('loading');
  const [attempt, setAttempt] = useState(0);

  const html = useMemo(
    () =>
      buildNearbyMapHtml({
        apiKey,
        centre,
        radiusKm,
        styles: mapStylesFor(layer, { background, surface, color, muted, primary, borderColor }),
        pins: places.map((place) => {
          const distance = String(place.distance_km);
          const label =
            place.pods.length > 1
              ? t('discoverNearby.pinMany', { vars: { count: place.pods.length, distance } })
              : t('discoverNearby.pinOne', {
                  vars: { title: place.pods.map((pod) => pod.pod_title).join(', '), distance },
                });
          return {
            key: place.key,
            lat: place.lat,
            lng: place.lng,
            count: place.pods.length,
            label,
          };
        }),
        accent: primary,
        onAccent: onPrimary,
        ink: color,
        paper: background,
        youAreHere: t('discoverNearby.youAreHere'),
        reduceMotion,
      }),
    [
      apiKey,
      centre,
      radiusKm,
      layer,
      background,
      surface,
      color,
      muted,
      primary,
      borderColor,
      onPrimary,
      places,
      t,
      reduceMotion,
    ],
  );

  const onMessage = useCallback(
    (message: MapMessage) => {
      if (message.type === 'place') onOpenPlace(message.key);
      else setStatus(message.type === 'ready' ? 'ready' : 'failed');
    },
    [onOpenPlace],
  );

  if (!apiKey || status === 'failed') {
    return (
      <NearbyProblem
        testID="nearby-map-error"
        icon="map"
        title={t('discoverNearby.mapErrorTitle')}
        message={t('discoverNearby.mapError')}
        onRetry={() => {
          setStatus('loading');
          setAttempt((n) => n + 1);
        }}
      />
    );
  }

  const count = places.reduce((sum, place) => sum + place.pods.length, 0);
  return (
    <YStack flex={1}>
      <NearbyMapView
        key={attempt}
        html={html}
        label={t('discoverNearby.title')}
        onMessage={onMessage}
      />
      {status === 'loading' ? (
        <YStack
          position="absolute"
          top={0}
          left={0}
          right={0}
          bottom={0}
          backgroundColor="$background"
        >
          <SearchingNearby
            testID="nearby-map-radar"
            title={t('discoverNearby.searching')}
            hint={t('discoverNearby.searchingHint', { vars: { radius: radiusKm } })}
            icon="place"
          />
        </YStack>
      ) : null}
      {count === 0 ? (
        <NearbyBanner
          testID="nearby-empty"
          message={t('discoverNearby.empty', { vars: { radius: radiusKm } })}
        />
      ) : null}
      {count > 0 && city ? (
        <NearbyBanner
          testID="nearby-city-fallback"
          message={t('discoverNearby.cityFallback', { vars: { city } })}
        />
      ) : null}
    </YStack>
  );
}
