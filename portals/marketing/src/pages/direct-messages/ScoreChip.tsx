import { Chip } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';
import type { SocialConversation } from '../inbox-page/dm.queries';
import { CHAT_LABEL, CHAT_LABEL_COLORS } from './copy';

type Scored = Pick<SocialConversation, 'chat_score' | 'chat_label'>;

/** The AI's read of a chat: what it is and its score out of 100. Nothing until it has been read. */
export default function ScoreChip({ chat }: Readonly<{ chat: Scored }>) {
  const { t } = useTranslation();
  if (chat.chat_score === null || chat.chat_label === null) return null;
  return (
    <Chip
      size="small"
      variant="outlined"
      color={CHAT_LABEL_COLORS[chat.chat_label]}
      label={t('marketing.chats.scoreChip', { vars: { label: t(CHAT_LABEL[chat.chat_label]), score: chat.chat_score } })}
      data-testid="chat-score"
    />
  );
}
