import { useState } from 'react';
import { useMutation } from '@apollo/client/react';
import { Link, Menu, MenuItem, Stack, Typography } from '@mui/material';
import AddBusinessOutlinedIcon from '@mui/icons-material/AddBusinessOutlined';
import { DuncitButton } from '@duncit/buttons';
import { useDateFormat, useTranslation } from '@duncit/app-settings';
import { runInboxAction } from '../../inbox-page/drawer/inboxActions';
import type { SocialChatPipelineLead } from '../../inbox-page/dm.queries';
import { PIPELINE_LABEL, SOURCE_LABEL, STAGE_LABEL } from '../../leads-shared/copy';
import type { MarketingLeadPipeline } from '../../leads-shared/types';
import { LEAD_TYPE_LABEL } from '../copy';
import { PROMOTE_MARKETING_LEAD, type MarketingLeadCrmKind } from '../queries';

const KIND_LABEL: Record<MarketingLeadCrmKind, string> = { VENUE: 'marketing.chats.leadVenue', HOST: 'marketing.chats.leadHost', ECOMM: 'marketing.chats.leadEcomm' };

/** The CRM records a lead may become: its pipeline's, or any while nobody has said what it is. */
const KINDS: Readonly<Record<MarketingLeadPipeline, readonly MarketingLeadCrmKind[]>> = {
  VENUE: ['VENUE'],
  HOST: ['HOST'],
  BRAND: ['ECOMM'],
  ADVERTISER: ['ECOMM'],
  INFLUENCER: [],
  GENERAL: ['VENUE', 'HOST', 'ECOMM'],
};

interface AddProps {
  lead: SocialChatPipelineLead;
  onChanged: () => void;
}

/** Hand the lead to the CRM as the kind it is; from then on it has a page there. */
function AddToCrm({ lead, onChanged }: Readonly<AddProps>) {
  const { t } = useTranslation();
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const [promote, { loading }] = useMutation<{ promoteMarketingLeadToCrm: { id: string } }>(PROMOTE_MARKETING_LEAD);
  const add = (kind: MarketingLeadCrmKind) => {
    setAnchor(null);
    return runInboxAction(async () => (await promote({ variables: { id: lead.id, kind } })).data?.promoteMarketingLeadToCrm, t('marketing.chats.addedToCrm'), onChanged);
  };
  return (
    <>
      <DuncitButton
        size="small"
        startIcon={<AddBusinessOutlinedIcon />}
        aria-haspopup="menu"
        loading={loading}
        onClick={(event) => setAnchor(event.currentTarget)}
        sx={{ alignSelf: 'flex-start' }}
        data-testid="chat-add-to-crm"
      >
        {t('marketing.chats.addToCrm')}
      </DuncitButton>
      <Menu anchorEl={anchor} open={anchor !== null} onClose={() => setAnchor(null)} slotProps={{ list: { 'aria-label': t('marketing.chats.addToCrm') } }}>
        {KINDS[lead.pipeline].map((kind) => (
          <MenuItem key={kind} onClick={() => add(kind)}>
            {t(KIND_LABEL[kind])}
          </MenuItem>
        ))}
      </Menu>
    </>
  );
}

interface Props extends AddProps {
  /** A seat in the CRM too. */
  mayPromote: boolean;
}

/** Where the person is in the lead pipeline: which, how far, since when and from where, and their page in the CRM once they have one. */
export default function PipelineLead({ lead, mayPromote, onChanged }: Readonly<Props>) {
  const { t } = useTranslation();
  const { formatDateTime } = useDateFormat();
  const where = t('marketing.chats.pipelineWhere', { vars: { pipeline: t(PIPELINE_LABEL[lead.pipeline]), stage: t(STAGE_LABEL[lead.stage]) } });
  return (
    <Stack spacing={0.5} data-testid="chat-pipeline-lead">
      <Typography variant="subtitle2" component="h4">
        {t('marketing.inbox.dmMarketingLead')}
      </Typography>
      <Typography variant="body2">{where}</Typography>
      <Typography variant="caption" color="text.secondary">
        {t('marketing.chats.pipelineAdded', { vars: { source: t(SOURCE_LABEL[lead.source]), at: lead.created_at ? formatDateTime(lead.created_at) : '' } })}
      </Typography>
      {lead.crm_url && lead.crm_type ? (
        <Link href={lead.crm_url} target="_blank" rel="noopener noreferrer" variant="body2" data-testid="chat-pipeline-link">
          {t('marketing.chats.openInCrm', { vars: { type: t(LEAD_TYPE_LABEL[lead.crm_type]) } })}
        </Link>
      ) : (
        <Typography variant="caption" color="text.secondary">
          {t('marketing.chats.pipelineOnly')}
        </Typography>
      )}
      {!lead.crm_id && mayPromote && KINDS[lead.pipeline].length > 0 && <AddToCrm lead={lead} onChanged={onChanged} />}
    </Stack>
  );
}
