import { Text, YStack } from 'tamagui';

import { useTranslation } from '@/hooks/useTranslation';
import { TourAnchor } from '@/tours/TourAnchor';

/** A spot count this low is worth a second look before booking. */
const FEW_SPOTS = 3;

interface Props {
  spotsTaken: number;
  spotsTotal: number;
  /** The pod is over: no spot can be booked, so it says how many joined. */
  isExpired?: boolean;
}

/**
 * How full the pod is, in one line of its ticket: who is going and the spots
 * left, which turn amber when only a few remain. Once the pod is over it says
 * who joined out of the capacity — just the count when the pod had no limit,
 * where "1 of 1" would be a lie. mWeb twin: PodQuickStats.
 */
export function PodQuickStats({ spotsTaken, spotsTotal, isExpired = false }: Readonly<Props>) {
  const { t } = useTranslation();
  const hasSpots = spotsTotal > 0;
  const remaining = Math.max(spotsTotal - spotsTaken, 0);

  if (isExpired) {
    const joined = hasSpots
      ? t('mweb.podDetails.joinedOfCapacity', {
          vars: { count: spotsTaken, total: spotsTaken + remaining },
        })
      : spotsTaken;
    return (
      <TourAnchor tour="pod-details" anchor="pod-spots">
        <Text
          testID="pod-info-joined-stat"
          fontSize={16}
          lineHeight={24}
          fontWeight="600"
          color="$color"
        >
          {t('mweb.podDetails.joinedStat')} {joined}
        </Text>
      </TourAnchor>
    );
  }

  const left =
    remaining === 1
      ? t('mweb.home.spotsLeftOne')
      : t('mweb.home.spotsLeftMany', { count: remaining });
  return (
    <TourAnchor tour="pod-details" anchor="pod-spots">
      <YStack flexDirection="row" flexWrap="wrap">
        <Text
          testID="pod-info-attendees-stat"
          fontSize={16}
          lineHeight={24}
          fontWeight="600"
          color="$color"
        >
          {t('mweb.podDetails.attendeesGoingNoTotal', { vars: { count: spotsTaken } })}
          {hasSpots ? ' · ' : null}
        </Text>
        {hasSpots ? (
          <Text
            testID="pod-info-spots-left-stat"
            fontSize={16}
            lineHeight={24}
            fontWeight="600"
            color={remaining <= FEW_SPOTS ? '$warning' : '$color'}
          >
            {left}
          </Text>
        ) : null}
      </YStack>
    </TourAnchor>
  );
}
