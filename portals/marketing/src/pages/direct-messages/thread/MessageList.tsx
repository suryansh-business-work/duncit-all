import { Fragment, useEffect, useRef } from 'react';
import { Chip, Stack, Typography } from '@mui/material';
import { useDateFormat, useTranslation } from '@duncit/app-settings';
import type { SocialMessage } from '../../inbox-page/dm.queries';
import MessageBubble from './MessageBubble';
import type { MessageMenuActions } from './MessageMenu';

interface Props {
  messages: readonly SocialMessage[];
  /** Replies are closed: the chat is faded, still readable. */
  faded: boolean;
  actions: MessageMenuActions;
}

/** A closed chat steps back by twice the theme's own "activated" tint, so it fades the same in light and dark. */
const FADE_STEPS = 2;

/** The messages, oldest first, under the day they were sent; a new one scrolls into view. */
export default function MessageList({ messages, faded, actions }: Readonly<Props>) {
  const { t } = useTranslation();
  const { dayKey, dayLabel } = useDateFormat();
  const end = useRef<HTMLDivElement>(null);
  const lastId = messages.at(-1)?.id;
  useEffect(() => {
    const list = end.current?.parentElement;
    list?.scrollTo({ top: list.scrollHeight });
  }, [lastId]);
  return (
    <Stack
      role="log"
      aria-label={t('marketing.inbox.dmThreadLabel')}
      tabIndex={0}
      spacing={1.5}
      sx={(theme) => ({ flex: 1, minHeight: 0, overflowY: 'auto', p: 2, opacity: faded ? 1 - FADE_STEPS * theme.palette.action.activatedOpacity : 1 })}
      data-testid="chat-messages"
      data-faded={faded}
    >
      {messages.length === 0 && (
        <Typography variant="body2" color="text.secondary">
          {t('marketing.inbox.dmNoMessages')}
        </Typography>
      )}
      {messages.map((message, at) => (
        <Fragment key={message.id}>
          {dayKey(message.sent_at) !== dayKey(messages[at - 1]?.sent_at) && <Chip size="small" label={dayLabel(message.sent_at)} sx={{ alignSelf: 'center' }} data-testid="chat-day" />}
          <MessageBubble message={message} actions={actions} />
        </Fragment>
      ))}
      <div ref={end} />
    </Stack>
  );
}
