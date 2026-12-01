import { useCallback, useMemo, useRef } from 'react';
import { useApolloClient } from '@apollo/client/react';
import { Stack } from '@mui/material';
import { DuncitTable, useApolloTableFetch } from '@duncit/table';
import { PageHeader } from '@duncit/ui';
import { useTranslation } from '@duncit/app-settings';
import { useOpenParam } from '../studio/useOpenParam';
import { buildPublicationColumns } from './columns';
import PublicationDrawer from './PublicationDrawer';
import { PUBLICATIONS_TABLE, type PublicationRow } from './queries';

const getRowId = (row: PublicationRow) => row.id;

/** Tech → App Web Simulator → Publishing History: what was prepared, who approved it and where it went. `?publication=` opens one. */
export default function PublishingPage() {
  const { t } = useTranslation();
  const client = useApolloClient();
  const refetchRef = useRef<(() => void) | null>(null);
  const { id, open, close } = useOpenParam('publication');
  const fetchRows = useApolloTableFetch<PublicationRow>(client, PUBLICATIONS_TABLE, 'simulatorPublicationsTable');
  const columns = useMemo(() => buildPublicationColumns(t), [t]);
  const openRow = useCallback((row: PublicationRow) => open(row.id), [open]);
  const reload = useCallback(() => refetchRef.current?.(), []);

  return (
    <Stack spacing={3}>
      <PageHeader title={t('simulator.nav.publishing')} subtitle={t('simulatorStudio.publish.subtitle')} />
      <DuncitTable<PublicationRow>
        ariaLabel={t('simulator.nav.publishing')}
        tableId="tech-simulator-publications"
        columns={columns}
        fetchRows={fetchRows}
        getRowId={getRowId}
        refetchRef={refetchRef}
        onRowClick={openRow}
        emptyText={t('simulatorStudio.publish.empty')}
        defaultSort={{ field: 'created_at', dir: 'desc' }}
        searchPlaceholder={t('simulatorStudio.publish.search')}
      />
      <PublicationDrawer id={id} onClose={close} onChanged={reload} />
    </Stack>
  );
}
