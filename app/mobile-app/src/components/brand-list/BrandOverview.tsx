import { MaterialIcons } from '@expo/vector-icons';
import { Text, YStack } from 'tamagui';
import { brandIntegrationReady, brandShippingReady } from '@duncit/utils';
import { radii, spacing } from '@duncit/auth-tokens';

import { ToneChip } from '@/components/brand-orders/ToneChip';
import { Fact } from '@/components/brand-returns/ReturnDetailSections';
import { DuncitButton } from '@/components/DuncitButton';
import { SurfaceCard } from '@/components/SurfaceCard';
import { ProviderRow } from './ProviderRow';
import { BrandShippingMode, EcommBrandStatus } from '@/generated/graphql/graphql';
import type { BrandDetails } from '@/hooks/useBrandDetails';
import { useDateFormat } from '@/hooks/useDateFormat';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';

const DASH = '—';

/** The go-live banner: live, waiting for approval, approved but not connected, or both still needed. */
function goLiveKey(brand: BrandDetails, ready: boolean) {
  if (brand.live) return 'partners.brandWizard.integration.statusLive';
  if (ready) return 'partners.brandWizard.integration.statusAwaitingApproval';
  if (brand.status === EcommBrandStatus.Approved)
    return 'partners.brandWizard.integration.statusPending';
  return 'partners.brandWizard.integration.bothRequired';
}

/**
 * The brand at a glance: where it stands on going live (both providers and
 * the way to finish), setup progress and the facts on file. RN twin of the
 * Partner app's BrandOverviewTab.
 */
export function BrandOverview({
  brand,
  onConnect,
}: Readonly<{ brand: BrandDetails; onConnect: () => void }>) {
  const { t } = useTranslation();
  const { formatDate } = useDateFormat();
  const { onPrimary } = useThemeColors();
  const percent = brand.completion?.percent ?? 0;
  const shippingOk = brandShippingReady(
    brand.shipping_mode,
    brand.integrations?.shiprocket?.connected === true,
  );
  const razorpayOk = brand.integrations?.razorpay?.connected === true;
  const ready = brandIntegrationReady({
    shipping_mode: brand.shipping_mode,
    shiprocket_connected: brand.integrations?.shiprocket?.connected === true,
    razorpay_connected: razorpayOk,
  });
  const day = (value: string | null | undefined) => (value ? formatDate(value) : DASH);
  const chip = (ok: boolean, testID: string) => (
    <ToneChip
      label={t(
        ok
          ? 'partners.brandWizard.integration.connected'
          : 'partners.brandWizard.integration.notConnected',
      )}
      tone={ok ? 'done' : 'neutral'}
      testID={testID}
    />
  );

  return (
    <YStack gap={16}>
      <SurfaceCard gap={10} testID="brand-go-live">
        <Text role="heading" fontSize={16} fontWeight="700" color="$color">
          {t('partners.brandDetails.goLiveTitle')}
        </Text>
        <Text
          fontSize={13}
          color={brand.live ? '$success' : '$color'}
          testID="brand-go-live-status"
        >
          {t(goLiveKey(brand, ready))}
        </Text>
        <ProviderRow
          icon="local-shipping"
          title={t('partners.brandDetails.shipping')}
          subtitle={t(
            brand.shipping_mode === BrandShippingMode.DuncitCourier
              ? 'partners.brandDetails.shippingDuncit'
              : 'partners.brandDetails.shippingOwn',
          )}
          chip={chip(shippingOk, 'brand-go-live-shipping')}
        />
        <ProviderRow
          icon="payments"
          title={t('partners.brandWizard.integration.razorpayTitle')}
          subtitle={brand.integrations?.razorpay?.identifier || DASH}
          chip={chip(razorpayOk, 'brand-go-live-razorpay')}
        />
        {ready ? null : (
          <DuncitButton
            label={t('partners.ecommBrandPage.connectIntegrations')}
            icon={<MaterialIcons name="link" size={18} color={onPrimary} />}
            fullWidth
            testID="brand-details-connect"
            onPress={onConnect}
          />
        )}
      </SurfaceCard>
      <SurfaceCard gap={8} testID="brand-completion">
        <Text role="heading" fontSize={16} fontWeight="700" color="$color">
          {t('partners.brandDetails.completion')}
        </Text>
        <Text fontSize={30} lineHeight={38} fontWeight="700" color="$color">
          {percent}%
        </Text>
        <YStack
          height={8}
          borderRadius={radii.pill}
          backgroundColor="$soft"
          overflow="hidden"
          role="progressbar"
          aria-label={t('partners.brandDetails.completion')}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={percent}
        >
          <YStack
            height={8}
            borderRadius={radii.pill}
            backgroundColor="$primary"
            width={`${percent}%`}
          />
        </YStack>
      </SurfaceCard>
      <SurfaceCard gap={spacing.md} testID="brand-facts">
        <Fact split label={t('partners.brandDetails.brandId')} value={brand.brand_no || DASH} />
        <Fact
          split
          label={t('partners.brandDetails.submittedAt')}
          value={day(brand.submitted_at)}
        />
        <Fact split label={t('partners.brandDetails.approvedAt')} value={day(brand.approved_at)} />
        <Fact split label={t('partners.brandDetails.liveSince')} value={day(brand.live_since)} />
        <Fact
          split
          label={t('partners.brandDetails.categories')}
          value={(brand.product_categories ?? []).join(', ') || DASH}
        />
        <Fact
          split
          label={t('partners.brandDetails.contact')}
          value={brand.contact_email || DASH}
        />
        {brand.reviewer_notes ? (
          <Fact
            split
            label={t('partners.brandDetails.reviewerNotes')}
            value={brand.reviewer_notes}
          />
        ) : null}
      </SurfaceCard>
    </YStack>
  );
}
