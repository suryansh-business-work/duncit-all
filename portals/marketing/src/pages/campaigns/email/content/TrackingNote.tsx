import { useQuery } from '@apollo/client/react';
import { Alert } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';
import { CAMPAIGN_SETTINGS, type CampaignSettings } from '../../settings/queries';
import { UTM_SAMPLE } from '../email-copy';

/** What happens to the links: every one is counted, and the ones to Duncit pages are tagged. */
export default function TrackingNote() {
  const { t } = useTranslation();
  const { data } = useQuery<{ campaignSettings: CampaignSettings }>(CAMPAIGN_SETTINGS);
  const tagged = data?.campaignSettings.utm_enabled ?? true;
  return (
    <Alert severity="info" sx={{ wordBreak: 'break-word' }}>
      {`${t('marketing.campaigns.email.tracked')} ${
        tagged ? t('marketing.campaigns.email.utm', { vars: { tags: UTM_SAMPLE } }) : t('marketing.campaigns.email.utmOff')
      }`}
    </Alert>
  );
}
