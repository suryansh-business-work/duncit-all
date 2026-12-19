import { Stack, Typography } from '@mui/material';
import { useMutation, useQuery } from '@apollo/client/react';
import { useDateFormat } from '@duncit/app-settings';
import { notifySuccess } from '@duncit/dialogs';
import { attempt, useStrategicTranslation } from '@duncit/strategic-network';
import { DetailsDrawer, QueryGuard } from '@duncit/ui';
import { NEARBY_SETTINGS, UPDATE_NEARBY_SETTINGS, type NearbySettings } from './queries';
import { NearbySettingsForm, toNearbySettingsForm, type NearbySettingsValues } from './settings-form';

/** When the lists are next made again, and how the last run went. */
function RunStatus({ settings }: Readonly<{ settings: NearbySettings }>) {
  const { t } = useStrategicTranslation();
  const { formatDateTime } = useDateFormat();
  const { auto_refresh, next_run_at, running, last_finished_at, last_mapped, last_failed } = settings;
  const next = auto_refresh && next_run_at ? t('strategic.nearby.settings.next', { vars: { date: formatDateTime(next_run_at) } }) : t('strategic.nearby.settings.off');
  return (
    <Stack role="status" spacing={0.5} data-testid="nearby-run-status">
      <Typography variant="body2">{running ? t('strategic.nearby.settings.running') : next}</Typography>
      {last_finished_at ? (
        <Typography variant="body2" sx={{ color: 'text.secondary' }}>
          {t('strategic.nearby.settings.last', { vars: { date: formatDateTime(last_finished_at), mapped: last_mapped, failed: last_failed } })}
        </Typography>
      ) : null}
    </Stack>
  );
}

/** How often every nearby list is made again from the CRM. */
export default function NearbySettingsDrawer({ onClose }: Readonly<{ onClose: () => void }>) {
  const { t } = useStrategicTranslation();
  // Read fresh each time: an older copy would save over somebody else's change.
  const { data, loading, error } = useQuery<{ strategicNearbySettings: NearbySettings }>(NEARBY_SETTINGS, { fetchPolicy: 'network-only' });
  const [update] = useMutation(UPDATE_NEARBY_SETTINGS);

  const save = async (values: NearbySettingsValues) => {
    if (!(await attempt(() => update({ variables: { input: values } })))) return;
    notifySuccess(t('strategic.nearby.settings.saved'));
    onClose();
  };

  return (
    <DetailsDrawer open title={t('strategic.nearby.settings.title')} closeLabel={t('strategic.close')} onClose={onClose}>
      <QueryGuard loading={loading} error={error}>
        {data ? (
          <Stack spacing={2}>
            <RunStatus settings={data.strategicNearbySettings} />
            <NearbySettingsForm initialValues={toNearbySettingsForm(data.strategicNearbySettings)} onSubmit={save} />
          </Stack>
        ) : null}
      </QueryGuard>
    </DetailsDrawer>
  );
}
