import { Box, CircularProgress, Stack, Typography } from '@mui/material';
import ChatHistoryTop from '../../../components/chat-history/ChatHistoryTop';
import { useScrollUpHistory } from '../../../components/chat-history/useScrollUpHistory';
import ChatBubble from '../ChatBubble';
import { RISE_IN_SX } from '../../../components/motion/riseChildren';
import { dayLabel, showDaySeparator } from '../chatHelpers';
import type { SupportChatMessage } from '../queries';
import { useTranslation } from '../../../i18n/useTranslation';

interface Props {
  loading: boolean;
  messages: readonly SupportChatMessage[];
  agentLastReadAt: string | null;
  timeZone: string;
  typingText: string | null;
  formatTime: (iso: string) => string;
  onRetry: (msg: SupportChatMessage) => void;
  scrollRef: React.RefObject<HTMLDivElement | null>;
  onScroll: () => void;
  /** Scroll-up history: whether an older page may exist, and how to load it. */
  canLoadOlder: boolean;
  loadOlder: () => Promise<void>;
}

/** Scrollable chat transcript with day separators + a typing indicator (B10/B14a); reading up to the top loads older lines. */
export default function ChatMessageList({
  loading,
  messages,
  agentLastReadAt,
  timeZone,
  typingText,
  formatTime,
  onRetry,
  scrollRef,
  onScroll,
  canLoadOlder,
  loadOlder,
}: Readonly<Props>) {
  const { t } = useTranslation();
  const history = useScrollUpHistory({ scrollRef, oldestId: messages[0]?.id, canLoadOlder, loadOlder });
  let body: React.ReactNode;
  if (loading) {
    body = (
      <Box data-testid="support-chat-loading" sx={{ p: 4, textAlign: 'center' }}>
        <CircularProgress aria-label={t('mweb.a11y.loading')} size={22} />
      </Box>
    );
  } else if (messages.length === 0) {
    body = (
      <Typography
        data-testid="support-chat-empty"
        variant="body2"
        sx={{
          color: "text.secondary",
          p: 2,
          textAlign: 'center'
        }}>
        Start a conversation — our assistant replies instantly and connects you to a human when needed.
      </Typography>
    );
  } else {
    body = (
      <Stack spacing={1.25}>
        <ChatHistoryTop
          canLoadOlder={canLoadOlder}
          loadingOlder={history.loadingOlder}
          olderFailed={history.olderFailed}
          onShowOlder={history.showOlder}
        />
        {messages.map((m, i) => (
          <Box key={m.id}>
            {showDaySeparator(m.created_at, messages[i - 1]?.created_at, timeZone) && (
              <Stack
                sx={{
                  alignItems: "center",
                  my: 0.5
                }}>
                <Typography data-testid={`day-${m.id}`} variant="caption" sx={{ bgcolor: 'action.hover', color: 'text.secondary', px: 1.25, py: 0.25, borderRadius: 99, fontWeight: 600 }}>
                  {dayLabel(m.created_at, timeZone)}
                </Typography>
              </Stack>
            )}
            <ChatBubble
              msg={m}
              agentLastReadAt={agentLastReadAt}
              timeText={formatTime(m.created_at)}
              onRetry={m.failed ? () => onRetry(m) : undefined}
            />
          </Box>
        ))}
        {typingText && (
          <Typography
            data-testid="support-typing"
            role="status"
            variant="caption"
            sx={{
              color: "text.secondary",
              pl: 1,
              fontStyle: 'italic'
            }}>
            {typingText}
          </Typography>
        )}
      </Stack>
    );
  }

  return (
    <Box
      data-testid="support-chat-messages"
      role="log"
      aria-busy={history.loadingOlder}
      ref={scrollRef}
      onScroll={() => {
        onScroll();
        history.onScrollNearTop();
      }}
      sx={{ flex: 1, overflowY: 'auto', overscrollBehavior: 'contain', px: 0.5, ...RISE_IN_SX }}
    >
      {body}
    </Box>
  );
}
