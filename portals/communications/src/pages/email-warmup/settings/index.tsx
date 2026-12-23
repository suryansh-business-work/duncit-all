import { useMutation, useQuery } from '@apollo/client/react';
import { Alert, Paper, Stack, Typography } from '@mui/material';
import AutorenewIcon from '@mui/icons-material/Autorenew';
import { DuncitButton } from '@duncit/buttons';
import { QueryGuard } from '@duncit/ui';
import { notify, useConfirm } from '@duncit/dialogs';
import { useTranslation } from '@duncit/app-settings';
import { parseApiError } from '@duncit/utils';
import { WARMUP_REGENERATE_TAG, WARMUP_SETTINGS, WARMUP_UPDATE_SETTINGS, type WarmupSettingsData } from '../queries';
import WarmupSettingsForm from './warmup-settings.form';
import { toValues, type WarmupSettingsValues } from './warmup-settings.types';

/** Settings tab: the schedule every mailbox follows, and the tag the pool finds its mail by. */
export default function WarmupSettingsTab() {
  const { t } = useTranslation();
  const confirm = useConfirm();
  const query = useQuery<{ emailWarmupSettings: WarmupSettingsData }>(WARMUP_SETTINGS, { fetchPolicy: 'cache-and-network' });
  const [save, saving] = useMutation(WARMUP_UPDATE_SETTINGS, { refetchQueries: [WARMUP_SETTINGS] });
  const [regenerate, regenerating] = useMutation(WARMUP_REGENERATE_TAG, { refetchQueries: [WARMUP_SETTINGS] });
  const settings = query.data?.emailWarmupSettings;

  const submit = async (input: WarmupSettingsValues) => {
    try {
      await save({ variables: { input } });
      notify(t('emailWarmup.settings.saved'), 'success');
    } catch (err) {
      notify(parseApiError(err), 'error');
    }
  };

  const askRegenerate = async () => {
    const ok = await confirm({
      title: t('emailWarmup.settings.regenerateTitle'),
      message: t('emailWarmup.settings.regenerateMessage'),
      confirmLabel: t('emailWarmup.settings.regenerate'),
    });
    if (!ok) return;
    try {
      await regenerate();
      notify(t('emailWarmup.settings.regenerated'), 'success');
    } catch (err) {
      notify(parseApiError(err), 'error');
    }
  };

  return (
    <QueryGuard loading={query.loading && !settings} error={query.error}>
      {settings ? (
        <Stack spacing={2}>
          <Paper variant="outlined" sx={{ p: 2 }}>
            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} sx={{ alignItems: { sm: 'center' }, justifyContent: 'space-between' }}>
              <Stack>
                <Typography variant="subtitle2">{t('emailWarmup.settings.tag')}</Typography>
                <Typography variant="h6" component="p" data-testid="warmup-tag">
                  {settings.tag}
                </Typography>
                <Typography variant="body2" sx={{ color: 'text.secondary' }}>
                  {t('emailWarmup.settings.tagHint')}
                </Typography>
              </Stack>
              <DuncitButton variant="outlined" startIcon={<AutorenewIcon />} loading={regenerating.loading} onClick={askRegenerate}>
                {t('emailWarmup.settings.regenerate')}
              </DuncitButton>
            </Stack>
          </Paper>
          <Alert severity="info">{t('emailWarmup.settings.intro')}</Alert>
          <Paper variant="outlined" sx={{ p: 2 }}>
            <WarmupSettingsForm initial={toValues(settings)} busy={saving.loading} onSubmit={submit} />
          </Paper>
        </Stack>
      ) : null}
    </QueryGuard>
  );
}
