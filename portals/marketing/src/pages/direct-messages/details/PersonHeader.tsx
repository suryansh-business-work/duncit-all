import { useState } from 'react';
import { Avatar, Link, Stack, Tooltip, Typography } from '@mui/material';
import HubOutlinedIcon from '@mui/icons-material/HubOutlined';
import OpenInNewIcon from '@mui/icons-material/OpenInNew';
import RefreshIcon from '@mui/icons-material/Refresh';
import { DuncitIconButton } from '@duncit/buttons';
import { useTranslation } from '@duncit/app-settings';
import { useUserData } from '@duncit/user-context';
import type { SocialConversation } from '../../inbox-page/dm.queries';
import ParticipantId from '../../inbox-page/dms/ParticipantId';
import type { useConversationActions } from '../../inbox-page/dms/useConversationActions';
import LeadTag from '../LeadTag';
import { avatarOf, personOf } from '../copy';
import { LeadMapDialog } from '../lead-map-form';
import { canMapChats } from '../roles';

interface Props {
  conversation: SocialConversation;
  actions: ReturnType<typeof useConversationActions>;
}

/** The person: their photo and name (read again from the network on a press), their ID, whose lead they are, and the button that maps them to one. */
export default function PersonHeader({ conversation, actions }: Readonly<Props>) {
  const { t } = useTranslation();
  const { user } = useUserData();
  const [mapping, setMapping] = useState(false);
  const { participant } = conversation;
  const name = personOf(participant, t);
  return (
    <Stack spacing={1} sx={{ alignItems: 'center' }} data-testid="chat-person">
      <Avatar src={avatarOf(conversation)} alt="" sx={{ width: 64, height: 64 }} />
      <Typography variant="subtitle1" component="h2" sx={{ textAlign: 'center' }}>
        {participant.profile_url ? (
          <Link href={participant.profile_url} target="_blank" rel="noopener noreferrer" color="inherit" sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.5 }}>
            {name}
            <OpenInNewIcon fontSize="inherit" titleAccess={t('marketing.chats.openProfile')} />
          </Link>
        ) : (
          name
        )}
      </Typography>
      <LeadTag chat={conversation} />
      <Stack direction="row" spacing={0.5} useFlexGap sx={{ alignItems: 'center', justifyContent: 'center', flexWrap: 'wrap' }}>
        <ParticipantId id={participant.external_id} />
        {canMapChats(user?.roles) && (
          <Tooltip title={t('marketing.chats.mapLead')}>
            <DuncitIconButton size="small" aria-label={t('marketing.chats.mapLead')} aria-haspopup="dialog" onClick={() => setMapping(true)} data-testid="chat-map-lead">
              <HubOutlinedIcon fontSize="small" />
            </DuncitIconButton>
          </Tooltip>
        )}
        <Tooltip title={t('marketing.chats.refreshPerson')}>
          <DuncitIconButton size="small" aria-label={t('marketing.chats.refreshPerson')} disabled={actions.refreshing} onClick={actions.refreshPerson} data-testid="chat-refresh-person">
            <RefreshIcon fontSize="small" />
          </DuncitIconButton>
        </Tooltip>
      </Stack>
      {mapping && <LeadMapDialog conversation={conversation} busy={actions.mapping} onClose={() => setMapping(false)} onMap={actions.map} />}
    </Stack>
  );
}
