import { useState } from 'react';
import { Navigate } from 'react-router';
import { Alert, Box, Drawer, LinearProgress, Stack } from '@mui/material';
import { parseApiError } from '@duncit/utils';
import { useTranslation } from '@duncit/app-settings';
import { dmPath } from '../../../lib/routes';
import { useConversationActions } from '../../inbox-page/dms/useConversationActions';
import DetailsPane from '../details/DetailsPane';
import type { SocialChatChannel, SocialChatSummary } from '../queries';
import ThreadPane from '../thread/ThreadPane';
import { useThread } from '../thread/useThread';

interface Props {
  id: string;
  channel: SocialChatChannel;
  onBack: () => void;
  onChanged: () => void;
  onOpenChat: (conversationId: string, summary: SocialChatSummary) => void;
}

/** The chat the address names, with its details beside it (or in a drawer on a narrow screen). */
export default function OpenChat({ id, channel, onBack, onChanged, onOpenChat }: Readonly<Props>) {
  const { t } = useTranslation();
  const [details, setDetails] = useState(false);
  const { thread, loading, error, reload } = useThread(id, onChanged);
  const actions = useConversationActions(id, reload);
  if (loading) return <LinearProgress sx={{ flex: 1 }} aria-label={t('marketing.chats.loading')} />;
  if (!thread) {
    return (
      <Stack sx={{ flex: 1, p: 2 }}>
        <Alert severity="error">{parseApiError(error)}</Alert>
      </Stack>
    );
  }
  // A chat an overview review named may be on another network: its own page is the one that can answer it.
  if (thread.conversation.platform !== channel.platform) return <Navigate to={dmPath(thread.conversation.platform, id)} replace />;
  const pane = <DetailsPane conversation={thread.conversation} channel={channel} actions={actions} onOpenChat={onOpenChat} />;
  return (
    <>
      <ThreadPane thread={thread} channel={channel} actions={actions} onBack={onBack} onDetails={() => setDetails(true)} />
      <Box sx={{ display: { xs: 'none', lg: 'block' }, width: 320, flexShrink: 0, borderLeft: 1, borderColor: 'divider', minHeight: 0 }}>{pane}</Box>
      <Drawer anchor="right" open={details} onClose={() => setDetails(false)} slotProps={{ paper: { 'aria-label': t('marketing.chats.details'), sx: { width: { xs: '100%', sm: 360 } } } }}>
        {pane}
      </Drawer>
    </>
  );
}
