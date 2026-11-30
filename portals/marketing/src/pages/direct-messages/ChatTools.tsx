import { useState } from 'react';
import { Stack } from '@mui/material';
import AutoAwesomeIcon from '@mui/icons-material/AutoAwesome';
import DownloadIcon from '@mui/icons-material/Download';
import { DuncitButton } from '@duncit/buttons';
import { useTranslation } from '@duncit/app-settings';
import { useUserData } from '@duncit/user-context';
import { ChatExportDialog } from './export-form';
import type { SocialChatScopeInput, SocialChatSummary } from './queries';
import { ChatReviewDialog } from './review-form';
import { canManageChats } from './roles';

interface Props {
  /** The chats both tools cover: every network's, or one network's. */
  scope: SocialChatScopeInput;
  /** Open a chat a review names. */
  onOpenChat: (conversationId: string, summary: SocialChatSummary) => void;
}

/** The AI review and the export, over the chats the page shows. Taking people's messages out as a file is a manager's. */
export default function ChatTools({ scope, onOpenChat }: Readonly<Props>) {
  const { t } = useTranslation();
  const { user } = useUserData();
  const [open, setOpen] = useState<'review' | 'export' | null>(null);
  const close = () => setOpen(null);
  return (
    <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: 'wrap' }}>
      <DuncitButton variant="outlined" startIcon={<AutoAwesomeIcon />} onClick={() => setOpen('review')} data-testid="dm-review">
        {t('marketing.chats.review')}
      </DuncitButton>
      {canManageChats(user?.roles) && (
        <DuncitButton variant="outlined" startIcon={<DownloadIcon />} onClick={() => setOpen('export')} data-testid="dm-export">
          {t('marketing.chats.export')}
        </DuncitButton>
      )}
      {open === 'review' && (
        <ChatReviewDialog
          scope={scope}
          onClose={close}
          onOpenChat={(id, summary) => {
            close();
            onOpenChat(id, summary);
          }}
        />
      )}
      {open === 'export' && <ChatExportDialog scope={scope} onClose={close} />}
    </Stack>
  );
}
