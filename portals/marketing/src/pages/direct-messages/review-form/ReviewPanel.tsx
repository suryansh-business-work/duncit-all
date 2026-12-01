import { Alert, Divider, LinearProgress, Stack, Typography } from '@mui/material';
import { parseApiError } from '@duncit/utils';
import { useTranslation } from '@duncit/app-settings';
import type { SocialChatScopeInput, SocialChatSummary } from '../queries';
import ChatReviewForm from './chat-review.form';
import SummaryView from './SummaryView';
import { useChatReviews } from './useChatReviews';

interface Props {
  scope: SocialChatScopeInput;
  onOpenChat: (conversationId: string, summary: SocialChatSummary) => void;
}

/** Ask the AI to review these chats, and read the reviews kept, newest first. */
export default function ReviewPanel({ scope, onOpenChat }: Readonly<Props>) {
  const { t } = useTranslation();
  const { summaries, loading, error, busy, review } = useChatReviews(scope);
  return (
    <Stack spacing={2}>
      <ChatReviewForm busy={busy} onSubmit={review} />
      {loading && <LinearProgress aria-label={t('marketing.chats.loading')} />}
      {error && <Alert severity="error">{parseApiError(error)}</Alert>}
      {summaries.length === 0 && !loading && (
        <Typography variant="body2" color="text.secondary">
          {t('marketing.chats.noReviews')}
        </Typography>
      )}
      <Stack spacing={2} divider={<Divider flexItem />}>
        {summaries.map((summary) => (
          <SummaryView key={summary.id} summary={summary} onOpenChat={onOpenChat} />
        ))}
      </Stack>
    </Stack>
  );
}
