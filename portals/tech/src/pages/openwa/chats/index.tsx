import { useState } from 'react';
import { skipToken, useQuery } from '@apollo/client/react';
import { Alert, Card, CardContent, Stack, Typography } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';
import { fireAndForget, logs } from '@duncit/logs';
import { PageHeader, QueryGuard } from '@duncit/ui';
import { parseApiError } from '@duncit/utils';
import EvidenceBanner from '../components/EvidenceBanner';
import { OPENWA_ACCOUNTS, OPENWA_CHAT_HISTORY, type ChatHistoryView } from '../queries';
import { useAction } from '../shared';
import ChatHistoryForm from './chat-history.form';
import { toHistoryInput, type ChatHistoryValues } from './chat-history.types';
import ChatInfoCard from './ChatInfoCard';
import MessagesTable from './MessagesTable';

type HistoryInput = ReturnType<typeof toHistoryInput>;

/** A read that never reached the chat: its empty list means nothing about the chat. */
const UNREAD = new Set(['UNVERIFIED', 'UNSUPPORTED']);

function HistoryResult({ history }: Readonly<{ history: ChatHistoryView }>) {
  const { t } = useTranslation();
  const unread = UNREAD.has(history.evidence.verification) && history.messages.length === 0;
  return (
    <Stack spacing={2}>
      <EvidenceBanner evidence={history.evidence} />
      <ChatInfoCard chat={history.chat} history={history} />
      {unread ? (
        <Alert severity="error">{t('openwa.chats.notRead')}</Alert>
      ) : (
        <Card variant="outlined">
          <CardContent>
            <Typography variant="subtitle1" component="h2" sx={{ fontWeight: 700, mb: 1 }}>
              {t('openwa.chats.messagesCount', { vars: { count: history.messages.length } })}
            </Typography>
            <MessagesTable messages={history.messages} />
          </CardContent>
        </Card>
      )}
    </Stack>
  );
}

/** Tech › OpenWA › Chats & history: read any chat's messages, live or cached, with how far to trust them. */
export default function OpenWaChatsPage() {
  const { t } = useTranslation();
  const [input, setInput] = useState<HistoryInput | null>(null);
  const accounts = useQuery(OPENWA_ACCOUNTS, { fetchPolicy: 'cache-and-network' });
  const history = useQuery(OPENWA_CHAT_HISTORY, input ? { variables: { input }, fetchPolicy: 'network-only' } : skipToken);
  const { run, pending } = useAction();
  const read = (values: ChatHistoryValues) => {
    const next = toHistoryInput(values);
    // The same question again is a fresh read, not the answer already on screen.
    if (input && JSON.stringify(next) === JSON.stringify(input)) {
      fireAndForget(run('read', () => history.refetch(), ''), logs.portal.tech, 'OpenWaChats', 'reread');
    } else {
      setInput(next);
    }
  };
  const answer = input ? history.data?.openwaChatHistory : undefined;
  return (
    <Stack spacing={2.5}>
      <PageHeader title={t('openwa.chats.title')} subtitle={t('openwa.chats.subtitle')} />
      {accounts.error ? <Alert severity="warning">{t('openwa.chats.accountsFailed', { vars: { reason: parseApiError(accounts.error) } })}</Alert> : null}
      <ChatHistoryForm accounts={accounts.data?.openwaAccounts ?? []} reading={(!!input && history.loading) || pending === 'read'} onSubmit={read} />
      {input ? (
        <QueryGuard loading={history.loading && !answer} error={answer ? undefined : history.error} errorText={parseApiError(history.error)}>
          {answer ? <HistoryResult history={answer} /> : null}
        </QueryGuard>
      ) : (
        <Typography variant="body2" sx={{ color: 'text.secondary' }}>
          {t('openwa.chats.pickChat')}
        </Typography>
      )}
    </Stack>
  );
}
