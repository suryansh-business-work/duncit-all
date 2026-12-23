import { useMutation, useQuery } from '@apollo/client/react';
import { Stack, Typography } from '@mui/material';
import { formatDateTime } from '@duncit/app-settings';
import { PageHeader, QueryGuard, SectionCard } from '@duncit/ui';
import { NotetakerSettingsForm, type NotetakerSettingsFormOutput } from '../forms/notetaker-settings';
import { useTranslation } from '../i18n';
import { NOTETAKER_SETTINGS, UPDATE_NOTETAKER_SETTINGS, type NotetakerSettings } from '../operations';
import { useRun } from '../run';
import HealthCards from './HealthCards';

/** Tech › Notetaker: the engine's health and its settings (Tech and Super admins; the server enforces it). */
export default function NotetakerTechPage() {
  const { t } = useTranslation();
  const run = useRun();
  const { data, loading, error } = useQuery<{ notetakerSettings: NotetakerSettings }>(NOTETAKER_SETTINGS, { fetchPolicy: 'cache-and-network' });
  // The settings have no id, so the cache cannot merge the answer: read them again for the new stamp.
  const [update, saving] = useMutation(UPDATE_NOTETAKER_SETTINGS, { refetchQueries: [{ query: NOTETAKER_SETTINGS }] });
  const settings = data?.notetakerSettings;
  const save = async (input: NotetakerSettingsFormOutput) => {
    await run(() => update({ variables: { input } }), t('notetaker.toast.settingsSaved'));
  };
  return (
    <Stack spacing={2} data-testid="notetaker-tech">
      <PageHeader title={t('notetaker.tech.title')} subtitle={t('notetaker.tech.subtitle')} />
      <HealthCards />
      <SectionCard title={t('notetaker.tech.settings.title')}>
        <QueryGuard loading={loading && !settings} error={settings ? undefined : error}>
          {settings && (
            <Stack spacing={2}>
              {settings.updated_at && (
                <Typography variant="caption" sx={{ color: 'text.secondary' }}>
                  {t('notetaker.tech.settings.updatedAt', { vars: { time: formatDateTime(settings.updated_at) } })}
                </Typography>
              )}
              <NotetakerSettingsForm settings={settings} submitting={saving.loading} onSubmit={save} />
            </Stack>
          )}
        </QueryGuard>
      </SectionCard>
    </Stack>
  );
}
