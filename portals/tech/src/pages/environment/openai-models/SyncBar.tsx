import { Alert, Stack, Typography } from '@mui/material';
import RefreshIcon from '@mui/icons-material/Refresh';
import { DuncitButton } from '@duncit/buttons';
import { useDateFormat, useTranslation } from '@duncit/app-settings';
import type { CatalogView } from './queries';

interface Props {
  catalog: CatalogView;
  syncing: boolean;
  onSync: () => void;
}

/** When the list and the prices were last read live, and what could not be read. */
export default function SyncBar({ catalog, syncing, onSync }: Readonly<Props>) {
  const { t } = useTranslation();
  const { formatDateTime } = useDateFormat({ timeZoneAware: true });
  const never = t('tech.openAiModels.never');
  const at = (value: string | null | undefined) => (value ? formatDateTime(value) : never);
  return (
    <Stack spacing={1}>
      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1} sx={{ alignItems: { sm: 'center' }, justifyContent: 'space-between' }}>
        <Stack>
          <Typography variant="body2">{t('tech.openAiModels.counts', { vars: { enabled: catalog.enabled, total: catalog.total } })}</Typography>
          <Typography variant="caption" sx={{ color: 'text.secondary' }}>
            {t('tech.openAiModels.readAt', { vars: { models: at(catalog.synced_at), prices: at(catalog.price_synced_at) } })}
          </Typography>
        </Stack>
        <DuncitButton variant="outlined" startIcon={<RefreshIcon />} loading={syncing} disabled={!catalog.configured} onClick={onSync}>
          {t('tech.openAiModels.fetchNow')}
        </DuncitButton>
      </Stack>
      {catalog.configured ? null : <Alert severity="warning">{t('tech.openAiModels.notConfigured')}</Alert>}
      {catalog.sync_error ? <Alert severity="error">{t('tech.openAiModels.syncFailed', { vars: { reason: catalog.sync_error } })}</Alert> : null}
      {catalog.source_errors.length > 0 ? <Alert severity="info">{t('tech.openAiModels.sourcesFailed', { vars: { reasons: catalog.source_errors.join('; ') } })}</Alert> : null}
    </Stack>
  );
}
