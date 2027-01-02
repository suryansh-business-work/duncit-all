import type { ReactNode } from 'react';
import { Text, XStack, YStack } from 'tamagui';
import { gigBudgetText, gigPlaceText, type GigJob } from '@duncit/utils';

import { SurfaceCard } from '@/components/SurfaceCard';
import { useDateFormat } from '@/hooks/useDateFormat';
import { useTranslation } from '@/hooks/useTranslation';
import { GigIconTile } from './GigIconTile';
import type { GigIconName } from './gigIcons';

function Fact({
  icon,
  label,
  value,
}: Readonly<{ icon: GigIconName; label: string; value: string }>) {
  return (
    <XStack width="50%" gap={10} alignItems="center" paddingRight={8}>
      <GigIconTile icon={icon} size={40} />
      <YStack flex={1}>
        <Text fontSize={12} color="$muted">
          {label}
        </Text>
        <Text fontSize={13.5} fontWeight="700" color="$color">
          {value}
        </Text>
      </YStack>
    </XStack>
  );
}

function Section({ title, children }: Readonly<{ title: string; children: ReactNode }>) {
  return (
    <SurfaceCard gap={10}>
      <Text fontSize={13.5} fontWeight="700" color="$color" role="heading">
        {title}
      </Text>
      {children}
    </SurfaceCard>
  );
}

/** Budget, openings, when and where as a grid, then the roles and the poster's words. mWeb twin: GigJobFacts. */
export function GigFacts({ job }: Readonly<{ job: GigJob }>) {
  const { t } = useTranslation();
  const fmt = useDateFormat();
  const when = job.event_date
    ? fmt.formatDay(job.event_date.slice(0, 10))
    : t('gigJobs.card.noDate');
  const where = [job.location, gigPlaceText(job)].filter(Boolean).join(', ');

  return (
    <YStack gap={14}>
      <SurfaceCard>
        <XStack flexWrap="wrap" rowGap={16}>
          <Fact
            icon="currency-rupee"
            label={t('gigJobs.detail.budget')}
            value={gigBudgetText(job.budget) ?? t('gigJobs.card.budgetOpen')}
          />
          <Fact icon="group" label={t('gigJobs.detail.openings')} value={String(job.openings)} />
          <Fact icon="event" label={t('gigJobs.detail.when')} value={when} />
          <Fact icon="place" label={t('gigJobs.detail.where')} value={where} />
        </XStack>
      </SurfaceCard>
      <Section title={t('gigJobs.detail.roles')}>
        <XStack gap={8} flexWrap="wrap">
          {job.roles.map((role) => (
            <XStack
              key={role}
              paddingHorizontal={12}
              paddingVertical={6}
              borderRadius={999}
              backgroundColor="$soft"
            >
              <Text fontSize={12.5} fontWeight="600" color="$color">
                {role}
              </Text>
            </XStack>
          ))}
        </XStack>
      </Section>
      {job.description ? (
        <Section title={t('gigJobs.detail.about')}>
          <Text fontSize={13.5} color="$color">
            {job.description}
          </Text>
        </Section>
      ) : null}
    </YStack>
  );
}
