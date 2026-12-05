import { useState } from 'react';
import { useMutation } from '@apollo/client/react';
import { Checkbox, FormControlLabel, Stack, Typography } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';
import { ConfirmDialog, notifyError, notifySuccess } from '@duncit/dialogs';
import { parseApiError } from '@duncit/utils';
import { BACKFILL_DOWNLOADS, DOWNLOAD_STATUS } from './queries';

interface Props {
  open: boolean;
  onClose: () => void;
}

/**
 * Backfill history: forgets which store reports were already read and reads
 * them all again (stored days are replaced, never added twice), and can
 * rebuild first opens from the app sessions already stored.
 */
export default function BackfillDialog({ open, onClose }: Readonly<Props>) {
  const { t } = useTranslation();
  const [includeObserved, setIncludeObserved] = useState(true);
  const [backfill, { loading }] = useMutation(BACKFILL_DOWNLOADS, {
    update(cache, { data }) {
      if (data) cache.writeQuery({ query: DOWNLOAD_STATUS, data: { getAppStoreIntegrationStatus: data.backfillDownloadHistory.status } });
    },
  });
  const confirm = () => {
    backfill({ variables: { store: null, include_observed: includeObserved } })
      .then(({ data }) => {
        const result = data?.backfillDownloadHistory;
        const lines = [
          t('analytics.appDownloads.backfill.started', { vars: { stores: result?.stores_started.join(', ') || '-' } }),
          ...(result?.skipped.length ? [t('analytics.appDownloads.backfill.skipped', { vars: { reasons: result.skipped.join('; ') } })] : []),
          ...(typeof result?.observed_installs_seeded === 'number'
            ? [t('analytics.appDownloads.backfill.seeded', { vars: { count: result.observed_installs_seeded } })]
            : []),
        ];
        notifySuccess(lines.join(' '));
        onClose();
      })
      .catch((error: unknown) => notifyError(parseApiError(error)));
  };
  return (
    <ConfirmDialog
      open={open}
      title={t('analytics.appDownloads.backfill.title')}
      confirmLabel={t('analytics.appDownloads.backfill.confirm')}
      busy={loading}
      onConfirm={confirm}
      onClose={onClose}
      message={
        <Stack spacing={1.5}>
          <Typography variant="body2">{t('analytics.appDownloads.backfill.body')}</Typography>
          <FormControlLabel
            data-testid="app-downloads-backfill-observed"
            control={<Checkbox checked={includeObserved} onChange={(event) => setIncludeObserved(event.target.checked)} />}
            label={t('analytics.appDownloads.backfill.includeObserved')}
          />
        </Stack>
      }
    />
  );
}
