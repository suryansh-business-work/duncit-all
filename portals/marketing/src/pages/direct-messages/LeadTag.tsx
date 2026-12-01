import { Chip, Tooltip } from '@mui/material';
import LinkIcon from '@mui/icons-material/Link';
import { useTranslation } from '@duncit/app-settings';
import type { SocialConversation } from '../inbox-page/dm.queries';
import { LEAD_TYPE_LABEL } from './copy';

type Tagged = Pick<SocialConversation, 'mapped_lead' | 'pipeline_lead' | 'ig_lead_id'>;

/** Whose lead a chat's person is: the CRM lead it is mapped to, else the pipeline they are in. Nothing for somebody who is no lead. */
export default function LeadTag({ chat }: Readonly<{ chat: Tagged }>) {
  const { t } = useTranslation();
  const { mapped_lead: lead, pipeline_lead: pipeline } = chat;
  if (lead) {
    const type = t(LEAD_TYPE_LABEL[lead.type]);
    const label = lead.name ? t('marketing.chats.mappedTo', { vars: { type, name: lead.name } }) : type;
    return (
      <Tooltip title={lead.auto ? t('marketing.chats.mappedAuto', { vars: { name: label } }) : label}>
        <Chip size="small" color="success" variant="outlined" icon={<LinkIcon />} label={type} data-testid="chat-lead-tag" />
      </Tooltip>
    );
  }
  if (pipeline) return <Chip size="small" color="info" variant="outlined" label={t('marketing.inbox.dmMarketingLead')} data-testid="chat-lead-tag" />;
  return chat.ig_lead_id ? <Chip size="small" variant="outlined" label={t('marketing.inbox.dmIgLead')} data-testid="chat-lead-tag" /> : null;
}
