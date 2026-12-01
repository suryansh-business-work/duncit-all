import { useId } from 'react';
import { Dialog, DialogActions, DialogContent, DialogTitle } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { useTranslation } from '@duncit/app-settings';
import type { SocialChatScopeInput, SocialChatSummary } from '../queries';
import ReviewPanel from './ReviewPanel';

interface Props {
  scope: SocialChatScopeInput;
  onClose: () => void;
  onOpenChat: (conversationId: string, summary: SocialChatSummary) => void;
}

/** The AI review of every chat the page covers. */
export default function ChatReviewDialog({ scope, onClose, onOpenChat }: Readonly<Props>) {
  const { t } = useTranslation();
  const titleId = useId();
  return (
    <Dialog open onClose={onClose} fullWidth maxWidth="md" aria-labelledby={titleId} data-testid="chat-review-dialog">
      <DialogTitle id={titleId}>{t('marketing.chats.reviewTitle')}</DialogTitle>
      <DialogContent>
        <ReviewPanel scope={scope} onOpenChat={onOpenChat} />
      </DialogContent>
      <DialogActions>
        <DuncitButton onClick={onClose}>{t('shell.common.close')}</DuncitButton>
      </DialogActions>
    </Dialog>
  );
}
