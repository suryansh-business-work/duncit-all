import { useState } from 'react';
import { YStack } from 'tamagui';

import { EmptyState } from '@/components/EmptyState';
import { ClubPodRow } from '@/components/home/ClubPodRow';
import { SectionHeader } from '@/components/SectionHeader';
import type { ClubPod } from '@/hooks/useDetails';
import { useTranslation } from '@/hooks/useTranslation';
import { clubPodPhase, type ClubPodPhase } from '@/utils/club-detail';

/** How many of a group's pods show before "See all". */
const SHOWN = 3;

const GROUPS: readonly (readonly [ClubPodPhase, string])[] = [
  ['SOON', 'mweb.clubDetails.happeningSoon'],
  ['UPCOMING', 'mweb.common.upcoming'],
  ['PREVIOUS', 'mweb.common.previous'],
];

interface Props {
  pods: ClubPod[];
  onOpenPod: (pod: ClubPod) => void;
}

function PodGroup({
  phase,
  title,
  pods,
  onOpenPod,
}: Readonly<Props & { phase: ClubPodPhase; title: string }>) {
  const { t } = useTranslation();
  const [all, setAll] = useState(false);
  if (pods.length === 0) return null;
  const more = !all && pods.length > SHOWN;
  return (
    <YStack gap={4} testID={`club-pods-schedule-rail-${phase}`}>
      <SectionHeader
        title={title}
        actionLabel={more ? t('mweb.home.seeAll') : undefined}
        onAction={() => setAll(true)}
        actionTestID={`club-pods-schedule-rail-${phase}-all`}
      />
      {(more ? pods.slice(0, SHOWN) : pods).map((pod) => (
        <ClubPodRow
          key={pod.id}
          flush
          pod={pod}
          detail={pod.locality}
          onPress={() => onOpenPod(pod)}
        />
      ))}
    </YStack>
  );
}

/** Pods Schedule segment — Happening Soon / Upcoming / Previous, each a list of
 * date rows. mWeb twin: ClubPodsScheduleSection. */
export function ClubPodsSchedule({ pods, onOpenPod }: Readonly<Props>) {
  const { t } = useTranslation();
  if (pods.length === 0) {
    return (
      <EmptyState
        testID="club-no-pods"
        icon="event-busy"
        title={t('mweb.clubDetails.noPodsScheduledForThisClub')}
      />
    );
  }
  return (
    <YStack gap={24} testID="club-pods-schedule">
      {GROUPS.map(([phase, titleKey]) => (
        <PodGroup
          key={phase}
          phase={phase}
          title={t(titleKey)}
          pods={pods.filter(
            (pod) => clubPodPhase(pod.pod_date_time, pod.pod_end_date_time) === phase,
          )}
          onOpenPod={onOpenPod}
        />
      ))}
    </YStack>
  );
}
