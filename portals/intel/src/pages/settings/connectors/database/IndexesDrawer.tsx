import { useQuery } from '@apollo/client/react';
import { Alert, Button, Chip, Paper, Skeleton, Stack, Typography } from '@mui/material';
import type { IntelDatabaseIndex } from '@duncit/gql-types';
import { useTranslation } from '@duncit/app-settings';
import { fireAndForget } from '@duncit/logs';
import { DetailsDrawer } from '@duncit/ui';
import { formatBytes, parseApiError } from '@duncit/utils';
import { INTEL_DATABASE_INDEXES, type DatabaseIndexesData } from '../../../../graphql/database';
import { intelLog } from '../../../../lib/logger';

type Translate = ReturnType<typeof useTranslation>['t'];

const DAY_SECONDS = 86_400;

/** When an expiry index removes a document; 0 means at the date the document itself carries. */
function expiryLabel(seconds: number, t: Translate): string {
  if (seconds === 0) return t('intel.settings.connectors.db.expiresAtDate');
  if (seconds % DAY_SECONDS === 0) return t('intel.settings.connectors.db.expiresDays', { vars: { count: seconds / DAY_SECONDS } });
  return t('intel.settings.connectors.db.expiresSeconds', { vars: { count: seconds.toLocaleString() } });
}

function traits(index: IntelDatabaseIndex, t: Translate): string[] {
  const out: string[] = [];
  if (index.unique) out.push(t('intel.settings.connectors.db.unique'));
  if (index.sparse) out.push(t('intel.settings.connectors.db.sparse'));
  if (index.partial) out.push(t('intel.settings.connectors.db.partial'));
  if (index.ttl_seconds !== null && index.ttl_seconds !== undefined) out.push(expiryLabel(index.ttl_seconds, t));
  return out;
}

function IndexItem({ index }: Readonly<{ index: IntelDatabaseIndex }>) {
  const { t } = useTranslation();
  return (
    <Paper component="li" variant="outlined" sx={{ p: 1.5, listStyle: 'none' }}>
      <Stack direction="row" spacing={1} sx={{ alignItems: 'baseline' }}>
        <Typography variant="subtitle2" component="h3" sx={{ flex: 1, wordBreak: 'break-word' }}>{index.name}</Typography>
        <Typography variant="body2" color="text.secondary">{formatBytes(index.size_bytes)}</Typography>
      </Stack>
      <Typography variant="body2" sx={{ fontFamily: 'monospace', wordBreak: 'break-word' }}>{index.fields.join(', ')}</Typography>
      <Stack direction="row" spacing={0.5} useFlexGap sx={{ flexWrap: 'wrap', mt: 0.5 }}>
        {traits(index, t).map((label) => <Chip key={label} size="small" variant="outlined" label={label} />)}
      </Stack>
    </Paper>
  );
}

interface Props {
  connectorId: string;
  database: string;
  collection: string;
  open: boolean;
  onClose: () => void;
}

/** One collection's indexes: fields, size, and whether each is unique, sparse, partial or expires documents. */
export default function IndexesDrawer({ connectorId, database, collection, open, onClose }: Readonly<Props>) {
  const { t } = useTranslation();
  const { data, error, loading, refetch } = useQuery<DatabaseIndexesData>(INTEL_DATABASE_INDEXES, { variables: { id: connectorId, collection }, skip: !open, fetchPolicy: 'network-only' });
  const indexes = data?.intelDatabaseIndexes ?? [];
  const retry = <Button color="inherit" size="small" onClick={() => fireAndForget(refetch(), intelLog, '/setting', 'IndexesDrawer')}>{t('intel.common.retry')}</Button>;
  return (
    <DetailsDrawer open={open} title={t('intel.settings.connectors.db.indexesTitle', { vars: { name: collection } })} subtitle={database} closeLabel={t('intel.common.close')} onClose={onClose}>
      {error && <Alert severity="error" action={retry}>{parseApiError(error, t('intel.settings.connectors.db.indexesFailed'))}</Alert>}
      {loading && !data && <Skeleton variant="rounded" height={160} />}
      {data && indexes.length === 0 && <Typography variant="body2" color="text.secondary">{t('intel.settings.connectors.db.noIndexes')}</Typography>}
      {indexes.length > 0 && (
        <Stack component="ul" spacing={1} sx={{ m: 0, p: 0 }}>
          {indexes.map((index) => <IndexItem key={index.name} index={index} />)}
        </Stack>
      )}
    </DetailsDrawer>
  );
}
