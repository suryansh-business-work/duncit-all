import { XStack } from 'tamagui';
import type { FulfilmentTone } from '@duncit/utils';

import { ToneChip } from '@/components/brand-orders/ToneChip';
import { DeletionChip } from '@/components/brand-studio/DeletionChip';
import { BrandShippingMode, EcommBrandStatus } from '@/generated/graphql/graphql';
import type { DeletionRequestRow } from '@/hooks/useBrandDeletionRequests';
import type { BrandListRow } from '@/hooks/useBrandList';
import { useTranslation } from '@/hooks/useTranslation';

/** The Partner table's status chip colours, as this app's tones. */
const STATUS_TONE: Readonly<Record<EcommBrandStatus, FulfilmentTone>> = {
  [EcommBrandStatus.Draft]: 'pending',
  [EcommBrandStatus.Submitted]: 'moving',
  [EcommBrandStatus.Approved]: 'done',
  [EcommBrandStatus.Rejected]: 'failed',
};

type StatusFacts = Pick<BrandListRow, 'id' | 'status' | 'is_active' | 'live'>;

/**
 * Status, plus Live / Integration pending on an approved brand, or Paused when
 * the partner hid it — and where an open deletion request stands. RN twin of
 * the Partner app's StatusCell + LiveChip + DeletionStateChip.
 */
export function BrandStatusChips({
  brand,
  request,
}: Readonly<{ brand: StatusFacts; request: DeletionRequestRow | null }>) {
  const { t } = useTranslation();
  const approved = brand.status === EcommBrandStatus.Approved;
  return (
    <XStack gap={8} flexWrap="wrap">
      <ToneChip
        label={brand.status}
        tone={STATUS_TONE[brand.status]}
        testID={`brand-status-${brand.id}`}
      />
      {approved && brand.is_active === false ? (
        <ToneChip
          label={t('partners.ecommBrandPage.paused')}
          tone="pending"
          testID={`brand-paused-${brand.id}`}
        />
      ) : null}
      {approved && brand.is_active !== false ? (
        <ToneChip
          label={t(
            brand.live
              ? 'partners.ecommBrandPage.live'
              : 'partners.ecommBrandPage.integrationPendingChip',
          )}
          tone={brand.live ? 'done' : 'pending'}
          testID="brand-live-chip"
        />
      ) : null}
      <DeletionChip request={request} />
    </XStack>
  );
}

/** SR (or the Duncit courier) and RZP, marked by whether the brand's own account connects. */
export function BrandIntegrationChips({
  brand,
}: Readonly<{ brand: Pick<BrandListRow, 'id' | 'shipping_mode' | 'integrations'> }>) {
  const { t } = useTranslation();
  const chip = (key: string, label: string, connected: boolean) => (
    <ToneChip
      label={`${label} · ${t(connected ? 'partners.ecommBrandPage.integrationConnected' : 'partners.ecommBrandPage.integrationPending')}`}
      tone={connected ? 'done' : 'neutral'}
      testID={`brand-${key}-${brand.id}`}
    />
  );
  return (
    <XStack gap={8} flexWrap="wrap">
      {brand.shipping_mode === BrandShippingMode.DuncitCourier
        ? chip('courier', t('partners.ecommBrandPage.duncitCourierShort'), true)
        : chip(
            'shiprocket',
            t('partners.ecommBrandPage.shiprocketShort'),
            brand.integrations?.shiprocket?.connected === true,
          )}
      {chip(
        'razorpay',
        t('partners.ecommBrandPage.razorpayShort'),
        brand.integrations?.razorpay?.connected === true,
      )}
    </XStack>
  );
}
