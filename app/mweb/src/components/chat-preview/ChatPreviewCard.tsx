import { useEffect, useRef } from 'react';
import { useNavigate } from 'react-router';
import { Alert, Box, Chip, Paper, Skeleton, Stack, Typography } from '@mui/material';
import ChatBubbleOutlineIcon from '@mui/icons-material/ChatBubbleOutlineRounded';
import LockOutlinedIcon from '@mui/icons-material/LockOutlined';
import { DuncitButton } from '@duncit/buttons';
import { chatPreviewAction, chatRoomPath, type ChatPreviewKind } from '@duncit/utils';
import { useTranslation } from '../../i18n/useTranslation';
import ChatHistoryTop from '../chat-history/ChatHistoryTop';
import { useScrollUpHistory } from '../chat-history/useScrollUpHistory';
import { FIXED_PANEL_SX } from '../scroll-panel/scrollPanelSx';
import ChatPreviewLine from './ChatPreviewLine';
import { useChatPreview } from './useChatPreview';

interface ChatPreviewCardProps {
  kind: ChatPreviewKind;
  /** The pod's or club's document id. */
  id: string;
  /** A club visitor joins the room by following the club; the card re-reads after. */
  onJoinClub?: () => Promise<void>;
  /** The pod is over: nobody can book into its chat, or write in it, any more. */
  isExpired?: boolean;
}

/** A room nobody wrote in: an invitation while it is open, a plain fact once the pod is over. */
const emptyKey = (isExpired: boolean) => (isExpired ? 'mweb.chat.noMessagesEnded' : 'mweb.chat.noMessagesYet');

/**
 * The chat at the bottom of a pod's or a club's details: everything said in the
 * room, newest at the bottom, readable by anyone signed in. A member opens the
 * room to post; a visitor is told what to do first, or that a past pod's chat
 * is closed. App twin:
 * components/chat-preview/ChatPreviewCard.
 */
export default function ChatPreviewCard({ kind, id, onJoinClub, isExpired = false }: Readonly<ChatPreviewCardProps>) {
  const navigate = useNavigate();
  const { t } = useTranslation();
  const chat = useChatPreview(kind, id);
  const listRef = useRef<HTMLDivElement>(null);
  const titleId = `chat-preview-title-${id}`;
  const history = useScrollUpHistory({
    scrollRef: listRef,
    oldestId: chat.messages[0]?.id,
    canLoadOlder: chat.canLoadEarlier,
    loadOlder: chat.loadEarlier,
  });

  // Open on the newest line, as a chat does — only when the newest line
  // changes, never when an older page is put above what the reader is looking at.
  const newestId = chat.messages.at(-1)?.id;
  useEffect(() => {
    const list = listRef.current;
    if (list) list.scrollTop = list.scrollHeight;
  }, [newestId]);

  const action = chatPreviewAction(kind, !!chat.preview?.is_member, isExpired);
  const lockedHint = kind === 'POD' ? t('mweb.chat.podChatLocked') : t('mweb.chatRoom.joinToChat');

  // One height whatever the card holds, so the details page never jumps.
  let body;
  if (chat.loading) {
    body = (
      <Box sx={FIXED_PANEL_SX}>
        <Skeleton variant="rounded" height="100%" data-testid="chat-preview-loading" />
      </Box>
    );
  } else if (chat.error) {
    body = (
      <Box sx={FIXED_PANEL_SX}>
        <Alert
          severity="error"
          data-testid="chat-preview-error"
          action={<DuncitButton size="small" onClick={chat.retry}>{t('mweb.chat.previewRetry')}</DuncitButton>}
        >
          {t('mweb.chat.previewFailed')}
        </Alert>
      </Box>
    );
  } else if (chat.messages.length === 0) {
    body = (
      <Box sx={{ ...FIXED_PANEL_SX, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <Typography variant="body2" color="text.secondary" role="status" data-testid="chat-preview-empty">
          {t(emptyKey(isExpired))}
        </Typography>
      </Box>
    );
  } else {
    body = (
      <Box
        ref={listRef}
        role="log"
        aria-labelledby={titleId}
        aria-busy={history.loadingOlder}
        data-testid="chat-preview-list"
        onScroll={history.onScrollNearTop}
        sx={FIXED_PANEL_SX}
      >
        <Stack spacing={1.5}>
          <ChatHistoryTop
            canLoadOlder={chat.canLoadEarlier}
            loadingOlder={history.loadingOlder}
            olderFailed={history.olderFailed}
            onShowOlder={history.showOlder}
          />
          {chat.messages.map((m) => (
            <ChatPreviewLine key={m.id} message={m} />
          ))}
        </Stack>
      </Box>
    );
  }

  return (
    <Stack spacing={1.25} component="section" aria-labelledby={titleId} data-testid={`chat-preview-${kind.toLowerCase()}`}>
      <Stack direction="row" sx={{ alignItems: 'center', justifyContent: 'space-between' }}>
        <Box>
          <Typography id={titleId} variant="h6" component="h2">
            {kind === 'POD' ? t('mweb.chat.podChat') : t('mweb.chat.clubChat')}
          </Typography>
          {chat.preview && (
            <Stack direction="row" spacing={0.75} sx={{ alignItems: 'center' }} data-testid="chat-preview-status">
              <Box aria-hidden sx={{ width: 8, height: 8, borderRadius: '50%', bgcolor: chat.preview.closed ? 'text.disabled' : 'primary.main' }} />
              <Typography variant="body2" color={chat.preview.closed ? 'text.secondary' : 'primary'}>
                {chat.preview.closed ? t('mweb.chatRoom.ended') : t('mweb.chat.liveNow')}
              </Typography>
            </Stack>
          )}
        </Box>
        {chat.total > 0 && (
          <Chip color="primary" size="small" data-testid="chat-preview-count" label={t('mweb.chat.messageCount', { count: chat.total })} />
        )}
      </Stack>
      <Paper variant="outlined" sx={{ p: 2 }}>
        <Stack spacing={2}>
          {body}
          {chat.preview && action === 'OPEN' && (
            <DuncitButton
              variant="contained"
              fullWidth
              startIcon={<ChatBubbleOutlineIcon />}
              data-testid="chat-preview-open"
              onClick={() => navigate(chatRoomPath(kind, id))}
            >
              {t('mweb.chat.openChat')}
            </DuncitButton>
          )}
          {chat.preview && action === 'POD_ENDED' && (
            <Typography variant="body2" color="text.secondary" data-testid="chat-preview-ended" sx={{ textAlign: 'center' }}>
              {t('mweb.chat.podChatEnded')}
            </Typography>
          )}
          {chat.preview && (action === 'JOIN_CLUB' || action === 'BOOK_POD') && (
            <Stack spacing={1}>
              <DuncitButton
                variant="contained"
                fullWidth
                startIcon={<LockOutlinedIcon />}
                disabled={action === 'BOOK_POD'}
                aria-describedby={`${titleId}-hint`}
                data-testid="chat-preview-join"
                onClick={
                  onJoinClub &&
                  (async () => {
                    await onJoinClub();
                    await chat.retry();
                  })
                }
              >
                {t('mweb.chat.joinRoom')}
              </DuncitButton>
              <Typography id={`${titleId}-hint`} variant="body2" color="text.secondary" sx={{ textAlign: 'center' }}>
                {lockedHint}
              </Typography>
            </Stack>
          )}
        </Stack>
      </Paper>
    </Stack>
  );
}
