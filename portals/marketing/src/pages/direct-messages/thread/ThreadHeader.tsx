import { Avatar, Stack, Tooltip, Typography } from '@mui/material';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import DownloadIcon from '@mui/icons-material/Download';
import InfoOutlinedIcon from '@mui/icons-material/InfoOutlined';
import { DuncitIconButton } from '@duncit/buttons';
import { useTranslation } from '@duncit/app-settings';
import { ChatThemeButton, type ChatTheme } from '@duncit/shell';
import type { SocialConversation } from '../../inbox-page/dm.queries';
import { avatarOf, personOf } from '../copy';
import ScoreChip from '../ScoreChip';

interface Props {
  conversation: SocialConversation;
  theme: ChatTheme;
  onTheme: (theme: ChatTheme) => void;
  onBack: () => void;
  onDetails: () => void;
  /** Null for someone who may not take chats out as a file. */
  onExport: (() => void) | null;
}

/** Who the open chat is with and through which account. Back to the list and the details are buttons only where they are not beside it. */
export default function ThreadHeader({ conversation, theme, onTheme, onBack, onDetails, onExport }: Readonly<Props>) {
  const { t } = useTranslation();
  const { participant } = conversation;
  const under = [participant.username && `@${participant.username}`, conversation.account_name].filter(Boolean).join(' · ');
  return (
    <Stack direction="row" spacing={1} sx={{ alignItems: 'center', p: 1.5, borderBottom: 1, borderColor: 'divider' }}>
      <Tooltip title={t('marketing.chats.backToList')}>
        <DuncitIconButton aria-label={t('marketing.chats.backToList')} onClick={onBack} sx={{ display: { md: 'none' } }} data-testid="chat-back">
          <ArrowBackIcon />
        </DuncitIconButton>
      </Tooltip>
      <Avatar src={avatarOf(conversation)} alt="" />
      <Stack sx={{ flex: 1, minWidth: 0 }}>
        <Typography variant="subtitle1" component="h2" noWrap>
          {personOf(participant, t)}
        </Typography>
        <Typography variant="caption" color="text.secondary" noWrap>
          {under}
        </Typography>
      </Stack>
      <ScoreChip chat={conversation} />
      <ChatThemeButton theme={theme} onPick={onTheme} />
      {onExport && (
        <Tooltip title={t('marketing.chats.exportThis')}>
          <DuncitIconButton aria-label={t('marketing.chats.exportThis')} onClick={onExport} data-testid="chat-export-this">
            <DownloadIcon />
          </DuncitIconButton>
        </Tooltip>
      )}
      <Tooltip title={t('marketing.chats.details')}>
        <DuncitIconButton aria-label={t('marketing.chats.details')} onClick={onDetails} sx={{ display: { lg: 'none' } }} data-testid="chat-details-open">
          <InfoOutlinedIcon />
        </DuncitIconButton>
      </Tooltip>
    </Stack>
  );
}
