import { Grid } from '@mui/material';
import AccountTreeOutlinedIcon from '@mui/icons-material/AccountTreeOutlined';
import BoltIcon from '@mui/icons-material/Bolt';
import CheckCircleOutlinedIcon from '@mui/icons-material/CheckCircleOutlined';
import HowToRegIcon from '@mui/icons-material/HowToReg';
import InboxOutlinedIcon from '@mui/icons-material/InboxOutlined';
import PlayCircleOutlinedIcon from '@mui/icons-material/PlayCircleOutlined';
import PsychologyIcon from '@mui/icons-material/Psychology';
import TimerOutlinedIcon from '@mui/icons-material/TimerOutlined';
import { useTranslation } from '@duncit/shell';
import { StatCard } from '@duncit/ui';
import { formatCount, formatDuration, formatRate } from '../../lib/format';
import type { Dashboard } from '../../lib/types';

/** The figures of the window. What nobody measured is said so, never drawn as zero. */
export default function KpiStrip({ dashboard }: Readonly<{ dashboard: Dashboard }>) {
  const { t, locale } = useTranslation();
  const { totals, decisions } = dashboard;
  const tiles = [
    { key: 'runs', label: t('workflows.dashboard.runs'), value: formatCount(totals.runs, locale), icon: <PlayCircleOutlinedIcon />, to: '/runs' },
    { key: 'success', label: t('workflows.dashboard.successRate'), value: formatRate(totals.success_rate, t), icon: <CheckCircleOutlinedIcon />, to: '/runs' },
    { key: 'empty', label: t('workflows.dashboard.noOutput'), value: formatCount(totals.no_output, locale), icon: <InboxOutlinedIcon />, to: '/runs' },
    { key: 'time', label: t('workflows.dashboard.averageTime'), value: formatDuration(totals.average_ms, t), icon: <TimerOutlinedIcon />, to: '/runs' },
    { key: 'changes', label: t('workflows.dashboard.changes'), value: formatCount(totals.changes, locale), icon: <BoltIcon />, to: '/runs' },
    { key: 'waiting', label: t('workflows.dashboard.waiting'), value: formatCount(dashboard.approvals_waiting, locale), icon: <HowToRegIcon />, to: '/approvals' },
    {
      key: 'active',
      label: t('workflows.dashboard.active'),
      value: formatCount(dashboard.workflows_active, locale),
      hint: t('workflows.dashboard.ofTotal', { vars: { total: dashboard.workflows_total } }),
      icon: <AccountTreeOutlinedIcon />,
      to: '/workflows',
    },
    {
      key: 'accuracy',
      label: t('workflows.dashboard.accuracy'),
      value: formatRate(decisions.accuracy, t),
      hint: t('workflows.dashboard.reviewed', { vars: { count: decisions.pending } }),
      icon: <PsychologyIcon />,
      to: '/decisions',
    },
  ];
  return (
    <Grid container spacing={2} data-testid="workflow-kpis">
      {tiles.map(({ key, ...tile }) => (
        <Grid key={key} size={{ xs: 12, sm: 6, lg: 3 }}>
          <StatCard {...tile} />
        </Grid>
      ))}
    </Grid>
  );
}
