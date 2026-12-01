import { Stack, Typography } from '@mui/material';
import { InfoRow } from '@duncit/ui';
import { useTranslation } from '@duncit/app-settings';
import { skipReasonLabel } from '../labels';
import type { CampaignSkipCount } from '../queries';
import { useCampaignNumbers } from '../rates';

/** Why people are left out, with how many each reason is. Nothing when nobody is. */
export default function SkipReasons({ skips }: Readonly<{ skips: readonly CampaignSkipCount[] }>) {
  const { t } = useTranslation();
  const numbers = useCampaignNumbers();
  if (skips.length === 0) return null;
  return (
    <Stack spacing={0.5} data-testid="skip-reasons">
      <Typography variant="subtitle2" component="h3">
        {t('marketing.campaigns.check.why')}
      </Typography>
      {skips.map(({ reason, count }) => (
        <InfoRow key={reason} variant="split" label={skipReasonLabel(t, reason)} value={numbers.count(count)} testId={`skip-${reason}`} />
      ))}
    </Stack>
  );
}
