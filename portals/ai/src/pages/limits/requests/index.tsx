import { useCallback, useRef, useState } from 'react';
import { useApolloClient, useMutation } from '@apollo/client/react';
import { Stack } from '@mui/material';
import { notify, notifyError, notifySuccess } from '@duncit/dialogs';
import { useApolloTableFetch } from '@duncit/table';
import { useTranslation } from '@duncit/shell';
import { parseApiError } from '@duncit/utils';
import type { DecisionInput } from '../../../forms/ai-limit-decision';
import PageHeader from '../../ask-duncit/shared/PageHeader';
import { AI_LIMIT_REQUESTS_TABLE, DECIDE_AI_LIMIT_REQUEST, type LimitRequest } from '../queries';
import DecideDialog from './DecideDialog';
import RequestsTable from './RequestsTable';

/** Usage & Limits › Requests — people asking for more AI usage, and the answer. */
export default function AiLimitRequestsPage() {
  const { t } = useTranslation();
  const client = useApolloClient();
  const refetchRef = useRef<(() => void) | null>(null);
  const [answering, setAnswering] = useState<LimitRequest | null>(null);
  const fetchRows = useApolloTableFetch<LimitRequest>(client, AI_LIMIT_REQUESTS_TABLE, 'aiLimitRequestsTable');
  const [decide] = useMutation<{ decideAiLimitRequest: { still_stopped: boolean } }>(DECIDE_AI_LIMIT_REQUEST);

  const answer = useCallback(
    async (request: LimitRequest, input: DecisionInput) => {
      try {
        const { data } = await decide({ variables: { id: request.id, input } });
        setAnswering(null);
        refetchRef.current?.();
        if (input.approve && data?.decideAiLimitRequest.still_stopped) notify(t('ai.limits.requests.stillStopped'), 'warning');
        else notifySuccess(input.approve ? t('ai.limits.requests.approved') : t('ai.limits.requests.declined'));
      } catch (error) {
        notifyError(parseApiError(error, t('ai.limits.saveFailed')));
      }
    },
    [decide, t]
  );

  return (
    <Stack>
      <PageHeader title={t('ai.limits.requests.title')} subtitle={t('ai.limits.requests.subtitle')} />
      <RequestsTable fetchRows={fetchRows} refetchRef={refetchRef} onAnswer={setAnswering} />
      {answering && <DecideDialog request={answering} onClose={() => setAnswering(null)} onSubmit={(input) => answer(answering, input)} />}
    </Stack>
  );
}
