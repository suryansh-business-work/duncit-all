import { useState } from 'react';
import { useMutation, useQuery } from '@apollo/client/react';
import { useNavigate, useParams } from 'react-router';
import { Box, Stack } from '@mui/material';
import DeleteIcon from '@mui/icons-material/Delete';
import { DuncitButton } from '@duncit/buttons';
import { CampaignHistory } from '@duncit/campaign-history';
import { notifySuccess } from '@duncit/dialogs';
import { fireAndForget, logs } from '@duncit/logs';
import { useTranslation } from '@duncit/shell';
import { DuncitTabs, tabPanelProps, useTabParam } from '@duncit/tabs';
import { BackHeader, QueryGuard } from '@duncit/ui';
import { waPersonName } from '@duncit/utils';
import { leadCampaignSource } from '../../api/leadCampaigns.gql';
import { reasonText } from '../../components/wa-shared/reasonText';
import { useWaAction } from '../../components/wa-shared/useWaAction';
import WaConversation from '../../components/wa-shared/WaConversation';
import SocialChatsSection from '../../components/social-chats/SocialChatsSection';
import DeleteLeadsDialog from './DeleteLeadsDialog';
import EditTab from './detail/EditTab';
import InsightTab from './detail/InsightTab';
import LeadHeader from './detail/LeadHeader';
import { isOptedOut } from './detail/leadRules';
import OverviewTab from './detail/OverviewTab';
import { WA_LEAD_DETAIL, WA_LEAD_INSIGHT, type LeadDetail, type LeadInsight } from './waLeads.gql';

type Tab = 'overview' | 'messages' | 'insight' | 'campaigns' | 'edit' | 'chats';
const PREFIX = 'wa-lead';

function LeadTabs({ lead, onChanged }: Readonly<{ lead: LeadDetail; onChanged: () => void }>) {
  const { t } = useTranslation();
  const [draft, setDraft] = useState('');
  const { run, saving, error } = useWaAction('WaLeadInsight');
  const [read, { data }] = useMutation<{ waAiLeadInsight: LeadInsight }, { id: string }>(WA_LEAD_INSIGHT);
  const tabs = useTabParam<Tab>({
    items: [
      { value: 'overview', label: t('crmWaLeads.detail.tabOverview') },
      { value: 'messages', label: t('crmWaLeads.detail.messages') },
      { value: 'insight', label: t('crmWaLeads.detail.tabInsight') },
      { value: 'campaigns', label: t('crm.common.campaigns') },
      { value: 'edit', label: t('shell.common.edit') },
      { value: 'chats', label: t('socialChats.tab') },
    ],
    fallback: 'overview',
  });

  const takeReply = (text: string) => {
    setDraft(text);
    tabs.onChange('messages');
  };

  return (
    <Stack spacing={2}>
      <DuncitTabs {...tabs} idPrefix={PREFIX} variant="scrollable" aria-label={t('crmWaLeads.detail.tabsLabel')} />
      <Box {...tabPanelProps(PREFIX, tabs.value)}>
        {tabs.value === 'overview' && <OverviewTab lead={lead} />}
        {tabs.value === 'messages' && (
          <WaConversation
            phone={lead.phone}
            name={waPersonName(lead, t('crmWa.common.hiddenNumber'))}
            leadId={lead.id}
            blockedReason={isOptedOut(lead) ? reasonText(t, 'OPTED_OUT') : null}
            initialText={draft || undefined}
          />
        )}
        {tabs.value === 'insight' && (
          <InsightTab
            insight={data?.waAiLeadInsight ?? null}
            busy={saving}
            error={error}
            onAsk={() => run('ask', () => read({ variables: { id: lead.id } }))}
            onUse={takeReply}
          />
        )}
        {tabs.value === 'campaigns' && <CampaignHistory source={leadCampaignSource('WA_USER_LEAD', lead.id)} />}
        {tabs.value === 'edit' && <EditTab lead={lead} onChanged={onChanged} />}
        {tabs.value === 'chats' && <SocialChatsSection subject="WA_LEAD" id={lead.id} />}
      </Box>
    </Stack>
  );
}

/** One WhatsApp lead: who they are, their messages, what AI reads in them, and everything that can be changed. */
export default function UserLeadDetailPage() {
  const { t } = useTranslation();
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const [deleteIds, setDeleteIds] = useState<string[]>([]);
  const { data, loading, error, refetch } = useQuery<{ waUserLead: LeadDetail | null }>(WA_LEAD_DETAIL, {
    variables: { id },
    fetchPolicy: 'cache-and-network',
  });
  const lead = data?.waUserLead ?? null;

  return (
    <Stack spacing={2} data-testid="wa-lead-page">
      <BackHeader
        onBack={() => navigate(-1)}
        backAriaLabel={t('crmWaLeads.detail.back')}
        backSize="medium"
        title={t('crm.userLeads.whatsappLead')}
        titleVariant="h6"
        titleWeight={800}
        actions={
          lead && (
            <DuncitButton size="small" color="error" variant="outlined" startIcon={<DeleteIcon />} onClick={() => setDeleteIds([lead.id])}>
              {t('shell.common.delete')}
            </DuncitButton>
          )
        }
      />
      <QueryGuard
        loading={loading && !lead}
        error={lead ? undefined : error}
        notFound={!lead}
        notFoundText={t('crmWaLeads.detail.notFound')}
        notFoundSeverity="warning"
      >
        {() =>
          lead && (
            <Stack spacing={2}>
              <LeadHeader lead={lead} />
              <LeadTabs lead={lead} onChanged={() => fireAndForget(refetch(), logs.portal.crm, 'WaLead', 'refetch')} />
            </Stack>
          )
        }
      </QueryGuard>
      <DeleteLeadsDialog
        ids={deleteIds}
        onClose={() => setDeleteIds([])}
        onDeleted={(count) => {
          notifySuccess(t('crmWaLeads.table.deleted', { count }));
          navigate('/user-leads', { replace: true });
        }}
      />
    </Stack>
  );
}
