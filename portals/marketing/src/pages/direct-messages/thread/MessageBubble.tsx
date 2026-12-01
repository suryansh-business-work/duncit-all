import { useState, type MouseEvent } from 'react';
import { Box, Chip, Stack, Typography } from '@mui/material';
import MoreVertIcon from '@mui/icons-material/MoreVert';
import { DuncitIconButton } from '@duncit/buttons';
import { useDateFormat, useTranslation } from '@duncit/app-settings';
import { useChatBubble } from '@duncit/shell';
import type { SocialMessage } from '../../inbox-page/dm.queries';
import BubbleContent from './BubbleContent';
import MessageMenu, { type MenuAnchor, type MessageMenuActions } from './MessageMenu';
import { useRightClick } from './useRightClick';

interface Props {
  message: SocialMessage;
  actions: MessageMenuActions;
}

function Meta({ message }: Readonly<{ message: SocialMessage }>) {
  const { t } = useTranslation();
  const { formatTime } = useDateFormat();
  const parts = [message.direction === 'OUT' ? message.sent_by_name : '', message.sent_at ? formatTime(message.sent_at) : ''];
  return (
    <Stack direction="row" spacing={0.5} useFlexGap sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
      <Typography variant="caption" color="text.secondary">
        {parts.filter(Boolean).join(' · ')}
      </Typography>
      {message.automated && <Chip size="small" variant="outlined" label={t('marketing.inbox.dmAutomated')} />}
      {message.tag === 'HUMAN_AGENT' && <Chip size="small" variant="outlined" label={t('marketing.inbox.dmHumanAgent')} />}
    </Stack>
  );
}

/**
 * One message: the person's on the left, ours on the right in the reader's own
 * chat theme, a refused one marked with why. A right-click (or the menu key, or
 * the button beside it) opens what can be done with it.
 */
export default function MessageBubble({ message, actions }: Readonly<Props>) {
  const { t } = useTranslation();
  const [anchor, setAnchor] = useState<MenuAnchor | null>(null);
  const bubble = useChatBubble();
  const ours = message.direction === 'OUT';
  const failed = message.status === 'FAILED';
  const row = useRightClick<HTMLDivElement>(setAnchor);
  const openHere = (event: MouseEvent<HTMLElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    setAnchor({ top: box.bottom, left: box.left });
  };
  return (
    <Stack sx={{ alignItems: ours ? 'flex-end' : 'flex-start' }} data-testid={`chat-message-${message.id}`}>
      <Stack direction={ours ? 'row-reverse' : 'row'} ref={row} sx={{ alignItems: 'flex-start', maxWidth: { xs: '95%', md: '80%' } }}>
        <Box
          sx={(theme) => ({
            px: 1.5,
            py: 1,
            minWidth: 0,
            borderRadius: 2,
            ...(ours ? bubble(theme) : { bgcolor: theme.palette.action.hover, color: theme.palette.text.primary }),
          })}
          data-testid={`chat-bubble-${message.id}`}
        >
          <BubbleContent message={message} onInsights={actions.onInsights} />
        </Box>
        <DuncitIconButton size="small" aria-label={t('marketing.chats.messageActions')} aria-haspopup="menu" onClick={openHere} data-testid={`chat-more-${message.id}`}>
          <MoreVertIcon fontSize="small" />
        </DuncitIconButton>
      </Stack>
      <Meta message={message} />
      {failed && (
        <Typography variant="caption" color="error" data-testid={`chat-failed-${message.id}`}>
          {t('marketing.inbox.replyFailed', { vars: { error: message.error } })}
        </Typography>
      )}
      {anchor && <MessageMenu message={message} anchor={anchor} actions={actions} onClose={() => setAnchor(null)} />}
    </Stack>
  );
}
