import { Stack, Typography } from '@mui/material';
import type { DuncitColumn } from '@duncit/table';
import type { Translate } from '@duncit/shell';
import type { FunnelStage } from '../../api/leadStages.gql';
import StageToneDot from '../../components/StageToneDot';
import { oneDecimal, percentText } from './funnelFormat';

const number = (field: keyof FunnelStage, headerName: string): DuncitColumn<FunnelStage> => ({ field, headerName, type: 'number', width: 120 });

/** Stage by stage: every number one funnel step stands for. */
export const funnelStageColumns = (t: Translate): DuncitColumn<FunnelStage>[] => [
  {
    field: 'name',
    headerName: t('crmFunnel.funnel.table.stage'),
    type: 'text',
    flex: 1,
    minWidth: 180,
    sortable: false,
    cellRenderer: (row) => (
      <Stack direction="row" spacing={1} sx={{ alignItems: 'center', minWidth: 0 }}>
        <StageToneDot tone={row.tone} />
        <Typography variant="body2" noWrap sx={{ fontWeight: 600 }}>
          {row.name}
        </Typography>
      </Stack>
    ),
  },
  {
    field: 'phase',
    headerName: t('crmFunnel.funnel.table.phase'),
    type: 'enum',
    options: [
      { value: 'MARKETING', label: t('crmFunnel.phase.MARKETING') },
      { value: 'SALES', label: t('crmFunnel.phase.SALES') },
    ],
    width: 130,
    valueGetter: (row) => t(`crmFunnel.phase.${row.phase}`),
  },
  number('current', t('crmFunnel.funnel.table.current')),
  number('reached', t('crmFunnel.funnel.table.reached')),
  {
    field: 'conversion_from_previous',
    headerName: t('crmFunnel.funnel.table.conversion'),
    type: 'number',
    width: 130,
    valueGetter: (row) => percentText(t, row.conversion_from_previous),
  },
  number('drop_off', t('crmFunnel.funnel.table.dropOff')),
  number('lost_here', t('crmFunnel.funnel.table.lostHere')),
  number('stale', t('crmFunnel.funnel.table.stale')),
  {
    field: 'avg_days_in_stage',
    headerName: t('crmFunnel.funnel.table.avgDays'),
    type: 'number',
    width: 120,
    valueGetter: (row) => (typeof row.avg_days_in_stage === 'number' ? String(oneDecimal(row.avg_days_in_stage)) : t('crmFunnel.common.noValue')),
  },
  {
    field: 'probability',
    headerName: t('crmFunnel.funnel.table.winChance'),
    type: 'number',
    width: 120,
    valueGetter: (row) => t('crmFunnel.common.percent', { vars: { value: row.probability } }),
  },
];
