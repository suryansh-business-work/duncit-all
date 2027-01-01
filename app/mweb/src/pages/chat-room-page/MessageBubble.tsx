import type { KeyboardEvent, MouseEvent } from 'react';
import { Avatar, Box, IconButton, Paper, Stack, Typography } from '@mui/material';
import MoreHorizIcon from '@mui/icons-material/MoreHoriz';
import { chatBubbleCorners, type ChatGroupEdges } from '@duncit/utils';
import { formatTime } from '../../utils/dateFormat';
import { useTranslation } from '../../i18n/useTranslation';
import BubbleContent from './BubbleContent';
import MessageQuote from './MessageQuote';
import ReactionRow from './ReactionRow';

interface MessageBubbleProps {
  message: any;
  mine: boolean;
  /** Opens the reaction picker; absent where lines take no reactions (the bubble is then not a button). */
  onOpenReact?: (el: HTMLElement, id: string) => void;
  /** Opens the message's React / Reply / Delete / Report menu. */
  onOpenActions?: (el: HTMLElement, id: string) => void;
  /** Opens a photo full screen, where it can be zoomed. */
  onOpenImage?: (id: string) => void;
  /** A reply's quote was activated: show the original. */
  onJumpTo?: (id: string) => void;
  /** A highlighted @mention was activated. */
  onOpenProfile?: (userId: string) => void;
  /** Where the line sits in its sender's run; a line on its own when omitted. */
  edges?: ChatGroupEdges;
}

const ALONE: ChatGroupEdges = { first: true, last: true };
const AVATAR = 30;

/** The face beside someone else's bubble: shown at the end of their run, held open above it. */
function Lead({ name, photo, last }: Readonly<{ name?: string | null; photo?: string | null; last: boolean }>) {
  if (!last) return <Box aria-hidden sx={{ width: AVATAR, flexShrink: 0 }} />;
  return (
    <Avatar alt="" src={photo || undefined} sx={{ width: AVATAR, height: AVATAR, fontSize: 13 }}>
      {(name || '?').charAt(0)}
    </Avatar>
  );
}

/**
 * What makes the bubble open the reaction picker: a button reached by Tab that
 * answers a double-click, Enter or Space (2.1.1). Without a picker the bubble
 * is plain text — no role, no tab stop.
 */
function reactTriggerProps(onOpenReact: MessageBubbleProps['onOpenReact'], id: string) {
  if (!onOpenReact) return {};
  return {
    role: 'button',
    tabIndex: 0,
    onDoubleClick: (e: MouseEvent<HTMLElement>) => onOpenReact(e.currentTarget, id),
    onKeyDown: (e: KeyboardEvent<HTMLElement>) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        onOpenReact(e.currentTarget, id);
      }
    },
  };
}

export default function MessageBubble({
  message,
  mine,
  onOpenReact,
  onOpenActions,
  onOpenImage,
  onJumpTo,
  onOpenProfile,
  edges = ALONE,
}: Readonly<MessageBubbleProps>) {
  const { t } = useTranslation();
  const m = message;
  // Muted ink only on the paper bubble: faded white on the red fill fails 4.5:1.
  const metaInk = mine ? 'inherit' : 'text.secondary';
  const corners = chatBubbleCorners(mine, edges);
  return (
    <Stack
      direction="row"
      spacing={1}
      data-testid={`chat-message-${m.id}`}
      data-message-id={m.id}
      sx={{ justifyContent: mine ? 'flex-end' : 'flex-start', alignItems: 'flex-end' }}
    >
      {!mine && <Lead name={m.user_name} photo={m.user_photo} last={edges.last} />}
      <Box
        sx={{ display: 'flex', flexDirection: 'column', alignItems: mine ? 'flex-end' : 'flex-start', maxWidth: '78%', minWidth: 0 }}
      >
      <Paper
        {...reactTriggerProps(onOpenReact, m.id)}
        sx={{
          p: 1.15,
          px: 1.5,
          maxWidth: '100%',
          bgcolor: mine ? 'primary.main' : 'background.paper',
          color: mine ? 'primary.contrastText' : 'text.primary',
          borderTopLeftRadius: `${corners.topLeft}px`,
          borderTopRightRadius: `${corners.topRight}px`,
          borderBottomLeftRadius: `${corners.bottomLeft}px`,
          borderBottomRightRadius: `${corners.bottomRight}px`,
          cursor: onOpenReact ? 'pointer' : 'default',
          border: mine ? 0 : '1px solid var(--duncit-card-border)',
          boxShadow: 'none',
        }}
      >
        {!mine && edges.first && (
          <Typography
            variant="caption"
            sx={{ fontWeight: 700, color: 'accent.main', display: 'block' }}
          >
            {m.user_name || 'User'}
          </Typography>
        )}
        {m.reply_to && !m.deleted && (
          <MessageQuote quote={m.reply_to} mine={mine} onJump={(id) => onJumpTo?.(id)} />
        )}
        {m.deleted ? (
          <Typography variant="body2" sx={{ fontStyle: 'italic', color: metaInk }}>
            deleted
          </Typography>
        ) : (
          <BubbleContent message={m} mine={mine} onOpenImage={onOpenImage} onOpenProfile={onOpenProfile} />
        )}
        <Typography variant="caption" sx={{ color: metaInk, display: 'block', mt: 0.5, textAlign: 'right' }}>
          {formatTime(m.createdAt)}
          {m.edited_at && !m.deleted ? ` · ${t('mweb.chatRoom.edited')}` : ''}
        </Typography>
      </Paper>
      <ReactionRow messageId={m.id} reactions={m.reactions} />
      </Box>
      {onOpenActions && !m.deleted && (
        <IconButton
          size="small"
          aria-label={t('mweb.chatRoom.messageActions')}
          data-testid={`chat-message-more-${m.id}`}
          onClick={(e) => onOpenActions(e.currentTarget, m.id)}
          sx={{ order: mine ? -1 : 1, alignSelf: 'center', color: 'text.secondary' }}
        >
          <MoreHorizIcon fontSize="small" />
        </IconButton>
      )}
    </Stack>
  );
}
