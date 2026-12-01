import { Stack, Typography } from '@mui/material';
import { InfoRow } from '@duncit/ui';
import { useTranslation } from '@duncit/app-settings';
import type { CampaignAudienceCheck } from '../../queries';
import { useCampaignNumbers } from '../../rates';

/** Who a WhatsApp message goes to: how many have a name, how many have none, and how many get a fallback. */
export default function WhatsappReach({ check: { named, unnamed, fallbacks } }: Readonly<{ check: CampaignAudienceCheck }>) {
  const { t } = useTranslation();
  const numbers = useCampaignNumbers();
  if (named + unnamed === 0) return null;
  return (
    <Stack spacing={0.5} data-testid="whatsapp-reach">
      <Typography variant="subtitle2" component="h3">
        {t('marketing.campaigns.check.getIt')}
      </Typography>
      <InfoRow variant="split" label={t('marketing.campaigns.check.named')} value={numbers.count(named)} />
      <InfoRow variant="split" label={t('marketing.campaigns.check.unnamed')} value={numbers.count(unnamed)} />
      {fallbacks > 0 && <InfoRow variant="split" label={t('marketing.campaigns.check.fallbacks')} value={numbers.count(fallbacks)} />}
    </Stack>
  );
}
