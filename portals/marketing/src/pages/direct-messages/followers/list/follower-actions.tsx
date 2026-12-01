import { Tooltip } from '@mui/material';
import BlockIcon from '@mui/icons-material/Block';
import ForumIcon from '@mui/icons-material/ForumOutlined';
import LockOpenIcon from '@mui/icons-material/LockOpen';
import OpenInNewIcon from '@mui/icons-material/OpenInNew';
import SendIcon from '@mui/icons-material/Send';
import { DuncitIconButton } from '@duncit/buttons';
import { actionsColumn, type DuncitColumn } from '@duncit/table';
import type { Translate } from '@duncit/shell';
import { REASON_LABEL } from '../copy';
import type { SocialFollower } from '../queries';

interface Args {
  onMessage: (follower: SocialFollower) => void;
  onOpenChat: (platform: SocialFollower['platform'], chatId: string) => void;
  onMark: (follower: SocialFollower) => void;
}

/** Message, Open chat, Open profile and Do not message, at the end of a follower's row. */
export function followerActions({ onMessage, onOpenChat, onMark }: Args, t: Translate): DuncitColumn<SocialFollower> {
  return actionsColumn<SocialFollower>({
    width: 190,
    renderExtra: (row) => {
      const { conversation_id: chatId } = row;
      const off = row.reach === 'NONE';
      const messageTitle = off ? t(REASON_LABEL[row.reason]) : t('marketing.followers.message');
      const markTitle = t(row.do_not_message ? 'marketing.followers.unmarkDoNotMessage' : 'marketing.followers.markDoNotMessage');
      return (
        <>
          <Tooltip title={messageTitle}>
            {/* span keeps the tooltip working while the button is disabled */}
            <span>
              <DuncitIconButton size="small" color="primary" disabled={off} onClick={() => onMessage(row)} aria-label={messageTitle} data-testid={`follower-message-${row.id}`}>
                <SendIcon fontSize="small" />
              </DuncitIconButton>
            </span>
          </Tooltip>
          {chatId && (
            <Tooltip title={t('marketing.followers.openChat')}>
              <DuncitIconButton size="small" onClick={() => onOpenChat(row.platform, chatId)} data-testid={`follower-chat-${row.id}`}>
                <ForumIcon fontSize="small" />
              </DuncitIconButton>
            </Tooltip>
          )}
          {row.profile_url && (
            <Tooltip title={t('marketing.followers.openProfile')}>
              <DuncitIconButton size="small" component="a" href={row.profile_url} target="_blank" rel="noopener noreferrer" data-testid={`follower-profile-${row.id}`}>
                <OpenInNewIcon fontSize="small" />
              </DuncitIconButton>
            </Tooltip>
          )}
          <Tooltip title={markTitle}>
            <DuncitIconButton size="small" onClick={() => onMark(row)} data-testid={`follower-mark-${row.id}`}>
              {row.do_not_message ? <LockOpenIcon fontSize="small" /> : <BlockIcon fontSize="small" />}
            </DuncitIconButton>
          </Tooltip>
        </>
      );
    },
  });
}
