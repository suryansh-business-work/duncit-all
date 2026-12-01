import { Chip } from '@mui/material';
import PauseCircleOutlinedIcon from '@mui/icons-material/PauseCircleOutlined';
import SmartToyOutlinedIcon from '@mui/icons-material/SmartToyOutlined';
import { useTranslation } from '@duncit/app-settings';
import type { SocialChatAiReply } from '../../inbox-page/dm.queries';

/** Whether the AI answers the chat, or stopped and waits for a person. Nothing where it was never switched on. */
export default function AutoReplyTag({ aiReply }: Readonly<{ aiReply: SocialChatAiReply }>) {
  const { t } = useTranslation();
  if (!aiReply.enabled) return null;
  return aiReply.paused ? (
    <Chip size="small" color="warning" variant="outlined" icon={<PauseCircleOutlinedIcon />} label={t('marketing.chats.aiPaused')} data-testid="chat-ai-tag" />
  ) : (
    <Chip size="small" variant="outlined" icon={<SmartToyOutlinedIcon />} label={t('marketing.chats.aiOn')} data-testid="chat-ai-tag" />
  );
}
