import { useMemo, useState } from 'react';
import { useQuery } from '@apollo/client/react';
import { useParams } from 'react-router';
import { Alert, CircularProgress, Stack } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { useTranslation } from '@duncit/app-settings';
import { createLogger, fireAndForget } from '@duncit/logs';
import { EXTERNAL_SURVEY, type ExternalSurveyDetail } from '../queries';
import ExternalSurveyForm from './external-survey.form';
import { emptySurveyForm, toSurveyForm } from './external-survey.types';
import { useBuilderSave } from './useBuilderSave';

const logger = createLogger('portal');
/** Onboarding › Surveys › External Surveys › New / Edit: loads the survey (when editing) and saves the builder. */
export default function ExternalSurveyBuilderPage() {
  const { t } = useTranslation();
  const { id } = useParams<{ id: string }>();
  const { data, loading, error, refetch } = useQuery(EXTERNAL_SURVEY, { variables: { id: id ?? '' }, skip: !id, fetchPolicy: 'network-only' });
  // What the last save returned, so the status chip and link update without a refetch.
  const [latest, setLatest] = useState<ExternalSurveyDetail | null>(null);
  const builder = useBuilderSave(id, setLatest);
  const survey = latest?.id === id ? latest : (data?.externalSurvey ?? null);
  const initialValues = useMemo(() => (survey ? toSurveyForm(survey) : emptySurveyForm()), [survey]);

  if (id && loading && !survey) {
    return (
      <Stack sx={{ alignItems: 'center', py: 6 }}>
        <CircularProgress aria-label={t('externalSurveys.builder.loading')} />
      </Stack>
    );
  }
  // A survey already in hand (just saved) stays on screen even if a reload fails.
  if (id && !survey) {
    return (
      <Alert
        severity="error"
        data-testid="external-survey-load-error"
        action={
          <DuncitButton color="inherit" size="small" onClick={() => fireAndForget(refetch(), logger, 'external-survey-builder', 'retry')}>
            {t('shell.common.retry')}
          </DuncitButton>
        }
      >
        {error ? t('externalSurveys.builder.loadFailed') : t('externalSurveys.builder.notFound')}
      </Alert>
    );
  }

  return (
    <ExternalSurveyForm
      initialValues={initialValues}
      saved={survey ? { status: survey.status, url: survey.url } : null}
      saving={builder.saving}
      error={builder.error}
      onSave={builder.save}
    />
  );
}
