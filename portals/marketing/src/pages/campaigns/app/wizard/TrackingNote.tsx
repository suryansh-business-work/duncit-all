import { useQuery } from '@apollo/client/react';
import { Alert } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';
import type { AppChannel } from '../../channels';
import { CAMPAIGN_SETTINGS, type CampaignSettings } from '../../settings/queries';
import { UTM_SAMPLE } from '../app-copy';

/** What happens to the link: it is counted, and one to a Duncit page is tagged. An app path stays what the apps know. */
export default function TrackingNote({ channel }: Readonly<{ channel: AppChannel }>) {
  const { t } = useTranslation();
  const { data } = useQuery<{ campaignSettings: CampaignSettings }>(CAMPAIGN_SETTINGS);
  const tagged = data?.campaignSettings.utm_enabled ?? true;
  const tags = tagged ? t('marketing.campaigns.app.utm', { vars: { tags: UTM_SAMPLE[channel] } }) : t('marketing.campaigns.email.utmOff');
  return (
    <Alert severity="info" sx={{ wordBreak: 'break-word' }}>
      {`${t('marketing.campaigns.app.tracked')} ${tags}`}
    </Alert>
  );
}
