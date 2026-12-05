import { Alert } from '@mui/material';
import { useTranslation } from './i18n';
import type { AisensyWallet } from './queries';
import type { WalletNumbers } from './useWalletNumbers';

interface Props {
  wallet: AisensyWallet;
  numbers: WalletNumbers;
}

/** What somebody should know of the wallet and its number: that it cannot be read, that it is low, that WhatsApp thinks little of it. */
export default function WalletAlerts({ wallet, numbers }: Readonly<Props>) {
  const { t } = useTranslation();
  const { configured, error, low, low_at, quality } = wallet;
  if (!configured) return <Alert severity="info">{t('marketing.campaigns.whatsapp.wallet.notConfigured')}</Alert>;
  if (error) return <Alert severity="warning">{t('marketing.campaigns.whatsapp.wallet.unreadable', { vars: { reason: error } })}</Alert>;
  return (
    <>
      {low && <Alert severity="warning">{t('marketing.campaigns.whatsapp.wallet.low', { vars: { amount: numbers.amount(low_at) } })}</Alert>}
      {quality.toUpperCase() === 'RED' && <Alert severity="warning">{t('marketing.campaigns.whatsapp.wallet.poorQuality')}</Alert>}
    </>
  );
}
