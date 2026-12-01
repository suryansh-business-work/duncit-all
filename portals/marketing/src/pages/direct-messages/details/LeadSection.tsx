import { useState } from 'react';
import { Divider, Link, Stack, Typography } from '@mui/material';
import HubOutlinedIcon from '@mui/icons-material/HubOutlined';
import PersonAddIcon from '@mui/icons-material/PersonAdd';
import { DuncitButton } from '@duncit/buttons';
import { useConfirm } from '@duncit/dialogs';
import { useDateFormat, useTranslation } from '@duncit/app-settings';
import { useUserData } from '@duncit/user-context';
import type { SocialChatMappedLead, SocialConversation } from '../../inbox-page/dm.queries';
import type { useConversationActions } from '../../inbox-page/dms/useConversationActions';
import { LEAD_TYPE_LABEL } from '../copy';
import { LeadMapDialog } from '../lead-map-form';
import { canMapChats } from '../roles';
import DetailsSection from './DetailsSection';
import PipelineLead from './PipelineLead';

/** The lead the chat is mapped to, with its page in the CRM, and who said so. */
function MappedLead({ lead }: Readonly<{ lead: SocialChatMappedLead }>) {
  const { t } = useTranslation();
  const { formatDateTime } = useDateFormat();
  const type = t(LEAD_TYPE_LABEL[lead.type]);
  const at = lead.at ? formatDateTime(lead.at) : '';
  const name = lead.name ? t('marketing.chats.mappedTo', { vars: { type, name: lead.name } }) : type;
  return (
    <Stack spacing={0.5} data-testid="chat-mapped-lead">
      <Typography variant="subtitle2" component="h4">
        {t('marketing.chats.mappedLead')}
      </Typography>
      {lead.url ? (
        <Link href={lead.url} target="_blank" rel="noopener noreferrer" variant="body2" data-testid="chat-mapped-link">
          {name}
        </Link>
      ) : (
        <Typography variant="body2">{name}</Typography>
      )}
      <Typography variant="caption" color="text.secondary">
        {lead.auto ? t('marketing.chats.mappedAutoAt', { vars: { at } }) : t('marketing.chats.mappedByAt', { vars: { name: lead.by_name, at } })}
      </Typography>
    </Stack>
  );
}

interface Props {
  conversation: SocialConversation;
  actions: ReturnType<typeof useConversationActions>;
  onChanged: () => void;
}

/** Whose lead the person is: the CRM lead the chat is mapped to, and where they are in the Marketing pipeline. */
export default function LeadSection({ conversation, actions, onChanged }: Readonly<Props>) {
  const { t } = useTranslation();
  const { user } = useUserData();
  const confirm = useConfirm();
  const [mapping, setMapping] = useState(false);
  const { mapped_lead: lead, pipeline_lead: pipeline } = conversation;
  const mayMap = canMapChats(user?.roles);
  const nowhere = !lead && !pipeline;
  let summary = t('marketing.chats.leadNowhere');
  if (pipeline) summary = t('marketing.inbox.dmMarketingLead');
  if (lead) summary = lead.name || t(LEAD_TYPE_LABEL[lead.type]);
  const unmap = async () => {
    const sure = await confirm({ title: t('marketing.chats.unmapTitle'), message: t('marketing.chats.unmapMessage'), confirmLabel: t('marketing.chats.unmap'), destructive: true });
    if (sure) await actions.unmap();
  };
  return (
    <DetailsSection name="lead" title={t('marketing.chats.leadSection')} summary={summary} icon={<HubOutlinedIcon fontSize="small" />}>
      <Stack spacing={1.5} divider={<Divider flexItem />}>
        {nowhere && (
          <Typography variant="body2" color="text.secondary">
            {t('marketing.chats.leadNowhereHint')}
          </Typography>
        )}
        {lead && <MappedLead lead={lead} />}
        {pipeline && <PipelineLead lead={pipeline} mayPromote={mayMap} onChanged={onChanged} />}
        <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: 'wrap' }}>
          {mayMap && (
            <DuncitButton size="small" variant="outlined" startIcon={<HubOutlinedIcon />} onClick={() => setMapping(true)} disabled={actions.mapping} data-testid="chat-lead-map">
              {lead ? t('marketing.chats.mapChange') : t('marketing.chats.mapLead')}
            </DuncitButton>
          )}
          {mayMap && lead && (
            <DuncitButton size="small" onClick={unmap} disabled={actions.mapping} data-testid="chat-lead-unmap">
              {t('marketing.chats.unmap')}
            </DuncitButton>
          )}
          {!conversation.marketing_lead_id && (
            <DuncitButton size="small" startIcon={<PersonAddIcon />} onClick={actions.createLead} disabled={actions.busy} data-testid="dm-create-lead">
              {t('marketing.inbox.dmCreateLead')}
            </DuncitButton>
          )}
        </Stack>
      </Stack>
      {mapping && <LeadMapDialog conversation={conversation} busy={actions.mapping} onClose={() => setMapping(false)} onMap={actions.map} />}
    </DetailsSection>
  );
}
