import { useQuery } from '@apollo/client/react';
import { Chip, Stack, Tooltip, Typography } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';
import PlatformIcon from '../PlatformIcon';
import { PLATFORM_LABEL } from '../copy';
import { SOCIAL_WEEKLY_GOALS, type GoalProgressRow } from './queries';

/** This week against each network's goal. Nothing while there are no goals, or when they cannot be read: the calendar itself is what matters here. */
export default function GoalProgress() {
  const { t } = useTranslation();
  const { data } = useQuery<{ socialWeeklyGoals: GoalProgressRow[] }>(SOCIAL_WEEKLY_GOALS, { fetchPolicy: 'cache-and-network' });
  const goals = data?.socialWeeklyGoals ?? [];
  if (goals.length === 0) return null;
  return (
    <Stack direction="row" spacing={1} useFlexGap sx={{ alignItems: 'center', flexWrap: 'wrap' }} data-testid="planner-goals">
      <Typography variant="caption" sx={{ color: 'text.secondary', fontWeight: 600 }}>
        {t('marketing.planner.goals')}
      </Typography>
      {goals.map(({ platform, goal, published, planned }) => (
        <Tooltip key={platform} title={t('marketing.planner.goalPlanned', { count: planned })} describeChild>
          <Chip
            size="small"
            variant="outlined"
            color={published >= goal ? 'success' : 'default'}
            icon={<PlatformIcon platform={platform} fontSize="small" />}
            label={t('marketing.planner.goalProgress', { vars: { network: t(PLATFORM_LABEL[platform]), published, goal } })}
          />
        </Tooltip>
      ))}
    </Stack>
  );
}
