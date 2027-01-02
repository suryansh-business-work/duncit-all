import { useState } from 'react';
import { Stack } from '@mui/material';
import EventBusyOutlinedIcon from '@mui/icons-material/EventBusyOutlined';
import SectionHeader from '../../components/SectionHeader';
import EmptyState from '../../components/EmptyState';
import { clubPodPhase, type ClubPodPhase } from '../../utils/clubPodPhase';
import { useTranslation } from '../../i18n/useTranslation';
import ClubPodRow from '../home-page/ClubPodRow';

/** How many of a group's pods show before "See all". */
const SHOWN = 3;

interface Props {
  pods: any[];
  onOpen: (id: string) => void;
}

const GROUPS: ReadonlyArray<readonly [ClubPodPhase, string]> = [
  ['SOON', 'mweb.clubDetails.happeningSoon'],
  ['UPCOMING', 'mweb.common.upcoming'],
  ['PREVIOUS', 'mweb.common.previous'],
];

function PodGroup({ title, pods, onOpen }: Readonly<Props & { title: string }>) {
  const { t } = useTranslation();
  const [all, setAll] = useState(false);
  if (pods.length === 0) return null;
  const more = !all && pods.length > SHOWN;
  return (
    <Stack data-testid={`club-pods-schedule-rail-${title}`} spacing={0.5}>
      <SectionHeader
        testId={`club-pods-schedule-rail-${title}-header`}
        title={title}
        actionLabel={more ? t('mweb.home.seeAll') : undefined}
        onAction={() => setAll(true)}
      />
      {(more ? pods.slice(0, SHOWN) : pods).map((pod) => (
        <ClubPodRow key={pod.id} flush pod={pod} detail={pod.locality} onOpen={() => onOpen(pod.id)} />
      ))}
    </Stack>
  );
}

/** Pods Schedule segment — Happening Soon / Upcoming / Previous, each a list of date rows. */
export default function ClubPodsScheduleSection({ pods, onOpen }: Readonly<Props>) {
  const { t } = useTranslation();
  const byPhase = (phase: ClubPodPhase) =>
    pods.filter((pod) => clubPodPhase(pod.pod_date_time, pod.pod_end_date_time) === phase);

  if (pods.length === 0) {
    return <EmptyState testId="club-no-pods" icon={<EventBusyOutlinedIcon />} title={t('mweb.clubDetails.noPodsScheduledForThisClub')} />;
  }

  return (
    <Stack data-testid="club-pods-schedule" spacing={3}>
      {GROUPS.map(([phase, titleKey]) => (
        <PodGroup key={phase} title={t(titleKey)} pods={byPhase(phase)} onOpen={onOpen} />
      ))}
    </Stack>
  );
}
