import { useMutation } from '@apollo/client/react';
import { Alert, Box } from '@mui/material';
import SyncIcon from '@mui/icons-material/Sync';
import { DuncitButton } from '@duncit/buttons';
import { notifyError, notifySuccess } from '@duncit/dialogs';
import { InfoRow, SectionCard } from '@duncit/ui';
import { useDateFormat, useTranslation } from '@duncit/app-settings';
import { parseApiError } from '@duncit/utils';
import { CAMPAIGN_DETAIL } from '../../queries';
import { SYNC_WHATSAPP_CAMPAIGN, type WhatsappCampaignContent } from '../queries';

const FACTS = { display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' } } as const;

interface Props {
  campaignId: string;
  whatsapp: Pick<WhatsappCampaignContent, 'tracked' | 'synced_at' | 'sync_error'>;
  /** Reads the campaign again, and answers what went wrong with AiSensy, if anything. */
  reread: () => Promise<string | undefined>;
}

/** What AiSensy says happened to the messages: whether it can be asked, when it was, and asking it now. */
export default function SyncCard({ campaignId, whatsapp: { tracked, synced_at, sync_error }, reread }: Readonly<Props>) {
  const { t } = useTranslation();
  const { formatDateTime } = useDateFormat({ timeZoneAware: true });
  const [sync, { loading }] = useMutation(SYNC_WHATSAPP_CAMPAIGN, {
    // The figures at the top of the page, and the links and times under them.
    refetchQueries: [{ query: CAMPAIGN_DETAIL, variables: { channel: 'WHATSAPP', id: campaignId } }],
  });

  const readNow = async () => {
    try {
      await sync({ variables: { id: campaignId } });
      // Read without an error: AiSensy can refuse half-way, and the campaign then says so itself.
      if (!(await reread())) notifySuccess(t('marketing.campaigns.whatsapp.sync.done'));
    } catch (failure) {
      notifyError(parseApiError(failure, t('marketing.campaigns.whatsapp.sync.failed')));
    }
  };

  return (
    <SectionCard
      title={t('marketing.campaigns.whatsapp.sync.title')}
      subtitle={t('marketing.campaigns.whatsapp.sync.text')}
      action={
        <DuncitButton size="small" startIcon={<SyncIcon />} loading={loading} onClick={readNow} sx={{ flexShrink: 0 }}>
          {t('marketing.campaigns.whatsapp.sync.read')}
        </DuncitButton>
      }
    >
      <Box sx={FACTS} data-testid="whatsapp-sync">
        <InfoRow
          label={t('marketing.campaigns.whatsapp.sync.reports')}
          value={tracked ? t('marketing.campaigns.whatsapp.sync.tracked') : t('marketing.campaigns.whatsapp.sync.untracked')}
        />
        <InfoRow label={t('marketing.campaigns.whatsapp.sync.last')} value={synced_at ? formatDateTime(synced_at) : t('marketing.campaigns.whatsapp.sync.never')} />
      </Box>
      {sync_error && (
        <Alert severity="warning" sx={{ mt: 2, wordBreak: 'break-word' }}>
          {t('marketing.campaigns.whatsapp.sync.error', { vars: { reason: sync_error } })}
        </Alert>
      )}
    </SectionCard>
  );
}
