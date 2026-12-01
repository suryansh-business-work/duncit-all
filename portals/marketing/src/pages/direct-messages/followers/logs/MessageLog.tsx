import { useCallback, useMemo, useRef } from 'react';
import { useApolloClient, useMutation } from '@apollo/client/react';
import { notify, useConfirm } from '@duncit/dialogs';
import { DuncitTable, useApolloTableFetch } from '@duncit/table';
import { parseApiError } from '@duncit/utils';
import { useDateFormat, useTranslation } from '@duncit/app-settings';
import { CANCEL_SOCIAL_FOLLOWER_MESSAGES, SOCIAL_FOLLOWER_MESSAGES_TABLE, type SocialFollowerAccount, type SocialFollowerMessage } from '../queries';
import { getMessageColumns } from './log-columns';

const getRowId = (row: SocialFollowerMessage) => row.id;

/** Every message to a follower: sent, waiting, refused, left out or sent by hand, with who sent it and why it did not go. */
export default function MessageLog({ accounts }: Readonly<{ accounts: readonly SocialFollowerAccount[] }>) {
  const { t } = useTranslation();
  const client = useApolloClient();
  const confirm = useConfirm();
  const { formatDateTime } = useDateFormat();
  const refetchRef = useRef<(() => void) | null>(null);
  const [cancelMut] = useMutation<{ cancelSocialFollowerMessages: number | null }>(CANCEL_SOCIAL_FOLLOWER_MESSAGES);

  const stop = useCallback(
    async (batchId: string) => {
      const agreed = await confirm({ title: t('marketing.followers.stopTitle'), message: t('marketing.followers.stopBody'), confirmLabel: t('marketing.followers.stopSend'), destructive: true });
      if (!agreed) return;
      try {
        const { data } = await cancelMut({ variables: { batch_id: batchId } });
        notify(t('marketing.followers.stopped', { count: data?.cancelSocialFollowerMessages ?? 0 }), 'success');
        refetchRef.current?.();
      } catch (error_) {
        notify(parseApiError(error_), 'error');
      }
    },
    [cancelMut, confirm, t]
  );

  const fetchRows = useApolloTableFetch<SocialFollowerMessage>(client, SOCIAL_FOLLOWER_MESSAGES_TABLE, 'socialFollowerMessagesTable');
  const columns = useMemo(() => getMessageColumns({ accounts, formatDateTime, onStop: stop }, t), [accounts, formatDateTime, stop, t]);
  return (
    <DuncitTable<SocialFollowerMessage>
      tableId="marketing-follower-messages"
      ariaLabel={t('marketing.followers.logLabel')}
      columns={columns}
      fetchRows={fetchRows}
      getRowId={getRowId}
      refetchRef={refetchRef}
      emptyText={t('marketing.followers.logEmpty')}
      searchPlaceholder={t('marketing.followers.logSearch')}
      defaultSort={{ field: 'created_at', dir: 'desc' }}
    />
  );
}
