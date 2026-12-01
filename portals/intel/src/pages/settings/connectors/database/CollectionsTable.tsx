import { useMemo, useState, type RefObject } from 'react';
import { useApolloClient } from '@apollo/client/react';
import { Box, Chip, Typography } from '@mui/material';
import type { IntelDatabaseCollection } from '@duncit/gql-types';
import { useTranslation } from '@duncit/app-settings';
import { DuncitTable, useApolloTableFetch, type DuncitColumn } from '@duncit/table';
import { formatBytes } from '@duncit/utils';
import { INTEL_DATABASE_COLLECTIONS } from '../../../../graphql/database';
import IndexesDrawer from './IndexesDrawer';

type Translate = ReturnType<typeof useTranslation>['t'];
type CountField = 'documents' | 'indexes';
type BytesField = 'dataBytes' | 'storageBytes' | 'indexBytes' | 'avgDocumentBytes';

const rowId = (row: IntelDatabaseCollection) => row.name;

/** Sorted and filtered on the raw number, shown grouped or human-readable. */
const countColumn = (field: CountField, headerName: string): DuncitColumn<IntelDatabaseCollection> => ({ field, headerName, type: 'number', width: 130, valueGetter: (r) => r[field], cellRenderer: (r) => r[field].toLocaleString() });
const bytesColumn = (field: BytesField, headerName: string): DuncitColumn<IntelDatabaseCollection> => ({ field, headerName, type: 'number', width: 140, valueGetter: (r) => r[field], cellRenderer: (r) => formatBytes(r[field]) });

/** Why Intel never reads a collection (literal keys for the translation gate). */
const PROTECTED_KEYS: Record<string, string> = {
  SIGN_IN: 'intel.settings.connectors.db.protected.SIGN_IN',
  SECRET: 'intel.settings.connectors.db.protected.SECRET',
  PAYMENT: 'intel.settings.connectors.db.protected.PAYMENT',
  STAFF: 'intel.settings.connectors.db.protected.STAFF',
  IDENTITY: 'intel.settings.connectors.db.protected.IDENTITY',
  PRIVATE: 'intel.settings.connectors.db.protected.PRIVATE',
  SYSTEM: 'intel.settings.connectors.db.protected.SYSTEM',
};

function AccessChip({ row }: Readonly<{ row: IntelDatabaseCollection }>) {
  const { t } = useTranslation();
  const protectedKey = row.protected_reason ? PROTECTED_KEYS[row.protected_reason] : undefined;
  if (protectedKey) return <Chip size="small" color="warning" variant="outlined" label={t(protectedKey)} />;
  if (row.permitted) return <Chip size="small" color="success" label={t('intel.settings.connectors.db.allowed')} />;
  return <Chip size="small" variant="outlined" label={t('intel.settings.connectors.db.notAllowed')} />;
}

const buildColumns = (t: Translate): DuncitColumn<IntelDatabaseCollection>[] => [
  { field: 'name', headerName: t('intel.settings.connectors.db.colCollection'), type: 'text', flex: 1, minWidth: 220, valueGetter: (r) => r.name },
  countColumn('documents', t('intel.settings.connectors.db.documents')),
  bytesColumn('dataBytes', t('intel.settings.connectors.db.data')),
  bytesColumn('storageBytes', t('intel.settings.connectors.db.colOnDisk')),
  countColumn('indexes', t('intel.settings.connectors.db.indexes')),
  bytesColumn('indexBytes', t('intel.settings.connectors.db.colIndexSize')),
  bytesColumn('avgDocumentBytes', t('intel.settings.connectors.db.colAverage')),
  {
    field: 'permitted',
    headerName: t('intel.settings.connectors.db.colAllowed'),
    type: 'boolean',
    width: 260,
    valueGetter: (r) => r.permitted,
    cellRenderer: (r) => <AccessChip row={r} />,
  },
];

interface Props {
  connectorId: string;
  database: string;
  refetchRef: RefObject<(() => void) | null>;
}

/** Every collection of one connected database, largest on disk first; a row opens its indexes. */
export default function CollectionsTable({ connectorId, database, refetchRef }: Readonly<Props>) {
  const { t } = useTranslation();
  const client = useApolloClient();
  // The name stays while the panel slides shut, so its title does not go blank.
  const [collection, setCollection] = useState('');
  const [open, setOpen] = useState(false);
  const columns = useMemo(() => buildColumns(t), [t]);
  const fetchRows = useApolloTableFetch<IntelDatabaseCollection>(client, INTEL_DATABASE_COLLECTIONS, 'intelDatabaseCollectionsTable', { extraVariables: { id: connectorId } }, [connectorId]);
  return (
    <Box sx={{ pt: 1 }}>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>{t('intel.settings.connectors.db.tableHint')}</Typography>
      <DuncitTable<IntelDatabaseCollection>
        ariaLabel={t('intel.settings.connectors.db.table', { vars: { name: database } })}
        tableId={`intel-database-collections-${connectorId}`}
        columns={columns}
        fetchRows={fetchRows}
        getRowId={rowId}
        onRowClick={(row) => {
          setCollection(row.name);
          setOpen(true);
        }}
        emptyText={t('intel.settings.connectors.db.noCollections')}
        searchPlaceholder={t('intel.settings.connectors.db.searchCollections')}
        defaultSort={{ field: 'storageBytes', dir: 'desc' }}
        defaultPageSize={10}
        refetchRef={refetchRef}
      />
      <IndexesDrawer connectorId={connectorId} database={database} collection={collection} open={open} onClose={() => setOpen(false)} />
    </Box>
  );
}
