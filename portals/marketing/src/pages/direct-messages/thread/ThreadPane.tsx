import { useState } from 'react';
import { Alert, Box, Stack } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';
import { ChatThemeContext, useChatTheme } from '@duncit/shell';
import { useUserData } from '@duncit/user-context';
import type { SocialConversationThread, SocialMessage } from '../../inbox-page/dm.queries';
import WindowNotice from '../../inbox-page/dms/WindowNotice';
import type { useConversationActions } from '../../inbox-page/dms/useConversationActions';
import { ChatComposerForm } from '../composer-form';
import { ChatExportDialog } from '../export-form';
import type { SocialChatChannel } from '../queries';
import AutoReplySwitch from '../auto-reply/AutoReplySwitch';
import { canManageChats } from '../roles';
import ClosedPanel from './ClosedPanel';
import LinkInsightsDialog from './LinkInsightsDialog';
import MessageList from './MessageList';
import ThreadHeader from './ThreadHeader';

interface Props {
  thread: SocialConversationThread;
  channel: SocialChatChannel;
  actions: ReturnType<typeof useConversationActions>;
  onBack: () => void;
  onDetails: () => void;
}

/** What the foot of a chat is: the box to write in, the closed window, or the permission sending needs. */
function Foot({ thread, channel, actions }: Readonly<Pick<Props, 'thread' | 'channel' | 'actions'>>) {
  const { t } = useTranslation();
  const { conversation, missing_permission: permission } = thread;
  if (permission) return <Alert severity="warning">{t('marketing.chats.needsPermission', { vars: { permission } })}</Alert>;
  if (conversation.window_state === 'CLOSED') return <ClosedPanel conversation={conversation} />;
  return (
    <Stack spacing={1}>
      {channel.windowed && conversation.window_state === 'HUMAN_AGENT' && <WindowNotice conversation={conversation} />}
      <ChatComposerForm
        key={conversation.id}
        max={thread.max_length}
        rules={channel.attachments}
        busy={actions.busy}
        suggesting={actions.suggesting}
        detected={thread.detected_language}
        onSuggest={actions.suggest}
        onSend={actions.send}
      />
      <AutoReplySwitch conversation={conversation} detected={thread.detected_language} busy={actions.switching} onToggle={actions.setAutoReply} />
    </Stack>
  );
}

/** The open chat: who it is with, the messages, and the box to answer — or why it cannot be answered. */
export default function ThreadPane({ thread, channel, actions, onBack, onDetails }: Readonly<Props>) {
  const { user } = useUserData();
  const [insightsOf, setInsightsOf] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);
  const { theme, pick } = useChatTheme();
  const manager = canManageChats(user?.roles);
  const { conversation } = thread;
  const menu = {
    canEdit: channel.can_edit,
    canDelete: channel.can_delete,
    mayDelete: manager,
    onInsights: (message: SocialMessage) => setInsightsOf(message.id),
    onDelete: (message: SocialMessage) => actions.remove(message.id),
  };
  return (
    <Stack sx={{ flex: 1, minWidth: 0, minHeight: 0, height: '100%' }} data-testid="chat-thread">
      <ThreadHeader conversation={conversation} theme={theme} onTheme={pick} onBack={onBack} onDetails={onDetails} onExport={manager ? () => setExporting(true) : null} />
      <ChatThemeContext value={theme}>
        <MessageList messages={thread.messages} faded={conversation.window_state === 'CLOSED'} actions={menu} />
      </ChatThemeContext>
      <Box sx={{ p: 1.5, borderTop: 1, borderColor: 'divider' }}>
        <Foot thread={thread} channel={channel} actions={actions} />
      </Box>
      {insightsOf && <LinkInsightsDialog messageId={insightsOf} onClose={() => setInsightsOf(null)} />}
      {exporting && <ChatExportDialog scope={{ conversation_id: conversation.id }} onClose={() => setExporting(false)} />}
    </Stack>
  );
}
