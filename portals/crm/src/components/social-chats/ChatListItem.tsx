import { Avatar, Chip, ListItemButton, Stack, Typography } from '@mui/material';
import { useDateFormat } from '@duncit/app-settings';
import { useTranslation } from '@duncit/shell';
import type { SocialChatMatch } from '@duncit/gql-types';
import NetworkIcon from './NetworkIcon';
import { LABEL_VIEW, MATCH_KEY, NETWORK_KEY, personOf } from './socialChatLabels';

/** "Score 82 · Hot lead"; nothing until the AI has read the chat. */
function ScoreChip({ chat }: Readonly<{ chat: SocialChatMatch }>) {
  const { t } = useTranslation();
  if (typeof chat.chat_score !== 'number') return null;
  const score = String(chat.chat_score);
  if (!chat.chat_label) return <Chip size="small" variant="outlined" label={t('socialChats.scoreOnly', { vars: { score } })} />;
  const view = LABEL_VIEW[chat.chat_label];
  return <Chip size="small" variant="outlined" color={view.color} label={t('socialChats.score', { vars: { score, label: t(view.key) } })} />;
}

interface Props {
  chat: SocialChatMatch;
  selected: boolean;
  onSelect: (conversationId: string) => void;
}

/** One chat: who, on which network and account, the last message, its score and what matched it to this person. */
export default function ChatListItem({ chat, selected, onSelect }: Readonly<Props>) {
  const { t } = useTranslation();
  const { formatDateTime } = useDateFormat();
  const name = personOf(chat) || t('socialChats.unknownPerson');
  const { username, avatar_url: avatar } = chat.participant;
  return (
    <ListItemButton
      selected={selected}
      aria-pressed={selected}
      onClick={() => onSelect(chat.conversation_id)}
      sx={{ alignItems: 'flex-start', gap: 1.5, borderRadius: 1 }}
      data-testid={`social-chat-${chat.conversation_id}`}
    >
      <Avatar src={avatar || undefined} alt="">
        {name.charAt(0).toUpperCase()}
      </Avatar>
      <Stack spacing={0.5} sx={{ minWidth: 0, flex: 1 }}>
        <Typography variant="subtitle2" noWrap>
          {name}
        </Typography>
        <Stack direction="row" spacing={0.5} sx={{ alignItems: 'center', color: 'text.secondary' }}>
          <NetworkIcon platform={chat.platform} />
          <Typography variant="caption" noWrap>
            {t('socialChats.onAccount', { vars: { network: t(NETWORK_KEY[chat.platform]), account: chat.account_name } })}
          </Typography>
        </Stack>
        {username && (
          <Typography variant="caption" sx={{ color: 'text.secondary' }}>
            @{username}
          </Typography>
        )}
        <Typography variant="body2" noWrap>
          {chat.last_message_text || t('socialChats.noMessage')}
        </Typography>
        {chat.last_message_at && (
          <Typography variant="caption" sx={{ color: 'text.secondary' }}>
            {formatDateTime(chat.last_message_at)}
          </Typography>
        )}
        <Stack direction="row" spacing={0.5} useFlexGap sx={{ flexWrap: 'wrap', alignItems: 'center' }}>
          <ScoreChip chat={chat} />
          <Typography variant="caption" sx={{ color: 'text.secondary' }}>
            {t('socialChats.matchedOn')}
          </Typography>
          {chat.mapped && <Chip size="small" color="success" variant="outlined" label={t('socialChats.matchMapped')} data-testid="social-chat-mapped" />}
          {chat.matched_on.map((field) => (
            <Chip key={field} size="small" variant="outlined" label={t(MATCH_KEY[field])} />
          ))}
        </Stack>
        {chat.chat_score_reason && (
          <Typography variant="caption" sx={{ color: 'text.secondary' }}>
            {chat.chat_score_reason}
          </Typography>
        )}
      </Stack>
    </ListItemButton>
  );
}
