import { Stack } from '@mui/material';
import type { FulfilmentTone } from '@duncit/utils';
import { useTranslation } from '../../i18n/useTranslation';
import { useDateFormat } from '../../utils/dateFormat';
import ToneChip from '../brand-studio-shared/ToneChip';
import type { BrandListRow, DeletionRequestRow } from './queries';

const STATUS_TONE: Readonly<Record<string, FulfilmentTone>> = {
  DRAFT: 'pending',
  SUBMITTED: 'moving',
  APPROVED: 'done',
  REJECTED: 'failed',
};

type StatusFacts = Pick<BrandListRow, 'id' | 'status' | 'is_active' | 'live'>;

/** Review status, paused / live, and an open deletion request. Native twin: BrandStatusChips. */
export function BrandStatusChips({ brand, request }: Readonly<{ brand: StatusFacts; request: DeletionRequestRow | null }>) {
  const { t } = useTranslation();
  const { formatDate } = useDateFormat();
  const approved = brand.status === 'APPROVED';
  let deletion: string | null = null;
  if (request?.status === 'PENDING') deletion = t('partners.deletionRequest.chipPending');
  else if (request?.blocked_reason) deletion = t('partners.deletionRequest.chipWaiting', { vars: { reason: request.blocked_reason } });
  else if (request) deletion = t('partners.deletionRequest.chipScheduled', { vars: { date: formatDate(request.scheduled_for) } });
  const live = brand.live;
  return (
    <Stack direction="row" sx={{ gap: 0.75, flexWrap: 'wrap' }}>
      <ToneChip label={brand.status} tone={STATUS_TONE[brand.status] ?? 'neutral'} testId={`brand-status-${brand.id}`} />
      {approved && brand.is_active === false && (
        <ToneChip label={t('partners.ecommBrandPage.paused')} tone="pending" testId={`brand-paused-${brand.id}`} />
      )}
      {approved && brand.is_active !== false && (
        <ToneChip
          label={t(live ? 'partners.ecommBrandPage.live' : 'partners.ecommBrandPage.integrationPendingChip')}
          tone={live ? 'done' : 'pending'}
          testId={`brand-live-${brand.id}`}
        />
      )}
      {deletion && (
        <ToneChip
          label={deletion}
          tone={request?.status === 'APPROVED' && !request.blocked_reason ? 'failed' : 'pending'}
          testId={`brand-deletion-${brand.id}`}
        />
      )}
    </Stack>
  );
}

/** Shipping (ShipRocket or Duncit Courier) and Razorpay, connected or pending. Native twin: BrandIntegrationChips. */
export function BrandIntegrationChips({ brand }: Readonly<{ brand: Pick<BrandListRow, 'id' | 'shipping_mode' | 'integrations'> }>) {
  const { t } = useTranslation();
  const chip = (key: string, label: string, connected: boolean) => (
    <ToneChip
      label={`${label} · ${t(connected ? 'partners.ecommBrandPage.integrationConnected' : 'partners.ecommBrandPage.integrationPending')}`}
      tone={connected ? 'done' : 'neutral'}
      testId={`brand-${key}-${brand.id}`}
    />
  );
  return (
    <Stack direction="row" sx={{ gap: 0.75, flexWrap: 'wrap' }}>
      {brand.shipping_mode === 'DUNCIT_COURIER'
        ? chip('courier', t('partners.ecommBrandPage.duncitCourierShort'), true)
        : chip('shiprocket', t('partners.ecommBrandPage.shiprocketShort'), brand.integrations?.shiprocket?.connected === true)}
      {chip('razorpay', t('partners.ecommBrandPage.razorpayShort'), brand.integrations?.razorpay?.connected === true)}
    </Stack>
  );
}
