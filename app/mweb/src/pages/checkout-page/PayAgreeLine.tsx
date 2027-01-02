import { useBookingTerms } from '../../components/booking-terms/useBookingTerms';
import { useTranslation } from '../../i18n/useTranslation';

/** "By paying, you agree to these terms", under Pay, once there are terms to agree to. */
export default function PayAgreeLine({ podId, productIds }: Readonly<{ podId?: string; productIds?: string[] }>) {
  const { t } = useTranslation();
  const terms = useBookingTerms(podId, productIds);
  if (!terms) return null;
  return <span data-testid="checkout-pay-agree">{t('bookingTerms.agree')}</span>;
}
