import { Alert } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';
import { useCampaignNumbers } from '../../rates';
import type { When } from '../../wizard/schema';
import type { WhatsappEstimate } from '../queries';
import { isBlocked, shortText } from './cost-copy';
import type { Money } from './useMoney';
import { isPriced } from './useWhatsappCost';
import WalletAlerts from './WalletAlerts';

interface Props {
  estimate: WhatsappEstimate;
  money: Money;
  when: When;
  /** Campaign Settings stop a send the wallet cannot pay for. */
  strict: boolean;
}

/** Everything about what it costs that somebody should know before they press the button. */
export default function CostAlerts({ estimate, money, when, strict }: Readonly<Props>) {
  const { t } = useTranslation();
  const numbers = useCampaignNumbers();
  const { wallet, messages, balance_after, over_daily_limit } = estimate;
  const { daily_limit, low, low_at } = wallet;
  const priced = isPriced(estimate);
  const short = shortText(t, estimate, money, when, strict);
  const lowAfter = !short && !low && low_at > 0 && balance_after !== null && balance_after <= low_at;

  return (
    <>
      {!priced && <Alert severity="warning">{t('marketing.campaigns.whatsapp.cost.unknown')}</Alert>}
      {priced && estimate.rate === 0 && <Alert severity="info">{t('marketing.campaigns.whatsapp.cost.free')}</Alert>}
      {short && (
        <Alert severity={isBlocked(estimate, when, strict) ? 'error' : 'warning'} data-testid="wallet-short">
          {short}
        </Alert>
      )}
      <WalletAlerts wallet={wallet} money={money} />
      {lowAfter && <Alert severity="info">{t('marketing.campaigns.whatsapp.cost.lowAfter', { vars: { amount: money.amount(low_at) } })}</Alert>}
      {daily_limit !== null && over_daily_limit && (
        <Alert severity="warning" data-testid="over-limit">
          {t('marketing.campaigns.whatsapp.cost.overLimit', { vars: { limit: numbers.count(daily_limit), n: numbers.count(messages) } })}
        </Alert>
      )}
    </>
  );
}
