import { Box } from '@mui/material';
import { EM_DASH } from '@duncit/table';
import { HelpTip, InfoRow, StatusChip } from '@duncit/ui';
import { useDateFormat } from '@duncit/app-settings';
import { dailyLimitLabel, qualityColor, qualityLabel } from './copy';
import { useTranslation } from './i18n';
import type { AisensyWallet } from './queries';
import type { WalletNumbers } from './useWalletNumbers';

const FACTS = { display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr 1fr', md: 'repeat(4, 1fr)' } } as const;

/** "People a day", and whose limit it is. */
function PerDayLabel() {
  const { t } = useTranslation();
  return (
    <>
      {t('marketing.campaigns.whatsapp.wallet.perDay')}
      <HelpTip title={t('marketing.campaigns.whatsapp.wallet.perDayTip')} label={t('marketing.campaigns.whatsapp.wallet.perDayTip')} />
    </>
  );
}

/** What AiSensy says of the number messages are sent from: its tier, quality, limit and plan. */
export default function WalletFacts({ wallet, numbers }: Readonly<{ wallet: AisensyWallet; numbers: WalletNumbers }>) {
  const { t } = useTranslation();
  const { formatDate } = useDateFormat();
  const { tier, quality, status, plan, plan_renews_on: renews, active_users, active_users_quota: quota, number, name } = wallet;
  // AiSensy writes it as it likes; a date is shown as the admin's dates are.
  const renewsOn = Number.isNaN(new Date(renews).getTime()) ? renews : formatDate(renews);
  return (
    <Box sx={FACTS} data-testid="wallet-facts">
      <InfoRow label={t('marketing.campaigns.whatsapp.wallet.number')} value={[name, number].filter(Boolean).join(' · ') || EM_DASH} />
      <InfoRow label={t('shell.common.status')} value={status || EM_DASH} />
      <InfoRow label={t('marketing.campaigns.whatsapp.wallet.quality')} value={quality ? <StatusChip status={quality} label={qualityLabel(t, quality)} fallbackColor={qualityColor(quality)} colorMap={{}} /> : EM_DASH} />
      <InfoRow label={t('marketing.campaigns.whatsapp.wallet.tier')} value={tier || EM_DASH} />
      <InfoRow label={<PerDayLabel />} value={dailyLimitLabel(t, numbers.count, wallet)} />
      <InfoRow label={t('marketing.campaigns.whatsapp.wallet.plan')} value={plan || EM_DASH} />
      <InfoRow label={t('marketing.campaigns.whatsapp.wallet.renews')} value={renewsOn || EM_DASH} />
      <InfoRow
        label={t('marketing.campaigns.whatsapp.wallet.activeUsers')}
        value={quota > 0 ? t('marketing.campaigns.whatsapp.wallet.of', { vars: { n: numbers.count(active_users), quota: numbers.count(quota) } }) : numbers.count(active_users)}
      />
    </Box>
  );
}
