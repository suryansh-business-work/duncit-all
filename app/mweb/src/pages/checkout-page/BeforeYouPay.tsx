import type { ReactNode } from 'react';
import GavelRoundedIcon from '@mui/icons-material/GavelRounded';
import BookingTermsCard from '../../components/booking-terms/BookingTermsCard';
import { useBookingTerms } from '../../components/booking-terms/useBookingTerms';
import { useTranslation } from '../../i18n/useTranslation';
import RowCard from './RowCard';
import SheetRow from './SheetRow';

interface Props {
  podId?: string;
  productIds?: string[];
  spotPrice?: number;
  currency: string;
  /** There is more to read than the booking terms (rented items). */
  hasMore?: boolean;
  children?: ReactNode;
}

/** The booking terms, folded into one row above Pay. Native twin: components/checkout/BeforeYouPay. */
export default function BeforeYouPay({ podId, productIds, spotPrice, currency, hasMore = false, children }: Readonly<Props>) {
  const { t } = useTranslation();
  const terms = useBookingTerms(podId, productIds);
  if (!terms && !hasMore) return null;

  return (
    <RowCard>
      <SheetRow id="before-pay" icon={<GavelRoundedIcon />} title={t('bookingTerms.title')} subtitle={t('bookingTerms.policyLink')}>
        <BookingTermsCard podId={podId} productIds={productIds} spotPrice={spotPrice} currency={currency} atCheckout inSheet />
        {children}
      </SheetRow>
    </RowCard>
  );
}
