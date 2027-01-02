import type { ResultOf } from '@graphql-typed-document-node/core';
import { Text, YStack } from 'tamagui';
import { spacing } from '@duncit/auth-tokens';

import { SurfaceCard } from '@/components/SurfaceCard';
import { GiftCardSummaryRow } from '@/components/gift-cards/GiftCardSummaryRow';
import type { MobileMyGiftCardOrderDocument } from '@/graphql/gift-cards';
import { useTranslation } from '@/hooks/useTranslation';

type Order = ResultOf<typeof MobileMyGiftCardOrderDocument>['myGiftCardOrder'];

/** A printed card's courier, where it is going and every scan so far. mWeb twin:
 * gift-card-order-page/OrderTrackingCard. */
export function GiftCardOrderTracking({ order }: Readonly<{ order: Order }>) {
  const { t } = useTranslation();
  const a = order.shipping_address;
  const s = order.shipment;
  const address = a
    ? [a.line1, a.line2, a.landmark, a.city, a.state, a.pincode].filter(Boolean).join(', ')
    : '';
  return (
    <SurfaceCard gap={spacing.sm} testID="gift-card-order-tracking">
      <Text fontSize={15} fontWeight="700">
        {t('mweb.giftCards.trackingTitle')}
      </Text>
      {s ? (
        <YStack gap={8}>
          <GiftCardSummaryRow
            testID="gift-card-order-courier"
            label={t('mweb.giftCards.courier')}
            value={s.courier_name || '—'}
          />
          <GiftCardSummaryRow
            testID="gift-card-order-awb"
            label={t('mweb.giftCards.trackingNumber')}
            value={s.awb || '—'}
          />
          {s.etd ? (
            <GiftCardSummaryRow
              testID="gift-card-order-etd"
              label={t('mweb.giftCards.expectedDelivery')}
              value={s.etd}
            />
          ) : null}
        </YStack>
      ) : (
        <Text testID="gift-card-order-not-shipped" fontSize={13} color="$muted">
          {t('mweb.giftCards.notShippedYet')}
        </Text>
      )}
      {a ? (
        <YStack testID="gift-card-order-ship-to" gap={spacing.xs}>
          <Text fontSize={14} fontWeight="700" color="$color">
            {t('mweb.giftCards.deliverTo')}
          </Text>
          <Text fontSize={14} color="$color">
            {`${a.name} · ${address}`}
          </Text>
        </YStack>
      ) : null}
      {[...order.tracking_events].reverse().map((e) => (
        <YStack key={`${e.at}-${e.status}`} testID="gift-card-order-scan" gap={spacing.xs}>
          <Text fontSize={14} fontWeight="600">
            {e.status}
          </Text>
          <Text fontSize={12} color="$muted">
            {[e.location, e.note].filter(Boolean).join(' · ')}
          </Text>
        </YStack>
      ))}
    </SurfaceCard>
  );
}
