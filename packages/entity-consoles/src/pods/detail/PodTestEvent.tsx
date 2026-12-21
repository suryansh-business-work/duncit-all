import { gql } from '@apollo/client';
import { useMutation } from '@apollo/client/react';
import { Alert } from '@mui/material';
import ScienceIcon from '@mui/icons-material/Science';
import { DuncitButton } from '@duncit/buttons';
import { notifyError, notifySuccess, useConfirm } from '@duncit/dialogs';
import { useTranslation } from '@duncit/shell';
import { useConsoleAccess } from '../../shared/useConsoleAccess';

/** Answers the pod's id with its new flag, so the open page repaints from the cache. */
export const SET_POD_TEST_EVENT = gql`
  mutation ConsoleSetPodTestEvent($id: ID!, $isTest: Boolean!) {
    setPodTestEvent(pod_doc_id: $id, is_test: $isTest) {
      id
      is_test
    }
  }
`;

interface Props {
  podId: string;
  podTitle: string;
  isTest: boolean;
}

/**
 * Mark a pod as a test event, or as a real one again, from the pod page's header.
 * A test event is left out of every venue and club figure; hiding is a separate
 * decision (PodVisibilityAction). Renders nothing for a viewer the server would refuse.
 */
export function PodTestEventAction({ podId, podTitle, isTest }: Readonly<Props>) {
  const { t } = useTranslation();
  const { canGovern } = useConsoleAccess();
  const confirm = useConfirm();
  const [mutate] = useMutation(SET_POD_TEST_EVENT);
  if (!canGovern) return null;
  const label = isTest ? t('directory.testEvent.unmark') : t('directory.testEvent.mark');

  const change = async () => {
    const vars = { vars: { name: podTitle } };
    const ok = await confirm({
      title: isTest ? t('directory.testEvent.unmarkTitle') : t('directory.testEvent.markTitle'),
      message: isTest ? t('directory.testEvent.unmarkBody', vars) : t('directory.testEvent.markBody', vars),
      confirmLabel: label,
    });
    if (!ok) return;
    try {
      await mutate({ variables: { id: podId, isTest: !isTest } });
      notifySuccess(isTest ? t('directory.testEvent.unmarked') : t('directory.testEvent.marked'));
    } catch (error) {
      notifyError((error as Error).message || t('directory.testEvent.failed'));
    }
  };

  return (
    <DuncitButton variant="outlined" startIcon={<ScienceIcon />} onClick={change}>
      {label}
    </DuncitButton>
  );
}

/** Tells a reader of a test event's page that no figure counts it. */
export function PodTestEventBanner({ isTest }: Readonly<{ isTest: boolean }>) {
  const { t } = useTranslation();
  if (!isTest) return null;
  return <Alert severity="info">{t('directory.testEvent.banner')}</Alert>;
}
