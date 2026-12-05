import { useState } from 'react';
import { useMutation } from '@apollo/client/react';
import HistoryIcon from '@mui/icons-material/History';
import SyncIcon from '@mui/icons-material/Sync';
import { Stack } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';
import { DuncitButton } from '@duncit/buttons';
import { notifyError, notifySuccess } from '@duncit/dialogs';
import { parseApiError } from '@duncit/utils';
import BackfillDialog from './BackfillDialog';
import { DOWNLOAD_STATUS, SYNC_APP_DOWNLOADS } from './queries';

/**
 * Sync now reads both stores' latest reports; Backfill history re-reads every
 * report the stores still hold (after a confirmation). Both run in the
 * background, so the press answers at once and the cards turn to syncing.
 */
export default function SyncActions({ disabled }: Readonly<{ disabled: boolean }>) {
  const { t } = useTranslation();
  const [backfillOpen, setBackfillOpen] = useState(false);
  const [sync, { loading }] = useMutation(SYNC_APP_DOWNLOADS, {
    update(cache, { data }) {
      if (data) cache.writeQuery({ query: DOWNLOAD_STATUS, data: { getAppStoreIntegrationStatus: data.syncAppDownloads } });
    },
  });
  const press = () => {
    sync({ variables: { store: null } })
      .then(() => notifySuccess(t('analytics.appDownloads.sync.started')))
      .catch((error: unknown) => notifyError(parseApiError(error)));
  };
  return (
    <Stack direction="row" spacing={1}>
      <DuncitButton
        size="small"
        variant="contained"
        startIcon={<SyncIcon fontSize="small" />}
        onClick={press}
        loading={loading}
        disabled={disabled}
        data-testid="app-downloads-sync"
      >
        {t('analytics.appDownloads.sync.now')}
      </DuncitButton>
      <DuncitButton
        size="small"
        variant="outlined"
        startIcon={<HistoryIcon fontSize="small" />}
        onClick={() => setBackfillOpen(true)}
        disabled={disabled}
        data-testid="app-downloads-backfill"
      >
        {t('analytics.appDownloads.backfill.open')}
      </DuncitButton>
      <BackfillDialog open={backfillOpen} onClose={() => setBackfillOpen(false)} />
    </Stack>
  );
}
