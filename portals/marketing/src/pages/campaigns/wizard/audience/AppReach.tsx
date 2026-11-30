import { Stack, Typography } from '@mui/material';
import { PlatformIcons } from '@duncit/ui';
import { useTranslation } from '@duncit/app-settings';
import { deviceLabel } from '../../labels';
import type { CampaignAudienceCheck } from '../../queries';
import { useCampaignNumbers } from '../../rates';

/** What an app campaign makes of an audience: only Duncit accounts, and how many each device can push to. */
export default function AppReach({ check }: Readonly<{ check: CampaignAudienceCheck }>) {
  const { t } = useTranslation();
  const numbers = useCampaignNumbers();
  const have = t('marketing.campaigns.check.haveAccount', { count: check.accounts, vars: { n: numbers.count(check.accounts) } });
  const none = t('marketing.campaigns.check.noAccount', { count: check.no_account, vars: { n: numbers.count(check.no_account) } });

  return (
    <Stack spacing={1} data-testid="app-reach">
      <Typography variant="body2">{check.no_account > 0 ? `${have} ${none}` : have}</Typography>
      <Stack component="ul" direction="row" spacing={3} useFlexGap sx={{ flexWrap: 'wrap', listStyle: 'none', m: 0, p: 0 }}>
        {check.push.map(({ device, count }) => (
          <Stack key={device} component="li" direction="row" spacing={1} sx={{ alignItems: 'center' }}>
            <PlatformIcons platforms={[device]} testId={`push-${device}`} />
            <Typography variant="body2">
              {t('marketing.campaigns.check.pushOn', { vars: { device: deviceLabel(t, device), n: numbers.count(count) } })}
            </Typography>
          </Stack>
        ))}
      </Stack>
      {check.without_push > 0 && (
        <Typography variant="body2" sx={{ color: 'text.secondary' }}>
          {t('marketing.campaigns.check.withoutPush', { count: check.without_push, vars: { n: numbers.count(check.without_push) } })}
        </Typography>
      )}
    </Stack>
  );
}
