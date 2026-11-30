import { useState } from 'react';
import { Avatar, Chip, Divider, Stack, Typography } from '@mui/material';
import PersonAddIcon from '@mui/icons-material/PersonAdd';
import { DuncitButton } from '@duncit/buttons';
import { useTranslation } from '@duncit/app-settings';
import { useUserData } from '@duncit/user-context';
import type { SocialConversation } from '../../inbox-page/dm.queries';
import ParticipantId from '../../inbox-page/dms/ParticipantId';
import WindowNotice from '../../inbox-page/dms/WindowNotice';
import type { useConversationActions } from '../../inbox-page/dms/useConversationActions';
import InboxWorkBar from '../../inbox-page/drawer/InboxWorkBar';
import LeadOwnerDialog from '../../leads-shared/LeadOwnerDialog';
import { canPickOwner } from '../../leads-shared/roles';
import { personOf } from '../copy';
import type { SocialChatChannel, SocialChatSummary } from '../queries';
import ReviewPanel from '../review-form/ReviewPanel';
import ScoreCard from './ScoreCard';

interface Props {
  conversation: SocialConversation;
  channel: SocialChatChannel;
  actions: ReturnType<typeof useConversationActions>;
  onOpenChat: (conversationId: string, summary: SocialChatSummary) => void;
}

/** Beside the chat: the person, what the AI makes of them, the window, who has it, the lead they are, and its AI reviews. */
export default function DetailsPane({ conversation, channel, actions, onOpenChat }: Readonly<Props>) {
  const { t } = useTranslation();
  const { user } = useUserData();
  const [picking, setPicking] = useState(false);
  const { participant } = conversation;
  return (
    <Stack spacing={2} sx={{ p: 2, overflowY: 'auto', height: '100%' }} data-testid="chat-details">
      <Stack spacing={1} sx={{ alignItems: 'center' }}>
        <Avatar src={participant.avatar_url || undefined} alt="" sx={{ width: 64, height: 64 }} />
        <Typography variant="subtitle1" component="h2" sx={{ textAlign: 'center' }}>
          {personOf(participant, t)}
        </Typography>
        <ParticipantId id={participant.external_id} />
      </Stack>
      <ScoreCard conversation={conversation} scoring={actions.scoring} onScore={actions.score} />
      {channel.windowed && <WindowNotice conversation={conversation} />}
      <InboxWorkBar
        item={conversation}
        userId={user?.user_id ?? null}
        canPick={canPickOwner(user?.roles)}
        busy={actions.busy}
        onAssign={actions.assign}
        onPick={() => setPicking(true)}
        onStatus={actions.setStatus}
      />
      <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: 'wrap' }}>
        {conversation.ig_lead_id && <Chip size="small" color="primary" label={t('marketing.inbox.dmIgLead')} data-testid="dm-ig-lead" />}
        {conversation.marketing_lead_id ? (
          <Chip size="small" color="primary" label={t('marketing.inbox.dmMarketingLead')} data-testid="dm-marketing-lead" />
        ) : (
          <DuncitButton size="small" startIcon={<PersonAddIcon />} onClick={actions.createLead} disabled={actions.busy} data-testid="dm-create-lead">
            {t('marketing.inbox.dmCreateLead')}
          </DuncitButton>
        )}
      </Stack>
      <Divider />
      <Typography variant="subtitle2" component="h3">
        {t('marketing.chats.reviewsOfChat')}
      </Typography>
      <ReviewPanel scope={{ conversation_id: conversation.id }} onOpenChat={onOpenChat} />
      {picking && (
        <LeadOwnerDialog
          ownerUserId={conversation.assigned_user_id}
          title={t('marketing.inbox.dmAssignTitle')}
          busy={actions.busy}
          onClose={() => setPicking(false)}
          onSave={actions.assign}
        />
      )}
    </Stack>
  );
}
