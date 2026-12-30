import { Stack } from '@mui/material';
import { InfoRow } from '@duncit/ui';
import { useTranslation } from '@duncit/app-settings';
import type { CampaignAudienceCheck } from '../../queries';
import { useCampaignNumbers } from '../../rates';

/** Of the people an email or WhatsApp send reaches: who said yes to marketing and who never answered. */
export default function ConsentReach({ check: { consented, without_consent } }: Readonly<{ check: CampaignAudienceCheck }>) {
  const { t } = useTranslation();
  const numbers = useCampaignNumbers();
  if (consented + without_consent === 0) return null;
  return (
    <Stack spacing={0.5} data-testid="consent-reach">
      <InfoRow variant="split" label={t('marketing.campaigns.check.consented')} value={numbers.count(consented)} />
      <InfoRow variant="split" label={t('marketing.campaigns.check.withoutConsent')} value={numbers.count(without_consent)} />
    </Stack>
  );
}
