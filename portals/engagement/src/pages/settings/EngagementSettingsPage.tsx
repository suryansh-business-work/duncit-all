import { useMemo } from 'react';
import { useMutation, useQuery } from '@apollo/client/react';
import { Alert, CircularProgress, Stack } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { notifyError, notifySuccess } from '@duncit/dialogs';
import { logs } from '@duncit/logs';
import { PageHeader, SectionCard } from '@duncit/ui';
import { useTranslation } from '@duncit/shell';
import {
  ENGAGEMENT_SETTINGS,
  UPDATE_ENGAGEMENT_SETTINGS,
  type SettingsData,
  type UpdateSettingsData,
  type UpdateSettingsVars,
} from '../../lib/queries';
import { EngagementSettingsForm, type EngagementSettingsOutput } from './settings-form';

/** Engagement > Settings: when a partner counts as inactive, and whether their rows turn red. */
export default function EngagementSettingsPage() {
  const { t } = useTranslation();
  const { data, error, refetch } = useQuery<SettingsData>(ENGAGEMENT_SETTINGS, { fetchPolicy: 'cache-and-network' });
  const [save] = useMutation<UpdateSettingsData, UpdateSettingsVars>(UPDATE_ENGAGEMENT_SETTINGS);
  const settings = data?.engagementSettings;
  const initial = useMemo<EngagementSettingsOutput | null>(
    () => (settings ? { inactive_after_days: settings.inactive_after_days, highlight_inactive: settings.highlight_inactive } : null),
    [settings]
  );

  const submit = async (values: EngagementSettingsOutput) => {
    try {
      await save({ variables: { input: values } });
      notifySuccess(t('engagement.settings.saved'));
      return true;
    } catch (saveError) {
      logs.portal.engagement.error('EngagementSettingsPage', 'save', { error: saveError });
      notifyError(t('engagement.settings.failed'));
      return false;
    }
  };

  const retry = () => {
    refetch().catch((retryError: unknown) => logs.portal.engagement.warn('EngagementSettingsPage', 'retry', { error: retryError }));
  };

  const body = () => {
    if (initial) return <EngagementSettingsForm initial={initial} onSubmit={submit} />;
    if (error) {
      return (
        <Alert
          severity="error"
          data-testid="engagement-settings-error"
          action={
            <DuncitButton size="small" onClick={retry} data-testid="engagement-settings-retry">
              {t('engagement.retry')}
            </DuncitButton>
          }
        >
          {t('engagement.settings.loadFailed')}
        </Alert>
      );
    }
    return <CircularProgress aria-label={t('engagement.settings.loading')} sx={{ alignSelf: 'center' }} />;
  };

  return (
    <Stack spacing={3}>
      <PageHeader title={t('engagement.settings.title')} subtitle={t('engagement.settings.subtitle')} />
      <SectionCard title={t('engagement.settings.sectionTitle')}>{body()}</SectionCard>
    </Stack>
  );
}
