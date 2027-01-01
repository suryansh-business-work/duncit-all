import { Text, XStack, YStack } from 'tamagui';
import { gigEventTypeKey, gigPosterRoleKey, gigStatusKey, type GigJob } from '@duncit/utils';

import { useTranslation } from '@/hooks/useTranslation';
import { GigPill } from './GigPill';

/** What the gig is: its kind and status, the title, and who posted it. mWeb twin: GigJobSummary. */
export function GigJobSummary({ job }: Readonly<{ job: GigJob }>) {
  const { t } = useTranslation();

  return (
    <YStack gap={8}>
      <XStack gap={8} flexWrap="wrap">
        <GigPill label={job.category_title} />
        <GigPill label={t(gigEventTypeKey(job.event_type))} />
        <GigPill label={t(gigStatusKey(job.status))} done={job.status === 'OPEN'} />
      </XStack>
      <Text fontSize={22} fontWeight="700" color="$color" role="heading">
        {job.title}
      </Text>
      <Text fontSize={13} color="$muted">
        {t('gigJobs.card.postedBy', {
          vars: { name: job.poster_name, role: t(gigPosterRoleKey(job.poster_role)) },
        })}
      </Text>
    </YStack>
  );
}
