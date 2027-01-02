import { useState, type ReactNode } from 'react';
import { YStack } from 'tamagui';
import type { BookingTerms } from '@duncit/utils';

import { BookingTermsContent } from '@/components/booking-terms/BookingTermsCard';
import { useTranslation } from '@/hooks/useTranslation';

import { CheckoutSheet } from './CheckoutSheet';
import { RowCard } from './RowCard';
import { SummaryNavRow } from './SummaryNavRow';

interface Props {
  terms: BookingTerms | undefined;
  spotPrice?: number;
  currency: string;
  /** There is more to read than the booking terms (rented items). */
  hasMore?: boolean;
  children?: ReactNode;
}

/** The booking terms, folded into one row above Pay. mWeb twin: checkout-page/BeforeYouPay. */
export function BeforeYouPay({
  terms,
  spotPrice,
  currency,
  hasMore = false,
  children,
}: Readonly<Props>) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  if (!terms && !hasMore) return null;

  return (
    <YStack>
      <RowCard>
        <SummaryNavRow
          testID="checkout-row-before-pay"
          icon="gavel"
          title={t('bookingTerms.title')}
          subtitle={t('bookingTerms.policyLink')}
          onPress={() => setOpen(true)}
        />
      </RowCard>
      <CheckoutSheet
        id="before-pay"
        open={open}
        title={t('bookingTerms.title')}
        onClose={() => setOpen(false)}
      >
        {terms ? (
          <BookingTermsContent
            terms={terms}
            spotPrice={spotPrice}
            currency={currency}
            atCheckout
            inSheet
            onLeave={() => setOpen(false)}
          />
        ) : null}
        {children}
      </CheckoutSheet>
    </YStack>
  );
}
