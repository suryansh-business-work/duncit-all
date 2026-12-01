import { useMemo } from 'react';
import { useMutation, useQuery } from '@apollo/client/react';
import { Stack, Typography } from '@mui/material';
import { QueryGuard } from '@duncit/ui';
import { useTranslation } from '@duncit/app-settings';
import { parseApiError } from '@duncit/utils';
import { timeOf } from '../../../security/labels';
import { useSimulatorAction } from '../../shared/useSimulatorAction';
import EmergencyStopCard from './EmergencyStopCard';
import { SETTINGS, UPDATE_SETTINGS, type Settings } from './queries';
import { SettingsFormBody, toSettingsForm, toSettingsInput, type SettingsForm } from './settings-form';

function LastChange({ settings }: Readonly<{ settings: Settings }>) {
  const { t } = useTranslation();
  if (!settings.updated_at) return null;
  return (
    <Typography variant="body2" sx={{ color: 'text.secondary' }}>
      {t('simulatorAdmin.settings.lastChange', { vars: { time: timeOf(settings.updated_at), name: settings.updated_by_name } })}
    </Typography>
  );
}

/** The simulator's settings, for everyone. */
export default function GeneralPanel() {
  const { t } = useTranslation();
  const { busy, run } = useSimulatorAction('SimulatorSettings');
  const { data, loading, error, refetch } = useQuery(SETTINGS, { fetchPolicy: 'cache-and-network' });
  const [update] = useMutation(UPDATE_SETTINGS);
  const settings = data?.simulatorSettings;
  const initial = useMemo(() => settings && toSettingsForm(settings), [settings]);

  const save = async (values: SettingsForm) => {
    const done = await run('updateSettings', () => update({ variables: { input: toSettingsInput(values) } }), t('shell.common.saved'));
    if (done) await refetch();
  };

  return (
    <QueryGuard loading={loading && !settings} error={settings ? undefined : error} errorText={error && parseApiError(error)}>
      {settings && initial && (
        <Stack spacing={3}>
          <EmergencyStopCard stopped={settings.emergency_stop} onChanged={refetch} />
          <LastChange settings={settings} />
          {/* A fresh form when the settings themselves changed; the emergency switch leaves what is being typed alone. */}
          <SettingsFormBody key={JSON.stringify(initial)} initial={initial} busy={busy} onSubmit={save} />
        </Stack>
      )}
    </QueryGuard>
  );
}
