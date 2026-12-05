import { useState } from 'react';
import { useQuery } from '@apollo/client/react';
import { Stack, Typography } from '@mui/material';
import RefreshIcon from '@mui/icons-material/Refresh';
import { DuncitButton } from '@duncit/buttons';
import { notifyError } from '@duncit/dialogs';
import { QueryGuard, SectionCard } from '@duncit/ui';
import { useDateFormat } from '@duncit/app-settings';
import { parseApiError } from '@duncit/utils';
import { isReadable } from './copy';
import { useTranslation } from './i18n';
import { AISENSY_WALLET, type AisensyWallet } from './queries';
import { useWalletNumbers, type WalletNumbers } from './useWalletNumbers';
import WalletAlerts from './WalletAlerts';
import WalletFacts from './WalletFacts';

function Wallet({ wallet, numbers }: Readonly<{ wallet: AisensyWallet; numbers: WalletNumbers }>) {
  return (
    <Stack spacing={2}>
      {isReadable(wallet) && (
        <>
          <Typography variant="h4" component="p" color={wallet.low ? 'warning' : undefined} data-testid="wallet-balance">
            {numbers.amount(wallet.balance)}
          </Typography>
          <WalletFacts wallet={wallet} numbers={numbers} />
        </>
      )}
      <WalletAlerts wallet={wallet} numbers={numbers} />
    </Stack>
  );
}

export interface AisensyWalletCardProps {
  /** The symbol amounts are shown in: the saved rates' `currency_symbol`. */
  symbol: string;
}

/** The AiSensy wallet WhatsApp messages are paid out of, and the number they are sent from (its tier, quality and daily limit). */
export default function AisensyWalletCard({ symbol }: Readonly<AisensyWalletCardProps>) {
  const { t } = useTranslation();
  const numbers = useWalletNumbers(symbol);
  const { formatDateTime } = useDateFormat({ timeZoneAware: true });
  const [refreshing, setRefreshing] = useState(false);
  const { data, loading, error, refetch } = useQuery(AISENSY_WALLET, { variables: { fresh: false }, fetchPolicy: 'no-cache' });
  const wallet = data?.whatsappWallet;

  const refresh = async () => {
    setRefreshing(true);
    try {
      await refetch({ fresh: true });
    } catch (error_) {
      notifyError(parseApiError(error_, t('marketing.campaigns.whatsapp.wallet.failed')));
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
        {() => wallet && <Wallet wallet={wallet} numbers={numbers} />}
      </QueryGuard>
    </SectionCard>
  );
}
