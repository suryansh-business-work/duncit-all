import { useMutation, useQuery } from '@apollo/client/react';
import { Alert, Stack } from '@mui/material';
import { useDateFormat, useTranslation } from '@duncit/app-settings';
import { toOpenWaSettingsInput, type OpenWaSettingsValues } from '@duncit/forms/schemas';
import { PageHeader, QueryGuard } from '@duncit/ui';
import { useUserData } from '@duncit/user-context';
import { parseApiError } from '@duncit/utils';
import { SUPER_ROLE } from '../../../lib/session';
import { OPENWA_SETTINGS, UPDATE_OPENWA_SETTINGS } from '../queries';
import { useAction } from '../shared';
import OpenWaSettingsForm from './openwa-settings.form';

/** Tech › OpenWA › Settings. Only a Super Admin changes who may use the gateway; the server holds that rule too. */
export default function OpenWaSettingsPage() {
  const { t } = useTranslation();
  const { formatDateTime } = useDateFormat();
  const { user } = useUserData();
  const { data, loading, error } = useQuery(OPENWA_SETTINGS, { fetchPolicy: 'cache-and-network' });
  const [save] = useMutation(UPDATE_OPENWA_SETTINGS);
  const { run, pending } = useAction();
  const settings = data?.openwaSettings;
  const superAdmin = (user?.roles ?? []).includes(SUPER_ROLE);

  const submit = (values: OpenWaSettingsValues) =>
    run('save', () => save({ variables: { input: toOpenWaSettingsInput(values, superAdmin) }, refetchQueries: [{ query: OPENWA_SETTINGS }], awaitRefetchQueries: true }), t('openwa.settings.saved'));

  return (
    <Stack spacing={2.5}>
      <PageHeader title={t('openwa.settings.title')} subtitle={t('openwa.settings.subtitle')} />
      <QueryGuard loading={loading && !settings} error={settings ? undefined : error} errorText={parseApiError(error)}>
        {settings ? (
          <Stack spacing={2}>
            <Alert severity={settings.webhook_url_set ? 'success' : 'warning'}>{settings.webhook_url_set ? t('openwa.settings.webhookSet') : t('openwa.settings.webhookMissing')}</Alert>
            {settings.updated_at ? (
              <Alert severity="info">{t('openwa.settings.updated', { vars: { by: settings.updated_by ?? t('openwa.unknown'), time: formatDateTime(settings.updated_at) } })}</Alert>
            ) : null}
            <OpenWaSettingsForm settings={settings} canEditRoles={superAdmin} saving={pending === 'save'} onSubmit={submit} />
          </Stack>
        ) : null}
      </QueryGuard>
    </Stack>
  );
}
