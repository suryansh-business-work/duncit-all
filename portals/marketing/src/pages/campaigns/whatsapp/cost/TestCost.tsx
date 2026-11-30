import { Alert, Stack, Typography } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';
import type { T } from '../../labels';
import { shortText } from './cost-copy';
import { useMoney, type Money } from './useMoney';
import { isPriced, useWhatsappCost, type WhatsappCost } from './useWhatsappCost';

/** What one message costs, or why that is not known. */
function costText(t: T, { loading, estimate }: Pick<WhatsappCost, 'loading' | 'estimate'>, money: Money): string {
  if (loading) return t('marketing.campaigns.whatsapp.test.working');
  if (!estimate) return t('marketing.campaigns.whatsapp.cost.failed');
  if (!isPriced(estimate)) return t('marketing.campaigns.whatsapp.cost.unknown');
  const { rate, tax, total } = estimate;
  if (rate === 0) return t('marketing.campaigns.whatsapp.cost.free');
  const vars = { rate: money.price(rate), total: money.amount(total) };
  return tax > 0 ? t('marketing.campaigns.whatsapp.test.costsWithTax', { vars }) : t('marketing.campaigns.whatsapp.test.costs', { vars });
}

/** That a test is a real message, what it costs, and that the wallet cannot pay for it when it cannot. */
export default function TestCost({ campaignName }: Readonly<{ campaignName: string }>) {
  const { t } = useTranslation();
  const cost = useWhatsappCost(campaignName, 1);
  const { estimate } = cost;
  const money = useMoney(estimate?.currency ?? '');
  // A test is not held to the wallet here: AiSensy is who refuses it.
  const short = estimate ? shortText(t, estimate, money, 'NOW', false) : '';

  return (
    <Stack spacing={1.5} sx={{ mt: 1 }} role="status" aria-live="polite" data-testid="test-cost">
      <Typography variant="body2">
        {t('marketing.campaigns.whatsapp.test.real')} {costText(t, cost, money)}
      </Typography>
      {short && (
        <Alert severity="warning" data-testid="test-short">
          {short}
        </Alert>
      )}
    </Stack>
  );
}
