import { useQuery } from '@apollo/client/react';
import { Alert } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { createLogger, fireAndForget } from '@duncit/logs';
import { Loader } from '@duncit/ui';
import { parseApiError } from '@duncit/utils';
import { CampaignStory } from './details/CampaignStory';
import { useTranslation } from './i18n';
import type { CampaignHistorySource } from './source';
import type { CampaignEventFields, PersonCampaign } from './types';

const logger = createLogger('portal');

/** What the person did with one campaign, asked for when it is opened. */
export function CampaignRowStory({ source, row }: Readonly<{ source: CampaignHistorySource; row: PersonCampaign }>) {
  const { t } = useTranslation();
  const { data, loading, error, refetch } = useQuery<{ events: CampaignEventFields[] }>(source.events, {
    variables: { ...source.person, recipient_id: row.id },
    fetchPolicy: 'cache-and-network',
  });
  if (data) return <CampaignStory recipient={row.recipient} events={data.events} channel={row.channel} />;
  if (loading) return <Loader size={24} label={t('campaignHistory.detail.storyLoading')} sx={{ py: 2 }} />;
  return (
    <Alert
      severity="error"
      action={
        <DuncitButton color="inherit" size="small" onClick={() => fireAndForget(refetch(), logger, 'campaign-history', 'retryStory')}>
          {t('campaignHistory.retry')}
        </DuncitButton>
      }
    >
      {parseApiError(error, t('campaignHistory.detail.storyFailed'))}
    </Alert>
  );
}
