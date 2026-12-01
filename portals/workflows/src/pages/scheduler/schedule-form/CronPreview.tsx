import { useQuery } from '@apollo/client/react';
import { Alert, Stack, Typography } from '@mui/material';
import { useDateFormat } from '@duncit/app-settings';
import { useTranslation } from '@duncit/shell';
import { useDebouncedValue } from '@duncit/ui';
import { CRON_PREVIEW } from '../../../graphql/operations';
import { errorMessage } from '../../../lib/format';

interface Props {
  cron: string;
  timezone: string;
}

/** The next moments a schedule names, or why the server does not take it. */
export default function CronPreview({ cron, timezone }: Readonly<Props>) {
  const { t } = useTranslation();
  const { formatDateTime } = useDateFormat();
  const asked = useDebouncedValue(cron, 400);
  const { data, error } = useQuery<{ workflowCronPreview: { timezone: string; next: string[] } }>(CRON_PREVIEW, { variables: { cron: asked, timezone: timezone || null }, skip: !asked });
  if (error) return <Alert severity="error">{errorMessage(error, t('workflows.schedule.cronFormat'))}</Alert>;
  if (!data) return null;
  const { next, timezone: zone } = data.workflowCronPreview;
  return (
    <Stack spacing={0.25} data-testid="workflow-cron-preview">
      <Typography variant="overline">{`${t('workflows.schedule.next')} (${zone})`}</Typography>
      {next.map((moment) => (
        <Typography key={moment} variant="body2">
          {formatDateTime(new Date(moment))}
        </Typography>
      ))}
    </Stack>
  );
}
