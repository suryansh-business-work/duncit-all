import { Text, XStack, YStack } from 'tamagui';

import { StatStrip } from '@/components/club-admin/StatStrip';
import { useTranslation } from '@/hooks/useTranslation';
import type { StudioPod } from './studio-pods';

/** One labelled number on a pod row (spots, people, ticket price). */
function RowMetric({
  label,
  value,
  testID,
}: Readonly<{ label: string; value: string; testID: string }>) {
  return (
    <YStack testID={testID} flexBasis="30%" flexGrow={1} gap={1}>
      <Text fontSize={11} fontWeight="500" color="$muted" numberOfLines={1}>
        {label}
      </Text>
      <Text fontSize={13} fontWeight="600" color="$color" numberOfLines={1}>
        {value}
      </Text>
    </YStack>
  );
}

/**
 * How full a pod is and what a seat costs. A Club Studio row also carries the
 * door count, and shows its figures in one box.
 */
export function StudioPodNumbers({
  pod,
  price,
  testID,
}: Readonly<{ pod: StudioPod; price: string; testID: string }>) {
  const { t } = useTranslation();
  const { attendance } = pod;
  const spots = {
    testID: `${testID}-spots`,
    label: t('mweb.studioPods.spots'),
    value: `${pod.attendee_count} / ${pod.no_of_spots}`,
  };
  const people = {
    testID: `${testID}-people`,
    label: t('mweb.studioPods.people'),
    value: String(pod.pod_attendees.length),
  };
  const ticket = { testID: `${testID}-price`, label: t('mweb.studioPods.ticket'), value: price };

  if (attendance) {
    const attended = {
      testID: `${testID}-attended`,
      label: t('mweb.studioPods.attended'),
      value: attendance.recorded
        ? [attendance.attended_seats, attendance.booked_seats].join(' / ')
        : t('mweb.studioPods.attendedNone'),
    };
    return <StatStrip stats={[spots, attended, people, ticket]} />;
  }

  return (
    <XStack gap={8}>
      {[spots, people, ticket].map((metric) => (
        <RowMetric
          key={metric.testID}
          testID={metric.testID}
          label={metric.label}
          value={metric.value}
        />
      ))}
    </XStack>
  );
}
