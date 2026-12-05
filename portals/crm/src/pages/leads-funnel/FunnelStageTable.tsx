import { useMemo } from 'react';
import { Box } from '@mui/material';
import { useTranslation } from '@duncit/shell';
import { SectionCard } from '@duncit/ui';
import type { FunnelStage } from '../../api/leadStages.gql';
import AnalyticsTable from '../lead-quality-analytics/AnalyticsTable';
import { funnelStageColumns } from './funnelColumns';

const stageId = (row: FunnelStage) => row.name;
const stageSearch = (row: FunnelStage) => row.name;

/** The funnel's numbers as a table, in funnel order until a column is sorted. */
export default function FunnelStageTable({ stages }: Readonly<{ stages: readonly FunnelStage[] }>) {
  const { t } = useTranslation();
  const columns = useMemo(() => funnelStageColumns(t), [t]);
  return (
    <SectionCard title={t('crmFunnel.funnel.table.title')}>
      <Box data-testid="funnel-stage-table">
        <AnalyticsTable<FunnelStage>
          tableId="crm-leads-funnel-stages"
          ariaLabel={t('crmFunnel.funnel.table.title')}
          rows={stages}
          columns={columns}
          getRowId={stageId}
          searchOf={stageSearch}
          emptyText={t('crmFunnel.funnel.empty')}
        />
      </Box>
    </SectionCard>
  );
}
