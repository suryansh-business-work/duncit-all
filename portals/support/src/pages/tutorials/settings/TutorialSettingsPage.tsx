import { useMemo, useState } from 'react';
import { useMutation } from '@apollo/client/react';
import { Stack, Typography } from '@mui/material';
import { notifySuccess } from '@duncit/dialogs';
import { PageHeader, QueryGuard } from '@duncit/ui';
import { useDateFormat } from '@duncit/app-settings';
import { useTranslation } from '@duncit/shell';
import { TUTORIAL_SETTINGS, UPDATE_TUTORIAL_SETTINGS, type UpdateTutorialSettingsData } from '../queries';
import { saveErrorMessage } from '../errors';
import { useTutorialSettings } from '../useTutorialSettings';
import { TutorialSettingsForm, toSettingsInput, toSettingsValues, type TutorialSettingsOutput } from './settings-form';

/** Support → Learnings → Settings: storage, validations and what members can do with a video. */
export default function TutorialSettingsPage() {
  const { t } = useTranslation();
  const { formatDateTime } = useDateFormat();
  const { settings, loading, error } = useTutorialSettings();
  const [save, saveState] = useMutation<UpdateTutorialSettingsData>(UPDATE_TUTORIAL_SETTINGS, {
    // The settings have no id of their own, so the cache cannot match the answer to the query itself.
    update: (cache, { data }) => {
      if (data) cache.writeQuery({ query: TUTORIAL_SETTINGS, data: { tutorialSettings: data.updateTutorialSettings } });
    },
  });
  const [failure, setFailure] = useState<string | null>(null);
  const initialValues = useMemo(() => (settings ? toSettingsValues(settings) : null), [settings]);

  const submit = async (values: TutorialSettingsOutput) => {
    setFailure(null);
    try {
      await save({ variables: { input: toSettingsInput(values) } });
      notifySuccess(t('support.tutorialSettings.saved'));
    } catch (error_) {
      setFailure(saveErrorMessage(error_, t('support.tutorialSettings.saveFailed')));
    }
  };

  return (
    <Stack spacing={2}>
      <PageHeader title={t('support.tutorialSettings.title')} subtitle={t('support.tutorialSettings.subtitle')} />
      {initialValues && settings ? (
        <>
          <TutorialSettingsForm
            initialValues={initialValues}
            submitting={saveState.loading}
            errorMessage={failure}
            onSubmit={(values) => {
              submit(values).catch(() => undefined);
            }}
          />
          <Typography variant="caption" sx={{ color: 'text.secondary' }}>
            {t('support.tutorialSettings.updated', { vars: { when: formatDateTime(settings.updated_at) } })}
          </Typography>
        </>
      ) : (
        <QueryGuard loading={loading} error={error} errorText={t('support.tutorialSettings.loadFailed')} spinnerSx={{ py: 6 }}>
          {() => null}
        </QueryGuard>
      )}
    </Stack>
  );
}
