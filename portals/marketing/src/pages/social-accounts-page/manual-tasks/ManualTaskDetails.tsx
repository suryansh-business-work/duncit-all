import { Link, Stack, Typography } from '@mui/material';
import { useDateFormat, useTranslation } from '@duncit/app-settings';
import { ACTION_LABEL } from '../manual-task-form';
import type { SocialManualTask } from './manualTasks.queries';

/** One label → value line; left out when there is nothing to show. */
function Line({ label, value }: Readonly<{ label: string; value: string }>) {
  if (!value) return null;
  return (
    <Stack spacing={0.25}>
      <Typography variant="caption" color="text.secondary">
        {label}
      </Typography>
      <Typography variant="body2" sx={{ whiteSpace: 'pre-wrap' }}>
        {value}
      </Typography>
    </Stack>
  );
}

/** What the task asks, on which account, who wrote it, and who closed it and why. */
export default function ManualTaskDetails({ task }: Readonly<{ task: SocialManualTask }>) {
  const { t } = useTranslation();
  const { formatDateTime } = useDateFormat();
  const when = (value: string | null) => (value ? formatDateTime(value) : '');
  return (
    <Stack spacing={1.5} data-testid="manual-task-details">
      <Line label={t('marketing.socialTasks.account')} value={task.account_name} />
      <Line label={t('marketing.socialTasks.action')} value={t(ACTION_LABEL[task.action])} />
      <Line label={t('marketing.socialTasks.highlight')} value={task.highlight} />
      {task.permalink && (
        <Link href={task.permalink} target="_blank" rel="noopener noreferrer">
          {t('marketing.socialTasks.openOnInstagram')}
        </Link>
      )}
      <Line label={t('marketing.socialTasks.instructions')} value={task.instructions} />
      <Line label={t('marketing.socialTasks.createdBy')} value={[task.created_by_name, when(task.created_at)].filter(Boolean).join(' · ')} />
      <Line label={t('marketing.socialTasks.closedBy')} value={[task.closed_by_name, when(task.closed_at)].filter(Boolean).join(' · ')} />
      <Line label={t('marketing.socialTasks.note')} value={task.note} />
    </Stack>
  );
}
