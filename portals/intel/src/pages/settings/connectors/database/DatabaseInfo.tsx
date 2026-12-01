import { useRef, useState } from 'react';
import { useQuery } from '@apollo/client/react';
import { Alert, Box, Button, Collapse, Skeleton, Stack, Typography } from '@mui/material';
import type { IntelConnector, TechDatabaseStorage } from '@duncit/gql-types';
import { useTranslation } from '@duncit/app-settings';
import { fireAndForget } from '@duncit/logs';
import { StatCard } from '@duncit/ui';
import { formatBytes } from '@duncit/utils';
import { INTEL_DATABASE_INFO, type DatabaseInfoData } from '../../../../graphql/database';
import { intelLog } from '../../../../lib/logger';
import { relativeTime } from '../../../../lib/time';
import CollectionsTable from './CollectionsTable';

interface Tile {
  key: string;
  label: string;
  value: string;
  hint: string;
}

function Tiles({ storage: s, permitted, name }: Readonly<{ storage: TechDatabaseStorage; permitted: number; name: string }>) {
  const { t } = useTranslation();
  const tiles: Tile[] = [
    { key: 'size', label: t('intel.settings.connectors.db.size'), value: formatBytes(s.totalBytes), hint: t('intel.settings.connectors.db.sizeHint', { vars: { data: formatBytes(s.storageBytes), indexes: formatBytes(s.indexBytes) } }) },
    { key: 'collections', label: t('intel.settings.connectors.db.collections'), value: s.collections.toLocaleString(), hint: t('intel.settings.connectors.db.collectionsHint', { vars: { count: permitted } }) },
    { key: 'documents', label: t('intel.settings.connectors.db.documents'), value: s.documents.toLocaleString(), hint: t('intel.settings.connectors.db.documentsHint', { vars: { size: formatBytes(s.avgDocumentBytes) } }) },
    { key: 'data', label: t('intel.settings.connectors.db.data'), value: formatBytes(s.dataBytes), hint: t('intel.settings.connectors.db.dataHint', { vars: { size: formatBytes(s.storageBytes) } }) },
    { key: 'indexes', label: t('intel.settings.connectors.db.indexes'), value: s.indexes.toLocaleString(), hint: t('intel.settings.connectors.db.indexesHint', { vars: { size: formatBytes(s.indexBytes) } }) },
  ];
  return (
    <Box
      role="group"
      aria-label={t('intel.settings.connectors.db.stats', { vars: { name } })}
      sx={{ display: 'grid', gap: 1.5, gridTemplateColumns: { xs: 'repeat(2, 1fr)', md: 'repeat(5, 1fr)' } }}
    >
      {tiles.map((tile) => (
        <StatCard key={tile.key} label={tile.label} value={tile.value} hint={tile.hint} labelVariant="caption" valueVariant="h6" contentSx={{ p: 1.5, '&:last-child': { pb: 1.5 } }} testId={`intel-db-${tile.key}`} />
      ))}
    </Box>
  );
}

interface Props {
  connector: IntelConnector;
  /** How many collections this connector permits, shown beside how many there are. */
  permitted: number;
}

/** One database card's live numbers — size, collections, documents, data and indexes — and, on demand, every collection with its indexes. */
export default function DatabaseInfo({ connector, permitted }: Readonly<Props>) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const refetchTable = useRef<(() => void) | null>(null);
  const { data, error, loading, refetch } = useQuery<DatabaseInfoData>(INTEL_DATABASE_INFO, { variables: { id: connector.id }, fetchPolicy: 'cache-and-network' });
  const info = data?.intelDatabaseInfo;
  const refresh = () => {
    refetchTable.current?.();
    fireAndForget(refetch(), intelLog, '/setting', 'DatabaseInfo');
  };
  const retry = <Button color="inherit" size="small" onClick={refresh}>{t('intel.common.retry')}</Button>;
  const panelId = `intel-db-collections-${connector.id}`;

  return (
    <Stack spacing={1} sx={{ mt: 1.5 }}>
      {error && <Alert severity="error" action={retry}>{t('intel.settings.connectors.db.loadFailed')}</Alert>}
      {loading && !info && <Skeleton variant="rounded" height={96} />}
      {info?.error && <Alert severity="warning" action={retry}>{t('intel.settings.connectors.db.refused', { vars: { reason: info.error } })}</Alert>}
      {info?.storage && (
        <>
          <Tiles storage={info.storage} permitted={permitted} name={info.database} />
          <Stack direction="row" spacing={1} useFlexGap sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
            <Button size="small" variant="outlined" aria-expanded={open} aria-controls={panelId} onClick={() => setOpen((v) => !v)}>
              {open ? t('intel.settings.connectors.db.hideCollections') : t('intel.settings.connectors.db.showCollections')}
            </Button>
            <Button size="small" disabled={loading} onClick={refresh}>{t('intel.settings.connectors.db.refresh')}</Button>
            <Typography variant="caption" color="text.secondary">{t('intel.settings.connectors.db.updated', { vars: { when: relativeTime(info.collected_at, t) } })}</Typography>
          </Stack>
          <Box id={panelId}>
            <Collapse in={open} unmountOnExit>
              <CollectionsTable key={connector.config} connectorId={connector.id} database={info.database} refetchRef={refetchTable} />
            </Collapse>
          </Box>
        </>
      )}
    </Stack>
  );
}
