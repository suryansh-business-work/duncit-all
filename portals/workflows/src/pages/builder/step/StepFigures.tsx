import { useQuery } from '@apollo/client/react';
import { Link as RouterLink } from 'react-router';
import { Alert, Box, Grid, Link, Stack, Typography } from '@mui/material';
import { useDateFormat } from '@duncit/app-settings';
import { useTranslation } from '@duncit/shell';
import { QueryGuard, StatCard } from '@duncit/ui';
import { NODE_EXECUTIONS } from '../../../graphql/operations';
import { formatCount, formatDuration } from '../../../lib/format';
import type { NodeStats, RunStep } from '../../../lib/types';
import StepCard from '../../run/StepCard';

interface Props {
  workflowId: string;
  nodeId: string;
  stats: NodeStats | null;
}

function Figures({ stats }: Readonly<{ stats: NodeStats }>) {
  const { t, locale } = useTranslation();
  const { formatDateTime } = useDateFormat();
  const tiles = [
    { label: t('workflows.step.ran'), value: formatCount(stats.executions, locale) },
    { label: t('workflows.step.succeeded'), value: formatCount(stats.succeeded, locale) },
    { label: t('workflows.step.failed'), value: formatCount(stats.failed, locale) },
    { label: t('workflows.step.noOutput'), value: formatCount(stats.no_output, locale) },
    { label: t('workflows.step.average'), value: formatDuration(stats.average_ms, t) },
    { label: t('workflows.step.slowest'), value: formatDuration(stats.max_ms, t) },
    { label: t('workflows.step.changes'), value: formatCount(stats.changes, locale) },
    { label: t('workflows.step.tokens'), value: formatCount(stats.tokens_used, locale) },
  ];
  return (
    <Stack spacing={1.5}>
      <Grid container spacing={1}>
        {tiles.map((tile) => (
          <Grid key={tile.label} size={6}>
            <StatCard label={tile.label} value={tile.value} />
          </Grid>
        ))}
      </Grid>
      {stats.last_at ? (
        <Typography variant="caption" sx={{ color: 'text.secondary' }}>
          {`${t('workflows.step.lastRan')}: ${formatDateTime(new Date(stats.last_at))}`}
        </Typography>
      ) : null}
      {stats.last_error ? <Alert severity="error">{`${t('workflows.step.lastError')}: ${stats.last_error}`}</Alert> : null}
    </Stack>
  );
}

/** How often a step ran and how it went, and its last executions with what it was given and answered. */
export default function StepFigures({ workflowId, nodeId, stats }: Readonly<Props>) {
  const { t } = useTranslation();
  const { data, loading, error } = useQuery<{ workflowNodeExecutions: RunStep[] }>(NODE_EXECUTIONS, { variables: { workflow_id: workflowId, node_id: nodeId, limit: 20 }, fetchPolicy: 'cache-and-network' });
  const rows = data?.workflowNodeExecutions ?? [];
  if (!stats) return <Typography variant="body2">{t('workflows.step.noHistory')}</Typography>;
  return (
    <Stack spacing={2} data-testid="workflow-step-figures">
      <Figures stats={stats} />
      <Typography variant="overline">{t('workflows.step.history')}</Typography>
      <QueryGuard loading={loading && !data} error={error}>
        <Stack spacing={1}>
          {rows.map((step) => (
            <Box key={step.id}>
              <StepCard step={step} />
            </Box>
          ))}
          {rows.length ? (
            <Link component={RouterLink} to={`/runs?workflow=${workflowId}`}>
              {t('workflows.run.back')}
            </Link>
          ) : null}
        </Stack>
      </QueryGuard>
    </Stack>
  );
}
