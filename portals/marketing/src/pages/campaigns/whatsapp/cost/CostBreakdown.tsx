import { Divider, Stack, Typography } from '@mui/material';
import { InfoRow } from '@duncit/ui';
import { useDateFormat, useTranslation } from '@duncit/app-settings';
import { useCampaignNumbers } from '../../rates';
import type { WhatsappEstimate } from '../queries';
import { categoryLabel } from '../whatsapp-copy';
import type { Money } from './useMoney';

interface Props {
  estimate: WhatsappEstimate;
  money: Money;
  /** What is charged on top of Meta's rate, for each message; it is in the rate already. */
  fee: number;
}

/** What it comes to, line by line. */
export function Price({ estimate, money, fee }: Readonly<Props>) {
  const { t } = useTranslation();
  const numbers = useCampaignNumbers();
  const { messages, rate, category, subtotal, tax_percent, tax, total } = estimate;
  return (
    <Stack spacing={0.5} data-testid="cost-lines">
      <InfoRow
        variant="split"
        label={t('marketing.campaigns.whatsapp.cost.messages', { count: messages, vars: { n: numbers.count(messages), category: categoryLabel(t, category), rate: money.price(rate) } })}
        value={money.amount(subtotal)}
      />
      {fee > 0 && rate > 0 && (
        <Typography variant="caption" sx={{ color: 'text.secondary' }}>
          {t('marketing.campaigns.whatsapp.cost.withFee', { vars: { fee: money.price(fee) } })}
        </Typography>
      )}
      {tax_percent > 0 && <InfoRow variant="split" label={t('marketing.campaigns.whatsapp.cost.tax', { vars: { percent: numbers.count(tax_percent) } })} value={money.amount(tax)} />}
      <InfoRow variant="split" bold label={t('marketing.campaigns.whatsapp.cost.total')} value={money.amount(total)} />
    </Stack>
  );
}

/** What the wallet holds, what is left of it after this, and how many people its number may write to in a day. */
export function WalletLines({ estimate, money }: Readonly<Omit<Props, 'fee'>>) {
  const { t } = useTranslation();
  const numbers = useCampaignNumbers();
  const { formatDateTime } = useDateFormat({ timeZoneAware: true });
  const { wallet, balance_after } = estimate;
  return (
    <Stack spacing={0.5} data-testid="wallet-lines">
      <Divider sx={{ mb: 0.5 }} />
      <InfoRow variant="split" label={t('marketing.campaigns.whatsapp.wallet.now', { vars: { time: formatDateTime(wallet.checked_at) } })} value={money.amount(wallet.balance)} />
      {balance_after !== null && <InfoRow variant="split" label={t('marketing.campaigns.whatsapp.wallet.after')} value={money.amount(balance_after)} />}
      <InfoRow
        variant="split"
        label={t('marketing.campaigns.whatsapp.wallet.perDay')}
        value={wallet.daily_limit === null ? t('marketing.campaigns.whatsapp.wallet.noLimit') : numbers.count(wallet.daily_limit)}
      />
    </Stack>
  );
}
