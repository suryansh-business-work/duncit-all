import { useMutation, useQuery } from '@apollo/client/react';
import { Stack } from '@mui/material';
import { QueryGuard } from '@duncit/ui';
import { notifyError, notifySuccess } from '@duncit/dialogs';
import { useTranslation } from '@duncit/shell';
import { useDateFormat } from '@duncit/app-settings';
import { parseApiError } from '@duncit/utils';
import { AiLimitSettingsForm, type AiLimitSettingsInput } from '../../../forms/ai-limit-settings';
import PageHeader from '../../ask-duncit/shared/PageHeader';
import { AI_LIMIT_SETTINGS, UPDATE_AI_LIMIT_SETTINGS, type LimitSettings } from '../queries';

interface SettingsData {
  aiLimitSettings: LimitSettings;
  openAiTaskCatalogue: { tasks: Array<{ key: string; label: string; module: string }> };
}

/** Usage & Limits › Settings — the rules every limit is computed from. */
export default function AiLimitSettingsPage() {
  const { t } = useTranslation();
  const { formatDateTime } = useDateFormat();
  const { data, loading, error, refetch } = useQuery<SettingsData>(AI_LIMIT_SETTINGS, { fetchPolicy: 'cache-and-network' });
  const [save, saving] = useMutation(UPDATE_AI_LIMIT_SETTINGS);
  const settings = data?.aiLimitSettings;

  const onSubmit = async (input: AiLimitSettingsInput) => {
    try {
      await save({ variables: { input } });
      await refetch();
      notifySuccess(t('ai.limits.saved'));
    } catch (failure) {
      notifyError(parseApiError(failure, t('ai.limits.saveFailed')));
    }
  };

  const changed = settings?.updated_by_name ? t('ai.limits.settings.changed', { vars: { name: settings.updated_by_name, date: formatDateTime(settings.updated_at) } }) : undefined;
  return (
    <Stack>
      <PageHeader title={t('ai.limits.settings.title')} subtitle={changed ?? t('ai.limits.settings.subtitle')} />
      <QueryGuard loading={loading && !settings} error={settings ? undefined : error} errorText={t('ai.limits.loadFailed')} spinnerSx={{ py: 6 }}>
        {() => (settings ? <AiLimitSettingsForm settings={settings} features={data.openAiTaskCatalogue.tasks} submitting={saving.loading} onSubmit={onSubmit} /> : null)}
      </QueryGuard>
    </Stack>
  );
}
