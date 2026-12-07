import { useState } from 'react';
import { useMutation } from '@apollo/client/react';
import { useNavigate } from 'react-router';
import { notifySuccess } from '@duncit/dialogs';
import { useTranslation } from '@duncit/app-settings';
import { createLogger } from '@duncit/logs';
import { surveyErrorMessage } from '../errorMessage';
import { CREATE_EXTERNAL_SURVEY, SET_EXTERNAL_SURVEY_STATUS, UPDATE_EXTERNAL_SURVEY, type ExternalSurveyDetail } from '../queries';
import { toSurveyInput, type ExternalSurveyFormValues } from './external-survey.types';

const logger = createLogger('portal');
const K = 'externalSurveys.builder';

/**
 * Save (create or update) and, when asked, publish. The save lands first: if
 * publishing is then refused ("Add at least one question…") the survey is kept
 * as a draft and the reason is shown, rather than losing the edits.
 */
export function useBuilderSave(id: string | undefined, onSaved: (survey: ExternalSurveyDetail) => void) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [error, setError] = useState<string | null>(null);
  const [create, createState] = useMutation(CREATE_EXTERNAL_SURVEY);
  const [update, updateState] = useMutation(UPDATE_EXTERNAL_SURVEY);
  const [setStatus, statusState] = useMutation(SET_EXTERNAL_SURVEY_STATUS);

  const publish = async (survey: ExternalSurveyDetail): Promise<ExternalSurveyDetail> => {
    try {
      await setStatus({ variables: { id: survey.id, status: 'PUBLISHED' } });
      notifySuccess(t(`${K}.published`));
      return { ...survey, status: 'PUBLISHED' };
    } catch (cause) {
      logger.warn('external-surveys', 'publish', { error: cause, msg: 'Publishing an external survey failed' });
      setError(surveyErrorMessage(cause, t(`${K}.publishFailed`)));
      return survey;
    }
  };

  const save = async (values: ExternalSurveyFormValues, wantsPublish: boolean) => {
    setError(null);
    const input = toSurveyInput(values);
    let saved: ExternalSurveyDetail | undefined;
    try {
      if (id) saved = (await update({ variables: { id, input } })).data?.updateExternalSurvey;
      else saved = (await create({ variables: { input } })).data?.createExternalSurvey;
    } catch (cause) {
      logger.warn('external-surveys', 'save', { error: cause, msg: 'Saving an external survey failed' });
      setError(surveyErrorMessage(cause, t(`${K}.saveFailed`)));
      return;
    }
    if (!saved) {
      setError(t(`${K}.saveFailed`));
      return;
    }
    notifySuccess(t(`${K}.saved`));
    const final = wantsPublish ? await publish(saved) : saved;
    onSaved(final);
    if (!id) navigate(`/surveys/external/${final.id}/edit`, { replace: true });
  };

  return { save, error, saving: createState.loading || updateState.loading || statusState.loading };
}
