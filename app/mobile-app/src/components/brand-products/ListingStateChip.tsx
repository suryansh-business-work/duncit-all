import type { FulfilmentTone } from '@duncit/utils';
import { listingState, listingStateLabel, type ListingState } from '@duncit/forms/schemas';

import { ToneChip } from '@/components/brand-orders/ToneChip';
import type { BrandProduct } from '@/hooks/useBrandProducts';
import { useTranslation } from '@/hooks/useTranslation';

const STATE_TONE: Readonly<Record<ListingState, FulfilmentTone>> = {
  APPROVED: 'done',
  DENIED: 'failed',
  PENDING: 'pending',
  PAUSED: 'pending',
};

/** Where the listing stands. A paused one never reads as approved: it is off the shop. */
export function ListingStateChip({ product }: Readonly<{ product: BrandProduct }>) {
  const { t } = useTranslation();
  const state = listingState(product);
  return (
    <ToneChip
      label={listingStateLabel(t, state)}
      tone={STATE_TONE[state]}
      testID={`product-state-${product.id}`}
    />
  );
}
