import { useState } from 'react';
import { useQuery } from '@apollo/client/react';
import { Box, Stack, Typography } from '@mui/material';
import RefreshIcon from '@mui/icons-material/Refresh';
import { DuncitButton } from '@duncit/buttons';
import { EM_DASH } from '@duncit/table';
import { InfoRow, QueryGuard, SectionCard, StatusChip } from '@duncit/ui';
import { notifyError } from '@duncit/dialogs';
import { useDateFormat, useTranslation } from '@duncit/app-settings';
import { parseApiError } from '@duncit/utils';
import { useCampaignNumbers } from '../../rates';
import { useMoney, type Money } from '../cost/useMoney';
import WalletAlerts, { isReadable } from '../cost/WalletAlerts';
import { WHATSAPP_WALLET, type WhatsappWallet } from '../queries';
import { qualityColor, qualityLabel } from '../whatsapp-copy';

const FACTS = { display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr 1fr', md: 'repeat(4, 1fr)' } } as const;

/** What AiSensy says of the number messages are sent from. */
function NumberFacts({ wallet }: Readonly<{ wallet: WhatsappWallet }>) {
  const { t } = useTranslation();
  const numbers = useCampaignNumbers();
  const { formatDate } = useDateFormat();
  const { tier, daily_limit, quality, status, plan, plan_renews_on: renews, active_users, active_users_quota: quota, number, name } = wallet;
  // AiSensy writes it as it likes; a date is shown as the admin's dates are.
  const renewsOn = Number.isNaN(new Date(renews).getTime()) ? renews : formatDate(renews);
  return (
    <Box sx={FACTS} data-testid="wallet-facts">
      <InfoRow label={t('marketing.campaigns.whatsapp.wallet.number')} value={[name, number].filter(Boolean).join(' · ') || EM_DASH} />
      <InfoRow label={t('shell.common.status')} value={status || EM_DASH} />
      <InfoRow label={t('marketing.campaigns.whatsapp.wallet.quality')} value={quality ? <StatusChip status={quality} label={qualityLabel(t, quality)} fallbackColor={qualityColor(quality)} colorMap={{}} /> : EM_DASH} />
      <InfoRow label={t('marketing.campaigns.whatsapp.wallet.tier')} value={tier || EM_DASH} />
      <InfoRow label={t('marketing.campaigns.whatsapp.wallet.perDay')} value={daily_limit === null ? t('marketing.campaigns.whatsapp.wallet.noLimit') : numbers.count(daily_limit)} />
      <InfoRow label={t('marketing.campaigns.whatsapp.wallet.plan')} value={plan || EM_DASH} />
      <InfoRow label={t('marketing.campaigns.whatsapp.wallet.renews')} value={renewsOn || EM_DASH} />
      <InfoRow
        label={t('marketing.campaigns.whatsapp.wallet.activeUsers')}
        value={quota > 0 ? t('marketing.campaigns.whatsapp.wallet.of', { vars: { n: numbers.count(active_users), quota: numbers.count(quota) } }) : numbers.count(active_users)}
      />
    </Box>
  );
}

function Wallet({ wallet, money }: Readonly<{ wallet: WhatsappWallet; money: Money }>) {
  return (
    <Stack spacing={2}>
      {isReadable(wallet) && (
        <>
          <Typography variant="h4" component="p" color={wallet.low ? 'warning' : undefined} data-testid="wallet-balance">
            {money.amount(wallet.balance)}
          </Typography>
          <NumberFacts wallet={wallet} />
        </>
      )}
      <WalletAlerts wallet={wallet} money={money} />
    </Stack>
  );
}

/** The AiSensy wallet WhatsApp messages are paid out of, and the number they are sent from. */
export default function WalletCard({ symbol }: Readonly<{ symbol: string }>) {
  const { t } = useTranslation();
  const money = useMoney(symbol);
  const { formatDateTime } = useDateFormat({ timeZoneAware: true });
  const [refreshing, setRefreshing] = useState(false);
  const { data, loading, error, refetch } = useQuery<{ whatsappWallet: WhatsappWallet }>(WHATSAPP_WALLET, { variables: { fresh: false }, fetchPolicy: 'no-cache' });
  const wallet = data?.whatsappWallet;

  const refresh = async () => {
    setRefreshing(true);
    try {
      await refetch({ fresh: true });
    } catch (failure) {
      notifyError(parseApiError(failure, t('marketing.campaigns.whatsapp.wallet.failed')));
    } finally {
      setRefreshing(false);
    }
  };

  return (
    <SectionCard
      title={t('marketing.campaigns.whatsapp.wallet.title')}
      subtitle={wallet && t('marketing.campaigns.check.checkedAt', { vars: { time: formatDateTime(wallet.checked_at) } })}
      action={
        <DuncitButton size="small" startIcon={<RefreshIcon />} loading={refreshing} onClick={refresh} sx={{ flexShrink: 0 }}>
          {t('marketing.campaigns.whatsapp.wallet.refresh')}
        </DuncitButton>
      }
    >
      <QueryGuard loading={loading && !data} error={data ? undefined : error} errorText={error && parseApiError(error, t('marketing.campaigns.whatsapp.wallet.failed'))}>
        {() => wallet && <Wallet wallet={wallet} money={money} />}
      </QueryGuard>
    </SectionCard>
  );
}
