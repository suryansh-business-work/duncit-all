import { useMemo, useRef, useState } from 'react';
import { useMutation } from '@apollo/client/react';
import { useNavigate } from 'react-router';
import { notifyError, notifySuccess, useConfirm } from '@duncit/dialogs';
import { useTranslation } from '@duncit/app-settings';
import { copyToClipboard } from '@duncit/utils';
import { createLogger } from '@duncit/logs';
import type { ExternalSurveyStatus } from '@duncit/gql-types';
import { surveyErrorMessage } from '../errorMessage';
import {
  DELETE_EXTERNAL_SURVEY,
  DUPLICATE_EXTERNAL_SURVEY,
  SET_EXTERNAL_SURVEY_STATUS,
  type ExternalSurveyRow,
} from '../queries';

const logger = createLogger('portal');
const K = 'externalSurveys.list';

/** Every row action of the External Surveys list: share, copy, duplicate, status changes and delete. */
export function useSurveyActions() {
  const { t } = useTranslation();
  const confirm = useConfirm();
  const navigate = useNavigate();
  const refetchRef = useRef<(() => void) | null>(null);
  const [sharing, setSharing] = useState<ExternalSurveyRow | null>(null);
  const [duplicate] = useMutation(DUPLICATE_EXTERNAL_SURVEY);
  const [setStatus] = useMutation(SET_EXTERNAL_SURVEY_STATUS);
  const [remove] = useMutation(DELETE_EXTERNAL_SURVEY);

  const handlers = useMemo(() => {
    const fail = (action: string, cause: unknown, fallbackKey: string) => {
      logger.warn('external-surveys', action, { error: cause, msg: 'An external survey action failed' });
      notifyError(surveyErrorMessage(cause, t(fallbackKey)));
    };

    const copyLink = async (row: ExternalSurveyRow) => {
      if (await copyToClipboard(row.url)) notifySuccess(t('externalSurveys.share.copied'));
      else notifyError(t('externalSurveys.share.copyFailed'));
    };

    const duplicateSurvey = async (row: ExternalSurveyRow) => {
      try {
        const { data } = await duplicate({ variables: { id: row.id } });
        notifySuccess(t(`${K}.duplicated`));
        const id = data?.duplicateExternalSurvey.id;
        if (id) navigate(`/surveys/external/${id}/edit`);
      } catch (cause) {
        fail('duplicate', cause, `${K}.duplicateFailed`);
      }
    };

    const changeStatus = async (row: ExternalSurveyRow, status: ExternalSurveyStatus) => {
      if (status === 'CLOSED') {
        const confirmed = await confirm({
          title: t(`${K}.closeTitle`),
          message: t(`${K}.closeBody`),
          confirmLabel: t(`${K}.close`),
        });
        if (!confirmed) return;
      }
      try {
        await setStatus({ variables: { id: row.id, status } });
        notifySuccess(t(`${K}.statusChanged.${status}`));
        refetchRef.current?.();
      } catch (cause) {
        fail('status', cause, `${K}.statusFailed`);
      }
    };

    const deleteSurvey = async (row: ExternalSurveyRow) => {
      const confirmed = await confirm({
        title: t(`${K}.deleteTitle`),
        message: t(`${K}.deleteBody`, { vars: { title: row.title } }),
        confirmLabel: t('shell.common.delete'),
        destructive: true,
      });
      if (!confirmed) return;
      try {
        await remove({ variables: { id: row.id } });
        notifySuccess(t(`${K}.deleted`));
        refetchRef.current?.();
      } catch (cause) {
        fail('delete', cause, `${K}.deleteFailed`);
      }
    };

    return {
      openShare: (row: ExternalSurveyRow) => setSharing(row),
      copyLink,
      duplicateSurvey,
      changeStatus,
      deleteSurvey,
      open: (row: ExternalSurveyRow, page: 'edit' | 'responses' | 'insights') => navigate(`/surveys/external/${row.id}/${page}`),
    };
  }, [t, confirm, navigate, duplicate, setStatus, remove]);

  return { refetchRef, sharing, closeShare: () => setSharing(null), handlers };
}

export type SurveyHandlers = ReturnType<typeof useSurveyActions>['handlers'];
