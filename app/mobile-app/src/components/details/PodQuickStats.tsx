import { Text, YStack } from 'tamagui';

import { SurfaceCard } from '@/components/SurfaceCard';
import { useTranslation } from '@/hooks/useTranslation';
import { TourAnchor } from '@/tours/TourAnchor';

/** A spot count this low is worth a second look before booking. */
const FEW_SPOTS = 3;

interface StatProps {
  label: string;
  value: number | string;
  warn?: boolean;
  testID: string;
}

function Stat({ label, value, warn, testID }: Readonly<StatProps>) {
  return (
    <YStack flex={1} testID={testID}>
      <Text fontSize={12} fontWeight="500" color="$muted">
        {label}
      </Text>
      <Text fontSize={20} fontWeight="600" color={warn ? '$warning' : '$color'}>
        {value}
      </Text>
    </YStack>
  );
}

interface Props {
  spotsTaken: number;
  spotsTotal: number;
  /** The pod is over: no spot can be booked, so one stat says how many joined. */
  isExpired?: boolean;
}

/**
 * How full the pod is, at a glance: people in beside spots left. Once the pod is
 * over the pair becomes one "Joined" stat out of the capacity — just the count
 * when the pod had no limit, where "1 of 1" would be a lie. RN twin of mWeb's
 * PodQuickStats.
 */
export function PodQuickStats({ spotsTaken, spotsTotal, isExpired = false }: Readonly<Props>) {
  const { t } = useTranslation();
  const hasSpots = spotsTotal > 0;
  const remaining = hasSpots ? Math.max(spotsTotal - spotsTaken, 0) : 0;

  if (isExpired) {
    const joined = hasSpots
      ? t('mweb.podDetails.joinedOfCapacity', {
          vars: { count: spotsTaken, total: spotsTaken + remaining },
        })
      : spotsTaken;
    return (
      <SurfaceCard flexDirection="row" paddingVertical={12}>
        <TourAnchor tour="pod-details" anchor="pod-spots" style={{ flex: 1 }}>
          <Stat
            testID="pod-info-joined-stat"
            label={t('mweb.podDetails.joinedStat')}
            value={joined}
          />
        </TourAnchor>
      </SurfaceCard>
    );
  }

  return (
    <SurfaceCard flexDirection="row" gap={16} paddingVertical={12}>
      <Stat
        testID="pod-info-attendees-stat"
        label={t('mweb.podDetails.peopleIn')}
        value={spotsTaken}
      />
      <YStack width={1} alignSelf="stretch" backgroundColor="$borderColor" />
      {/* Half of a two-stat row, so the wrapper has to carry the flex on. */}
      <TourAnchor tour="pod-details" anchor="pod-spots" style={{ flex: 1 }}>
        <Stat
          testID="pod-info-spots-left-stat"
          label={t('mweb.podDetails.spotsLeft')}
          value={remaining}
          warn={hasSpots && remaining <= FEW_SPOTS}
        />
      </TourAnchor>
    </SurfaceCard>
  );
}
