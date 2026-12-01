import { Avatar, Badge, ListItemAvatar, ListItemButton, ListItemText, Stack, Typography } from '@mui/material';
import { useDateFormat, useTranslation } from '@duncit/app-settings';
import type { SocialConversation } from '../../inbox-page/dm.queries';
import AutoReplyTag from '../auto-reply/AutoReplyTag';
import LeadTag from '../LeadTag';
import { avatarOf, personOf } from '../copy';
import ScoreChip from '../ScoreChip';

interface Props {
  chat: SocialConversation;
  selected: boolean;
  onOpen: (id: string) => void;
}

/** One chat in the list: who, what they last said and when, how much is unread, its score, whose lead they are and whether the AI answers it. */
export default function ChatListItem({ chat, selected, onOpen }: Readonly<Props>) {
  const { t } = useTranslation();
  const { dayLabel, formatTime, dayKey, now } = useDateFormat();
  const at = chat.last_message_at;
  const isToday = at !== null && dayKey(at) === dayKey(now());
  const when = isToday ? formatTime(at) : dayLabel(at);
  return (
    <ListItemButton selected={selected} aria-current={selected || undefined} onClick={() => onOpen(chat.id)} sx={{ borderRadius: 1 }} data-testid={`chat-row-${chat.id}`}>
      <ListItemAvatar>
        <Badge color="primary" badgeContent={chat.unread_count} max={99} slotProps={{ badge: { 'aria-label': t('marketing.chats.unreadCount', { count: chat.unread_count }) } }}>
          <Avatar src={avatarOf(chat)} alt="" />
        </Badge>
      </ListItemAvatar>
      <ListItemText
        disableTypography
        primary={
          <Stack direction="row" spacing={1} sx={{ justifyContent: 'space-between' }}>
            <Typography variant="body2" noWrap sx={{ fontWeight: chat.unread_count > 0 ? 'bold' : undefined }}>
              {personOf(chat.participant, t)}
            </Typography>
            <Typography variant="caption" color="text.secondary" sx={{ whiteSpace: 'nowrap' }}>
              {when}
            </Typography>
          </Stack>
        }
        secondary={
          <Stack spacing={0.5}>
            <Typography variant="caption" color="text.secondary" noWrap>
              {chat.last_message_text}
            </Typography>
            <Stack direction="row" spacing={0.5} useFlexGap sx={{ flexWrap: 'wrap' }}>
              <ScoreChip chat={chat} />
              <LeadTag chat={chat} />
              <AutoReplyTag aiReply={chat.ai_reply} />
            </Stack>
          </Stack>
        }
      />
    </ListItemButton>
  );
}
