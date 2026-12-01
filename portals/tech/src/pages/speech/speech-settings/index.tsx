import { useMutation, useQuery } from '@apollo/client/react';
import { Alert, Card, CardContent, Stack, Typography } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';
import { DuncitButton } from '@duncit/buttons';
import { useConfirm } from '@duncit/dialogs';
import { PageHeader, QueryGuard } from '@duncit/ui';
import { parseApiError } from '@duncit/utils';
import { ROTATE_KEY, SPEECH_SETTINGS, UPDATE_SETTINGS, type SettingsView } from '../queries';
import { providerLabel, useAction } from '../shared';
import SpeechSettingsForm from './speech-settings.form';
import { inputOf, type SpeechSettingsValues } from './speech-settings.types';

/** Tech › Speech Intelligence › Settings. */
export default function SpeechSettingsPage() {
  const { t } = useTranslation();
  const confirm = useConfirm();
  const { data, loading, error, refetch } = useQuery(SPEECH_SETTINGS, { fetchPolicy: 'cache-and-network' });
  const [save] = useMutation(UPDATE_SETTINGS);
  const [rotate] = useMutation(ROTATE_KEY);
  const { run, pending } = useAction();
  const settings = data?.speechSettings;

  const submit = async (settings: SettingsView, values: SpeechSettingsValues) => {
    await run('save', () => save({ variables: { input: inputOf(settings, values), revision: settings.revision } }), t('speech.settings.saved'));
    await refetch();
  };
  const rotateKey = async () => {
    const ok = await confirm({ title: t('speech.settings.rotateTitle'), message: t('speech.settings.rotateMessage'), confirmLabel: t('speech.settings.rotate'), destructive: true });
    if (ok) await run('rotate', () => rotate(), t('speech.settings.rotated'));
  };
  const fallbackTo = settings?.fallback_provider ? providerLabel(settings.fallback_provider, t) : t('speech.settings.fallbackOrder');

  return (
    <Stack spacing={2.5}>
      <PageHeader title={t('speech.settings.title')} subtitle={t('speech.settings.subtitle')} />
      <QueryGuard loading={loading && !settings} error={settings ? undefined : error} errorText={parseApiError(error)}>
        {settings ? (
          <Stack spacing={2}>
            <Alert severity={settings.external_fallback_enabled ? 'warning' : 'info'}>
              {settings.external_fallback_enabled ? t('speech.settings.fallbackOn', { vars: { provider: fallbackTo } }) : t('speech.settings.fallbackOff')}{' '}
              {t('speech.settings.limits', { vars: { mb: settings.max_file_mb, minutes: settings.max_duration_minutes, queue: settings.max_queue, retries: settings.max_retries } })}
            </Alert>
            <SpeechSettingsForm settings={settings} saving={pending === 'save'} onSubmit={(values) => submit(settings, values)} />
            <Card variant="outlined">
              <CardContent>
                <Stack spacing={1.5} sx={{ alignItems: 'flex-start' }}>
                  <Typography variant="subtitle1" component="h2" sx={{ fontWeight: 700 }}>
                    {t('speech.settings.security')}
                  </Typography>
                  <DuncitButton variant="outlined" color="error" loading={pending === 'rotate'} onClick={rotateKey}>
                    {t('speech.settings.rotate')}
                  </DuncitButton>
                </Stack>
              </CardContent>
            </Card>
          </Stack>
        ) : null}
      </QueryGuard>
    </Stack>
  );
}
