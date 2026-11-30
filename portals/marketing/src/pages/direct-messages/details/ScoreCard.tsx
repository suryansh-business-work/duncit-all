import { LinearProgress, Stack, Typography } from '@mui/material';
import AutoAwesomeIcon from '@mui/icons-material/AutoAwesome';
import { DuncitButton } from '@duncit/buttons';
import { useDateFormat, useTranslation } from '@duncit/app-settings';
import type { SocialConversation } from '../../inbox-page/dm.queries';
import ScoreChip from '../ScoreChip';

interface Props {
  conversation: SocialConversation;
  scoring: boolean;
  onScore: () => Promise<boolean>;
}

/** The chat's score out of 100, what the AI made of it and why, and a way to have it read again. */
export default function ScoreCard({ conversation, scoring, onScore }: Readonly<Props>) {
  const { t } = useTranslation();
  const { formatDateTime } = useDateFormat();
  const { chat_score: score, chat_scored_at: at } = conversation;
  return (
    <Stack spacing={1} data-testid="chat-score-card">
      <Typography variant="subtitle2" component="h3">
        {t('marketing.chats.score')}
      </Typography>
      {score === null ? (
        <Typography variant="body2" color="text.secondary">
          {t('marketing.chats.notScored')}
        </Typography>
      ) : (
        <>
          <ScoreChip chat={conversation} />
          <LinearProgress variant="determinate" value={score} aria-label={t('marketing.chats.score')} />
          <Typography variant="body2">{conversation.chat_score_reason}</Typography>
        </>
      )}
      {at && (
        <Typography variant="caption" color="text.secondary">
          {t('marketing.chats.scoredAt', { vars: { at: formatDateTime(at) } })}
        </Typography>
      )}
      <DuncitButton size="small" startIcon={<AutoAwesomeIcon />} onClick={onScore} loading={scoring} data-testid="chat-score-again">
        {t('marketing.chats.scoreAgain')}
      </DuncitButton>
    </Stack>
  );
}
