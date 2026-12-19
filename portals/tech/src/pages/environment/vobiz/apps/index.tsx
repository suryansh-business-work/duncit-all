import { useCallback, useMemo, useState } from 'react';
import { useMutation, useQuery } from '@apollo/client/react';
import { Chip, Stack } from '@mui/material';
import CloudDownloadIcon from '@mui/icons-material/CloudDownload';
import SyncIcon from '@mui/icons-material/Sync';
import { useTranslation } from '@duncit/app-settings';
import { DuncitButton } from '@duncit/buttons';
import { notifyError, notifySuccess } from '@duncit/dialogs';
import { QueryGuard } from '@duncit/ui';
import { parseApiError } from '@duncit/utils';
import AppFormDrawer from '../app-form';
import { sortApps } from '../labels';
import { CHECK_TELEPHONY_APPS, IMPORT_TELEPHONY_APPS, TELEPHONY_APPS, type AppRow } from '../queries';
import type { SavedApp } from './AppsTable';
import AppsTable from './AppsTable';
import PasteView from './PasteView';
import PushDialog from './PushDialog';
import TestDialog from './TestDialog';

/**
 * Environment › Vobiz › Applications: this environment's voice applications,
 * the URLs to paste into Vobiz, and Import, Check, Edit, Test and Push.
 */
export default function AppsPanel() {
  const { t } = useTranslation();
  const { data, loading, error } = useQuery(TELEPHONY_APPS, { fetchPolicy: 'cache-and-network' });
  const [importApps, importState] = useMutation(IMPORT_TELEPHONY_APPS, { refetchQueries: [TELEPHONY_APPS] });
  const [checkApps, checkState] = useMutation(CHECK_TELEPHONY_APPS, { refetchQueries: [TELEPHONY_APPS] });
  const [editing, setEditing] = useState<AppRow | null>(null);
  const [testing, setTesting] = useState<SavedApp | null>(null);
  const [pushing, setPushing] = useState<SavedApp | null>(null);
  const view = data?.telephonyApps;
  const apps = useMemo(() => sortApps(view?.apps ?? []), [view]);
  const busy = importState.loading || checkState.loading;

  const runImport = async () => {
    try {
      const result = await importApps();
      const counts = result.data?.importTelephonyApps;
      notifySuccess(t('tech.environment.vobiz.imported', { vars: { imported: counts?.imported ?? 0, created: counts?.created ?? 0 } }));
    } catch (error_) {
      notifyError(parseApiError(error_, t('tech.environment.vobiz.importFailed')));
    }
  };

  const runCheck = async () => {
    try {
      await checkApps();
      notifySuccess(t('tech.environment.vobiz.checked'));
    } catch (error_) {
      notifyError(parseApiError(error_, t('tech.environment.vobiz.checkFailed')));
    }
  };

  const onEdit = useCallback((app: AppRow) => setEditing(app), []);
  const closeEditing = useCallback(() => setEditing(null), []);

  const toolbar = (
    <Stack direction="row" spacing={1}>
      <DuncitButton variant="outlined" startIcon={<CloudDownloadIcon />} loading={importState.loading} disabled={busy} onClick={runImport}>
        {t('tech.environment.vobiz.import')}
      </DuncitButton>
      <DuncitButton variant="outlined" startIcon={<SyncIcon />} loading={checkState.loading} disabled={busy} onClick={runCheck}>
        {t('tech.environment.vobiz.check')}
      </DuncitButton>
    </Stack>
  );

  return (
    <QueryGuard loading={loading && !view} error={view ? undefined : error} errorText={parseApiError(error)}>
      {view ? (
        <Stack spacing={2.5} data-testid="vobiz-apps-panel">
          <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
            <Chip size="small" color={view.env === 'production' ? 'error' : 'default'} label={t('tech.environment.vobiz.envChip', { vars: { env: view.env } })} />
          </Stack>
          <AppsTable apps={apps} toolbarActions={toolbar} onEdit={onEdit} onTest={setTesting} onPush={setPushing} />
          <PasteView apps={apps} baseUrl={view.base_url} />
          <AppFormDrawer app={editing} baseUrl={view.base_url} onClose={closeEditing} />
          {testing ? <TestDialog app={testing} onClose={() => setTesting(null)} /> : null}
          {pushing ? <PushDialog app={pushing} onClose={() => setPushing(null)} /> : null}
        </Stack>
      ) : null}
    </QueryGuard>
  );
}
