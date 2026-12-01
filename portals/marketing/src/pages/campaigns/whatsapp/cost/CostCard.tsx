import type { ReactNode } from 'react';
import { Alert, LinearProgress, Link, Stack, Typography } from '@mui/material';
import RefreshIcon from '@mui/icons-material/Refresh';
import { DuncitButton } from '@duncit/buttons';
import { SectionCard } from '@duncit/ui';
import { useDateFormat, useTranslation } from '@duncit/app-settings';
import { parseApiError } from '@duncit/utils';
import { CAMPAIGN_SETTINGS_PATH } from '../../channels';
import type { When } from '../../wizard/schema';
import type { WhatsappEstimate } from '../queries';
import CostAlerts from './CostAlerts';
import { Price, WalletLines } from './CostBreakdown';
import { ratesText } from './cost-copy';
import { useMoney } from './useMoney';
import { isPriced, type WhatsappCost } from './useWhatsappCost';
import { isReadable } from './WalletAlerts';

interface Props {
  cost: WhatsappCost;
  when: When;
  /** Campaign Settings stop a send the wallet cannot pay for. */
  strict: boolean;
}

function Estimate({ estimate, fee, when, strict }: Readonly<{ estimate: WhatsappEstimate; fee: number } & Omit<Props, 'cost'>>) {
  const money = useMoney(estimate.currency);
  return (
    <Stack spacing={1.5}>
      {isPriced(estimate) && <Price estimate={estimate} money={money} fee={fee} />}
      {isReadable(estimate.wallet) && <WalletLines estimate={estimate} money={money} />}
      <CostAlerts estimate={estimate} money={money} when={when} strict={strict} />
    </Stack>
  );
}

/** What the estimate says now: nothing asked, asking, refused, or answered. */
function Answer({ cost, when, strict }: Readonly<Props>): ReactNode {
  const { t } = useTranslation();
  const { idle, loading, estimate, error, rates } = cost;
  if (idle) return <Typography variant="body2">{t('marketing.campaigns.whatsapp.cost.idle')}</Typography>;
  if (loading) return <LinearProgress aria-label={t('marketing.campaigns.whatsapp.cost.loading')} />;
  if (!estimate) return <Alert severity="error">{parseApiError(error, t('marketing.campaigns.whatsapp.cost.failed'))}</Alert>;
  return <Estimate estimate={estimate} fee={rates?.platform_fee_per_msg ?? 0} when={when} strict={strict} />;
}

/** What sending it costs, and whether the AiSensy wallet can pay for that. */
export default function CostCard({ cost, when, strict }: Readonly<Props>) {
  const { t } = useTranslation();
  const { formatDateTime } = useDateFormat({ timeZoneAware: true });
  const { rates, refresh, refreshing, idle } = cost;
  return (
    <SectionCard
      title={t('marketing.campaigns.whatsapp.cost.title')}
      subtitle={rates && ratesText(t, rates, formatDateTime)}
      action={
        <DuncitButton size="small" startIcon={<RefreshIcon />} loading={refreshing} disabled={idle} onClick={refresh} sx={{ flexShrink: 0 }}>
          {t('marketing.campaigns.whatsapp.wallet.refresh')}
        </DuncitButton>
      }
    >
      <Stack spacing={1.5}>
        {/* The answer arrives on its own: a screen reader hears it without being moved to it. */}
        <Stack role="status" aria-live="polite" data-testid="cost-answer">
          <Answer cost={cost} when={when} strict={strict} />
        </Stack>
        <Link href={`${CAMPAIGN_SETTINGS_PATH}?selectedtab=whatsapp`} target="_blank" rel="noreferrer" variant="body2" sx={{ alignSelf: 'flex-start' }}>
          {t('marketing.campaigns.whatsapp.rates.change')}
        </Link>
      </Stack>
    </SectionCard>
  );
}
