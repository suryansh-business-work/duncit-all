import { Card, CardContent, Chip, Stack, Typography } from '@mui/material';
import { useDateFormat, useTranslation } from '@duncit/app-settings';
import type { ChatHistoryView } from '../queries';

type Chat = NonNullable<ChatHistoryView['chat']>;

/** The chat that was read: its name, kind, community and size, and when it was last read live or cached. */
export default function ChatInfoCard({ chat, history }: Readonly<{ chat: Chat | null | undefined; history: ChatHistoryView }>) {
  const { t } = useTranslation();
  const { formatDateTime } = useDateFormat();
  const times = [
    history.live_read_at ? t('openwa.chats.liveReadAt', { vars: { time: formatDateTime(history.live_read_at) } }) : '',
    history.cache_newest_at ? t('openwa.chats.cacheNewestAt', { vars: { time: formatDateTime(history.cache_newest_at) } }) : '',
  ].filter(Boolean);
  return (
    <Card variant="outlined">
      <CardContent>
        <Stack spacing={1}>
          <Typography variant="subtitle1" component="h2" sx={{ fontWeight: 700 }}>
            {chat?.name || chat?.jid || t('openwa.chats.unknownChat')}
          </Typography>
          {chat ? (
            <Stack direction="row" spacing={1} sx={{ flexWrap: 'wrap', rowGap: 1 }}>
              <Chip size="small" label={chat.kind} />
              {chat.is_community ? <Chip size="small" color="info" label={t('openwa.chats.community')} /> : null}
              {chat.participants_count == null ? null : <Chip size="small" label={t('openwa.chats.members', { vars: { count: chat.participants_count } })} />}
            </Stack>
          ) : null}
          {chat?.community_jid ? <Typography variant="body2">{t('openwa.chats.partOf', { vars: { community: chat.community_jid } })}</Typography> : null}
          {chat?.description ? <Typography variant="body2" sx={{ color: 'text.secondary' }}>{chat.description}</Typography> : null}
          {times.map((time) => (
            <Typography key={time} variant="caption" sx={{ color: 'text.secondary' }}>
              {time}
            </Typography>
          ))}
        </Stack>
      </CardContent>
    </Card>
  );
}
