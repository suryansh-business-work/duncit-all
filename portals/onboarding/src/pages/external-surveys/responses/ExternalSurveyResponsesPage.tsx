import { useRef } from 'react';
import { useMutation, useQuery } from '@apollo/client/react';
import { useParams, useSearchParams } from 'react-router';
import { Stack } from '@mui/material';
import { notifyError, notifySuccess, useConfirm } from '@duncit/dialogs';
import { useTranslation } from '@duncit/app-settings';
import { createLogger } from '@duncit/logs';
import SurveyPageHeader from '../SurveyPageHeader';
import { surveyErrorMessage } from '../errorMessage';
import { DELETE_EXTERNAL_SURVEY_RESPONSE, EXTERNAL_SURVEY_HEAD } from '../queries';
import ResponseDrawer from './ResponseDrawer';
import ResponsesTable from './ResponsesTable';

const logger = createLogger('portal');
const PARAM = 'response';

/**
 * Onboarding › External Surveys › one survey's responses. The open response
 * lives in `?response=<id>`, so the link a Slack alert carries opens it.
 */
export default function ExternalSurveyResponsesPage() {
  const { t } = useTranslation();
  const confirm = useConfirm();
  const { id = '' } = useParams<{ id: string }>();
  const [params, setParams] = useSearchParams();
  const refetchRef = useRef<(() => void) | null>(null);
  const { data } = useQuery(EXTERNAL_SURVEY_HEAD, { variables: { id }, skip: !id });
  const [removeResponse] = useMutation(DELETE_EXTERNAL_SURVEY_RESPONSE);
  const open = params.get(PARAM);

  const setOpen = (responseId: string | null) => {
    const next = new URLSearchParams(params);
    if (responseId) next.set(PARAM, responseId);
    else next.delete(PARAM);
    setParams(next, { replace: true });
  };

  const remove = async (responseId: string) => {
    const confirmed = await confirm({
      title: t('externalSurveys.responses.deleteTitle'),
      message: t('externalSurveys.responses.deleteBody'),
      confirmLabel: t('shell.common.delete'),
      destructive: true,
    });
    if (!confirmed) return;
    try {
      await removeResponse({ variables: { id: responseId } });
      notifySuccess(t('externalSurveys.responses.deleted'));
      setOpen(null);
      refetchRef.current?.();
    } catch (cause) {
      logger.warn('external-surveys', 'delete-response', { error: cause, msg: 'Deleting an external survey response failed' });
      notifyError(surveyErrorMessage(cause, t('externalSurveys.responses.deleteFailed')));
    }
  };

  return (
    <Stack spacing={2}>
      <SurveyPageHeader surveyId={id} survey={data?.externalSurvey} current="responses" />
      <ResponsesTable surveyId={id} refetchRef={refetchRef} onOpen={(row) => setOpen(row.id)} />
      <ResponseDrawer responseId={open} onClose={() => setOpen(null)} onDelete={remove} />
    </Stack>
  );
}
