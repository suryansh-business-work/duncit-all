import { useState } from 'react';
import { useMutation, useQuery } from '@apollo/client/react';
import { Paper } from '@mui/material';
import { notifySuccess } from '@duncit/dialogs';
import { useTranslation } from '@duncit/shell';
import { QueryGuard } from '@duncit/ui';
import { parseApiError } from '@duncit/utils';
import { CAREER_SETTINGS, UPDATE_CAREER_SETTINGS, type CareerSettingsValues } from '../queries';
import { CareerSettingsForm, toCareerSettingsInput, type CareerSettingsFormOutput } from './career-settings-form';

export default function CareerSettingsTab() {
  const { t } = useTranslation();
  const { data, loading, error } = useQuery<{ careerSettings: CareerSettingsValues }>(CAREER_SETTINGS, {
    fetchPolicy: 'cache-and-network',
  });
  const [update, { loading: saving }] = useMutation(UPDATE_CAREER_SETTINGS);
  const [saveError, setSaveError] = useState<string | null>(null);

  const save = async (values: CareerSettingsFormOutput) => {
    setSaveError(null);
    try {
      await update({ variables: { input: toCareerSettingsInput(values) } });
      notifySuccess(t('websiteApp.careers.settings.saved'));
    } catch (saveFailure) {
      setSaveError(parseApiError(saveFailure));
    }
  };

  const settings = data?.careerSettings;

  return (
    <Paper variant="outlined" sx={{ p: { xs: 2, sm: 3 } }}>
      <QueryGuard loading={loading && !settings} error={settings ? undefined : error}>
        {() => settings && <CareerSettingsForm settings={settings} submitting={saving} errorMessage={saveError} onSubmit={save} />}
      </QueryGuard>
    </Paper>
  );
}
