import { useState } from 'react';
import { Stack, Typography } from '@mui/material';
import AccessTimeIcon from '@mui/icons-material/AccessTime';
import AssignmentIndOutlinedIcon from '@mui/icons-material/AssignmentIndOutlined';
import RateReviewOutlinedIcon from '@mui/icons-material/RateReviewOutlined';
import SmartToyOutlinedIcon from '@mui/icons-material/SmartToyOutlined';
import { useDateFormat, useTranslation } from '@duncit/app-settings';
import { useUserData } from '@duncit/user-context';
import type { SocialConversation, SocialConversationThread } from '../../inbox-page/dm.queries';
import WindowNotice from '../../inbox-page/dms/WindowNotice';
import type { useConversationActions } from '../../inbox-page/dms/useConversationActions';
import InboxWorkBar from '../../inbox-page/drawer/InboxWorkBar';
import LeadOwnerDialog from '../../leads-shared/LeadOwnerDialog';
import { canPickOwner } from '../../leads-shared/roles';
import type { SocialChatChannel, SocialChatSummary } from '../queries';
import ReviewPanel from '../review-form/ReviewPanel';
import DetailsSection from './DetailsSection';
import FilesSection from './FilesSection';
import LeadSection from './LeadSection';
import LinksSection from './LinksSection';
import PersonHeader from './PersonHeader';
import ScoreCard from './ScoreCard';
import SentimentSection from './SentimentSection';

interface Props {
  thread: SocialConversationThread;
  channel: SocialChatChannel;
  actions: ReturnType<typeof useConversationActions>;
  /** Read the chat again after something here changed it elsewhere. */
  onChanged: () => void;
  onOpenChat: (conversationId: string, summary: SocialChatSummary) => void;
}

/** When replies close, on the closed row. */
function useWindowSummary({ window_state: state, window_closes_at: closes }: SocialConversation): string {
  const { t } = useTranslation();
  const { formatDateTime } = useDateFormat();
  return state === 'CLOSED' ? t('marketing.chats.windowClosed') : t('marketing.chats.windowUntil', { vars: { time: closes ? formatDateTime(closes) : '' } });
}

/** Who has the chat and where it stands. */
function WorkSection({ conversation, actions }: Readonly<Pick<Props, 'actions'> & { conversation: SocialConversation }>) {
  const { t } = useTranslation();
  const { user } = useUserData();
  const [picking, setPicking] = useState(false);
  return (
    <DetailsSection
      name="work"
      title={t('marketing.chats.workSection')}
      summary={conversation.assigned_name || t('marketing.inbox.nobody')}
      icon={<AssignmentIndOutlinedIcon fontSize="small" />}
    >
      <InboxWorkBar
        item={conversation}
        userId={user?.user_id ?? null}
        canPick={canPickOwner(user?.roles)}
        busy={actions.busy}
        onAssign={actions.assign}
        onPick={() => setPicking(true)}
        onStatus={actions.setStatus}
      />
      {picking && (
        <LeadOwnerDialog
          ownerUserId={conversation.assigned_user_id}
          title={t('marketing.inbox.dmAssignTitle')}
          busy={actions.busy}
          onClose={() => setPicking(false)}
          onSave={actions.assign}
        />
      )}
    </DetailsSection>
  );
}

/** Whether the AI answers this chat, who switched it and how much it wrote today; the switch itself is under the message box. */
function AutoReplySection({ thread }: Readonly<{ thread: SocialConversationThread }>) {
  const { t } = useTranslation();
  const { formatDateTime } = useDateFormat();
  const { enabled, paused, by_name: name, at } = thread.conversation.ai_reply;
  let state = t('marketing.chats.aiOff');
  if (enabled) state = paused ? t('marketing.chats.aiPaused') : t('marketing.chats.aiOn');
  return (
    <DetailsSection name="auto-reply" title={t('marketing.chats.autoReply')} summary={state} icon={<SmartToyOutlinedIcon fontSize="small" />}>
      <Stack spacing={0.5}>
        {at && <Typography variant="body2">{t('marketing.chats.aiSwitched', { vars: { name, at: formatDateTime(at) } })}</Typography>}
        <Typography variant="body2">{t('marketing.chats.aiToday', { count: thread.ai_replies_today })}</Typography>
        <Typography variant="caption" color="text.secondary">
          {t('marketing.chats.aiKnows')}
        </Typography>
      </Stack>
    </DetailsSection>
  );
}

/** Beside the chat: the person and their score, then every other part on a row that says what is in it and opens on it. */
export default function DetailsPane({ thread, channel, actions, onChanged, onOpenChat }: Readonly<Props>) {
  const { t } = useTranslation();
  const { conversation, messages } = thread;
  const windowSummary = useWindowSummary(conversation);
  return (
    <Stack spacing={2} sx={{ p: 2, overflowY: 'auto', height: '100%' }} data-testid="chat-details">
      <PersonHeader conversation={conversation} actions={actions} />
      <ScoreCard conversation={conversation} scoring={actions.scoring} onScore={actions.score} />
      <Stack spacing={1}>
        <SentimentSection sentiment={conversation.sentiment} analysing={actions.analysing} onAnalyse={actions.analyse} />
        <LeadSection conversation={conversation} actions={actions} onChanged={onChanged} />
        <WorkSection conversation={conversation} actions={actions} />
        {channel.windowed && (
          <DetailsSection name="window" title={t('marketing.chats.windowSection')} summary={windowSummary} icon={<AccessTimeIcon fontSize="small" />}>
            <WindowNotice conversation={conversation} />
          </DetailsSection>
        )}
        <AutoReplySection thread={thread} />
        <LinksSection messages={messages} />
        <FilesSection messages={messages} />
        <DetailsSection name="reviews" title={t('marketing.chats.reviewsOfChat')} icon={<RateReviewOutlinedIcon fontSize="small" />}>
          <ReviewPanel scope={{ conversation_id: conversation.id }} onOpenChat={onOpenChat} />
        </DetailsSection>
      </Stack>
    </Stack>
  );
}
