import { Text, XStack, YStack } from 'tamagui';
import { formatDateTime } from '@duncit/datetime';
import {
  NEARBY_PILLAR_KEY,
  nearbyLevelText,
  nearbyPillars,
  nearbyShade,
  nearbyShortText,
  type NearbyPillar,
  type StrategicTranslate,
} from '@duncit/utils';

import { DuncitButton } from '@/components/DuncitButton';
import { ProgressLine } from '@/components/ProgressLine';
import { SURFACE } from '@/components/surface';
import { RADII } from '@/constants/design';
import type { NearbyArea, NearbyMap } from '@/features/nearby/nearbyTypes';
import { useBandColors } from '@/features/nearby/useBandColors';
import { useTranslation } from '@/hooks/useTranslation';
import { ReadinessScale } from './ReadinessScale';

const SWATCH = 16;

/** What stands behind each count: the leads still to onboard, or how the users were found. */
function detailOf(t: StrategicTranslate, area: NearbyArea, pillar: NearbyPillar): string {
  if (pillar === 'hosts')
    return t('strategic.nearby.readiness.toOnboard', { count: area.host_leads });
  if (pillar === 'venues')
    return t('strategic.nearby.readiness.toOnboard', { count: area.venue_leads });
  return [
    t('strategic.nearby.readiness.booked', { count: area.booked_users }),
    t('strategic.nearby.readiness.selected', { count: area.selected_users }),
  ].join(', ');
}

function Level({ area }: Readonly<{ area: NearbyArea }>) {
  const { t } = useTranslation();
  const colors = useBandColors();
  return (
    <YStack gap="$1" role="status">
      <XStack alignItems="center" gap="$2">
        <YStack
          width={SWATCH}
          height={SWATCH}
          borderRadius={RADII.sm}
          borderWidth={1}
          borderColor="$borderColor"
          style={{ backgroundColor: nearbyShade(area.level, colors) }}
        />
        <Text fontWeight="700">{nearbyLevelText(t, area)}</Text>
      </XStack>
      <Text>{nearbyShortText(t, area)}</Text>
    </YStack>
  );
}

interface Props {
  map: NearbyMap;
  onUsers: () => void;
}

/** Whether this zone has the hosts, venues and users to run in. A list not made yet has nothing to say. */
export function ReadinessSection({ map, onUsers }: Readonly<Props>) {
  const { t } = useTranslation();
  const { area, can_manage: manage } = map;
  if (map.status !== 'READY') return null;
  return (
    <YStack {...SURFACE} gap="$3" testID="nearby-readiness">
      <Text fontWeight="700" fontSize="$5" role="heading">
        {t('strategic.nearby.readiness.title')}
      </Text>
      {area ? (
        <>
          <Level area={area} />
          {nearbyPillars(area).map(({ pillar, count, target }) => (
            <YStack key={pillar} gap="$1" testID={`nearby-pillar-${pillar}`}>
              <XStack justifyContent="space-between" gap="$2">
                <Text flex={1}>{t(NEARBY_PILLAR_KEY[pillar])}</Text>
                <Text fontWeight="700">
                  {t('strategic.nearby.readiness.ofTarget', { vars: { count, target } })}
                </Text>
              </XStack>
              <ProgressLine
                value={(count / target) * 100}
                label={t(NEARBY_PILLAR_KEY[pillar])}
                tone={count >= target ? 'success' : 'warning'}
              />
              <Text color="$muted" fontSize="$2">
                {detailOf(t, area, pillar)}
              </Text>
            </YStack>
          ))}
          {manage ? (
            <DuncitButton
              label={t('strategic.nearby.readiness.viewUsers')}
              size="sm"
              variant="outline"
              onPress={onUsers}
              testID="nearby-view-users"
            />
          ) : null}
          {area.city_only_users > 0 ? (
            <Text color="$muted" fontSize="$2" testID="nearby-city-only">
              {t('strategic.nearby.readiness.cityOnly', {
                count: area.city_only_users,
                vars: { city: area.city_only_city },
              })}
            </Text>
          ) : null}
          <ReadinessScale level={area.level} />
          <Text color="$muted" fontSize="$2">
            {t('strategic.nearby.readiness.asOn', {
              vars: { date: formatDateTime(area.counted_at) },
            })}
          </Text>
        </>
      ) : (
        <Text>{t('strategic.nearby.readiness.notCounted')}</Text>
      )}
    </YStack>
  );
}
