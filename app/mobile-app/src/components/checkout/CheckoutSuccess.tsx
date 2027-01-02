import { useEffect, useState } from 'react';

import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack } from 'tamagui';

import { CheckoutReceiptCard, type ReceiptPayment } from './CheckoutReceiptCard';
import { RentalSuccessCard } from './RentalSuccessCard';
import { ConfirmationPodCard } from '@/components/checkout/ConfirmationPodCard';
import { ActionButton } from '@/components/checkout/SuccessParts';
import { TwoToneHeading } from '@/components/TwoToneHeading';
import { DrawnTick } from '@/animations/DrawnTick';
import { refreshCoinBalance } from '@/hooks/useCoins';
import { useTranslation } from '@/hooks/useTranslation';
import { useThemeColors } from '@/hooks/useThemeColors';
import type { CheckoutPod } from '@/hooks/useCheckout';
import { formatMoney } from '@/utils/checkout-math';
import { toErrorMessage } from '@/utils/errors';
import { PRESS_STYLE } from '@duncit/buttons-native';
import { fireAndForget } from '@/utils/fire-and-forget';

export interface CheckoutSuccessProps {
  /** The pod payment, or the product checkout's — which never carries a ticket
   * discount. Null for a FREE pod's instant join: no receipt, no invoice. */
  payment: ReceiptPayment | null;
  pod?: CheckoutPod;
  onDownloadInvoice?: () => Promise<void>;
  onDownloadTicket?: () => Promise<void>;
  onHome: () => void;
  onProfile: () => void;
  /** Label for the secondary action (defaults to "My bookings"; the product
   * checkout routes to "My orders"). */
  profileLabel?: string;
  /** Finance's rental rule for the rented-items card: false = the venue keeps deposits. */
  rentalDepositRefundable?: boolean;
}

/** Payment success view — or a free pod's join confirmation: a calm success
 * mark, the receipt (paid only), the booked pod, ticket + invoice download and
 * navigation. RN twin of mWeb's CheckoutSuccess. */
export function CheckoutSuccess({
  payment,
  pod,
  onDownloadInvoice,
  onDownloadTicket,
  onHome,
  onProfile,
  profileLabel,
  rentalDepositRefundable = true,
}: Readonly<CheckoutSuccessProps>) {
  const { t } = useTranslation();
  const { muted } = useThemeColors();
  const profileAction = profileLabel ?? t('mweb.checkout.myBookings');
  const invoiceLabel = t('mweb.checkout.downloadInvoice');
  // Nothing paid, no invoice in the file — the button says so.
  const ticketLabel = payment ? t('mweb.ticket.download') : t('mweb.ticket.downloadTicketOnly');
  const [busy, setBusy] = useState(false);
  const [ticketBusy, setTicketBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const venueTotal = (pod?.place_charges ?? []).reduce((sum, charge) => sum + charge.amount, 0);
  // A paid bill earns coins and may have spent some: re-read the balance once,
  // here, rather than on every screen that shows it. mWeb does it in finishSuccess.
  useEffect(() => {
    refreshCoinBalance();
  }, []);

  const download = async () => {
    /* istanbul ignore next -- TS narrowing guard: the invoice button only mounts when onDownloadInvoice exists */
    if (!onDownloadInvoice) return;
    setBusy(true);
    setError(null);
    try {
      await onDownloadInvoice();
    } catch (e) {
      setError(toErrorMessage(e, t('mweb.checkout.errorInvoiceDownload')));
    } finally {
      setBusy(false);
    }
  };

  const downloadTicket = async () => {
    /* istanbul ignore next -- TS narrowing guard: the ticket button only mounts when onDownloadTicket exists */
    if (!onDownloadTicket) return;
    setTicketBusy(true);
    setError(null);
    try {
      await onDownloadTicket();
    } catch (e) {
      setError(toErrorMessage(e, t('mweb.checkout.errorTicketDownload')));
    } finally {
      setTicketBusy(false);
    }
  };

  return (
    <YStack testID="checkout-success" alignItems="center" gap={16} paddingVertical={12}>
      <YStack
        width={96}
        height={96}
        borderRadius={48}
        backgroundColor="$primarySoft"
        alignItems="center"
        justifyContent="center"
      >
        <DrawnTick size={64} label={t('mweb.paymentLottie.paymentSuccessful')} />
      </YStack>
      <TwoToneHeading
        lead={payment ? t('mweb.checkout.successTitle') : t('mweb.checkout.freeJoinTitle')}
        trail={t('mweb.checkout.successOverline')}
        stacked
        align="center"
      />
      <Text fontSize={14} color="$muted" textAlign="center">
        {payment ? t('mweb.checkout.successSubtitle') : t('mweb.checkout.freeJoinSubtitle')}
      </Text>
      {payment ? <CheckoutReceiptCard payment={payment} /> : null}
      <RentalSuccessCard payment={payment} depositRefundable={rentalDepositRefundable} />
      {pod ? <ConfirmationPodCard pod={pod} /> : null}
      {payment && venueTotal > 0 ? (
        <XStack testID="success-venue-note" alignItems="center" gap={6} alignSelf="stretch">
          <MaterialIcons name="storefront" size={16} color={muted} />
          <Text fontSize={12} color="$muted" flex={1}>
            {t('mweb.checkout.venueChargesPaid', {
              vars: { amount: formatMoney(payment.currency_symbol, venueTotal) },
            })}
          </Text>
        </XStack>
      ) : null}

      {error ? (
        <Text role="alert" testID="invoice-error" fontSize={13} color="$danger">
          {error}
        </Text>
      ) : null}

      {onDownloadTicket ? (
        <ActionButton
          testID="download-ticket"
          ariaLabel={ticketLabel}
          busy={ticketBusy}
          onPress={() => fireAndForget(downloadTicket())}
          label={ticketLabel}
          iconName="confirmation-number"
          variant="filled"
        />
      ) : null}

      {payment && onDownloadInvoice ? (
        <ActionButton
          testID="download-invoice"
          ariaLabel={invoiceLabel}
          busy={busy}
          onPress={() => fireAndForget(download())}
          label={invoiceLabel}
          iconName="download"
          variant="outlined"
        />
      ) : null}

      <XStack gap={10} alignSelf="stretch">
        <XStack
          testID="success-home"
          role="button"
          tabIndex={0}
          aria-label={t('mweb.checkout.goHome')}
          onPress={onHome}
          flex={1}
          height={48}
          alignItems="center"
          justifyContent="center"
          borderRadius={999}
          borderWidth={1}
          borderColor="$borderColor"
          pressStyle={PRESS_STYLE.control}
        >
          <Text fontSize={14} fontWeight="600" color="$color">
            {t('mweb.checkout.home')}
          </Text>
        </XStack>
        <XStack
          testID="success-profile"
          role="button"
          tabIndex={0}
          aria-label={t('mweb.checkout.viewBookings')}
          onPress={onProfile}
          flex={1}
          height={48}
          alignItems="center"
          justifyContent="center"
          borderRadius={999}
          backgroundColor="$primary"
          pressStyle={PRESS_STYLE.control}
        >
          <Text fontSize={14} fontWeight="600" color="$onPrimary">
            {profileAction}
          </Text>
        </XStack>
      </XStack>
    </YStack>
  );
}
