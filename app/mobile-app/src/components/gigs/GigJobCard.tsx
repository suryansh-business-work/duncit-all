import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack } from 'tamagui';
import {
  gigBudgetText,
  gigEventTypeKey,
  gigPlaceText,
  gigPosterRoleKey,
  gigRolesText,
  gigStatusKey,
  type GigJobRow,
} from '@duncit/utils';
import { PRESS_STYLE } from '@duncit/buttons-native';

import { SurfaceCard } from '@/components/SurfaceCard';
import { useDateFormat } from '@/hooks/useDateFormat';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';
import { GigIconTile } from './GigIconTile';
import { gigCategoryIcon } from './gigIcons';
import { GigPill } from './GigPill';

/** One gig on the board or in My posts. mWeb twin: @duncit/gig-jobs GigJobCard. */
export function GigJobCard({ job, onOpen }: Readonly<{ job: GigJobRow; onOpen: () => void }>) {
  const { t } = useTranslation();
  const fmt = useDateFormat();
  const { muted } = useThemeColors();
  const date = job.event_date
    ? fmt.formatDay(job.event_date.slice(0, 10))
    : t('gigJobs.card.noDate');

  return (
    <YStack
      onPress={onOpen}
      role="button"
      tabIndex={0}
      aria-label={job.title}
      pressStyle={PRESS_STYLE.control}
      testID={`gig-card-${job.id}`}
    >
      <SurfaceCard gap={12}>
        <XStack gap={12} alignItems="flex-start">
          <GigIconTile icon={gigCategoryIcon(job.category_title)} />
          <YStack flex={1} gap={2}>
            <Text fontSize={15} fontWeight="700" color="$color">
              {job.title}
            </Text>
            <Text fontSize={13} color="$muted">
              {t('gigJobs.card.postedBy', {
                vars: { name: job.poster_name, role: t(gigPosterRoleKey(job.poster_role)) },
              })}
            </Text>
            <Text fontSize={12} color="$muted">
              {t(gigEventTypeKey(job.event_type))} · {job.category_title}
            </Text>
          </YStack>
          <YStack gap={4} alignItems="flex-end">
            {job.status === 'OPEN' ? null : <GigPill label={t(gigStatusKey(job.status))} />}
            {job.is_mine ? <GigPill label={t('gigJobs.card.mine')} /> : null}
            {job.viewer_interested ? <GigPill label={t('gigJobs.card.shared')} done /> : null}
          </YStack>
        </XStack>
        <XStack gap={16} flexWrap="wrap" alignItems="center">
          <XStack gap={4} alignItems="center">
            <MaterialIcons name="event" size={16} color={muted} />
            <Text fontSize={13} color="$muted">
              {date}
            </Text>
          </XStack>
          <XStack gap={4} alignItems="center">
            <MaterialIcons name="place" size={16} color={muted} />
            <Text fontSize={13} color="$muted">
              {gigPlaceText(job)}
            </Text>
          </XStack>
        </XStack>
        <XStack gap={8} flexWrap="wrap" alignItems="center">
          <Text fontSize={16} fontWeight="700" color="$color">
            {gigBudgetText(job.budget) ?? t('gigJobs.card.budgetOpen')}
          </Text>
          <Text flex={1} minWidth={80} fontSize={13} color="$muted" numberOfLines={1}>
            {gigRolesText(job.roles)}
          </Text>
          <Text fontSize={12.5} color="$muted">
            {t('gigJobs.card.openings', { count: job.openings })} ·{' '}
            {t('gigJobs.card.interested', { count: job.interest_count })}
          </Text>
        </XStack>
      </SurfaceCard>
    </YStack>
  );
}
