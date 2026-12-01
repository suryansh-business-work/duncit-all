import { useCallback, useMemo } from 'react';
import { Stack } from '@mui/material';
import { DuncitTable } from '@duncit/table';
import { PageHeader } from '@duncit/ui';
import { useTranslation } from '@duncit/app-settings';
import { useOpenParam } from '../studio/useOpenParam';
import { buildRenderColumns } from './columns';
import type { RenderRow } from './queries';
import RenderDrawer from './RenderDrawer';
import { useRendersTable } from './useRendersTable';

const getRowId = (row: RenderRow) => row.id;

/** Tech → App Web Simulator → Render Queue: videos being made, and the finished ones. `?render=` opens one. */
export default function RendersPage() {
  const { t } = useTranslation();
  const { fetchRows, refetchRef } = useRendersTable();
  const { id, open, close } = useOpenParam('render');
  const columns = useMemo(() => buildRenderColumns(t), [t]);
  const openRow = useCallback((row: RenderRow) => open(row.id), [open]);
  const reload = useCallback(() => refetchRef.current?.(), [refetchRef]);

  return (
    <Stack spacing={3}>
      <PageHeader title={t('simulator.nav.renders')} subtitle={t('simulatorStudio.renders.subtitle')} />
      <DuncitTable<RenderRow>
        ariaLabel={t('simulator.nav.renders')}
        tableId="tech-simulator-renders"
        columns={columns}
        fetchRows={fetchRows}
        getRowId={getRowId}
        refetchRef={refetchRef}
        onRowClick={openRow}
        emptyText={t('simulatorStudio.renders.empty')}
        defaultSort={{ field: 'created_at', dir: 'desc' }}
        searchPlaceholder={t('simulatorStudio.renders.search')}
      />
      <RenderDrawer id={id} onClose={close} onChanged={reload} />
    </Stack>
  );
}
