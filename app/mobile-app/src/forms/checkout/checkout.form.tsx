import { formResolver } from '../../utils/form-resolver';
import { useContext, useEffect, useMemo, type ReactNode } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { YStack } from 'tamagui';

import { CheckoutRequirementsCard } from '@/components/checkout/CheckoutRequirementsCard';
import {
  PodContactSheet,
  PodTicketCard,
  usePodContactGate,
} from '@/components/checkout/pod-contact';
import { FieldErrorContext, showFirstErrorSoon } from '@/components/Field';
import { ScreenFooter } from '@/components/ScreenFooter';
import { useCheckoutEligibility } from '@/hooks/useCheckoutEligibility';
import { useTranslation } from '@/hooks/useTranslation';
import { CheckoutBillingSection } from './CheckoutBillingSection';
import { CheckoutContactFields } from './CheckoutContactFields';
import { CheckoutDetailRows } from './CheckoutDetailRows';
import { CheckoutPayBar } from './CheckoutPayBar';
import {
  checkoutDefaults,
  makeCheckoutSchema,
  makeProductCheckoutSchema,
  type CheckoutContact,
  type CheckoutFormValues,
  type CheckoutMainAddress,
} from './checkout.types';
import { SimulateFailureToggle } from './SimulateFailureToggle';
import type { DeliveryQuoteStatus } from '@duncit/utils';

export interface CheckoutFormProps {
  initialValues?: Partial<CheckoutFormValues>;
  /** The user's saved main address — powers the "same as main" summary/prefill. */
  mainAddress?: CheckoutMainAddress | null;
  /** Contact resolved from the loaded profile — shown in the read-only summary. */
  contact?: CheckoutContact | null;
  /** True while the profile is still loading (contact card shows a spinner). */
  contactLoading?: boolean;
  loading?: boolean;
  errorMessage?: string | null;
  dummyMode?: boolean;
  /**
   * What pressing the button will actually charge. On the button itself, not
   * only in the summary above it — the last thing a buyer reads before paying
   * should be the number, and on a multi-seat booking the summary can have
   * scrolled away. mWeb's button has said this all along (rule 27).
   */
  payLabel?: string;
  /** A shipped order: the courier's phone number is asked for and required. */
  shipsParcel?: boolean;
  /** Show required markers on the invoice-address fields. */
  addressRequired?: boolean;
  /** Whether the bill carries GST; without it the buyer's GSTIN is not asked for (mWeb twin). */
  gstCharged?: boolean;
  /** Notified with the live delivery pincode — the product checkout uses it to
   * fetch a live shipping quote. Omitted by the pod (membership) checkout. */
  onPincodeChange?: (pincode: string) => void;
  /** Where the delivery quote stands — the product checkout passes it, and Pay
   * stays shut until it is READY. The pod checkout ships nothing and omits it. */
  deliveryStatus?: DeliveryQuoteStatus;
  onRetryDelivery?: () => void;
  /** View only until ordering opens: Pay stays shut. */
  comingSoon?: boolean;
  /** Shown right above Pay — the rental-terms agreement, the last thing read before paying (mWeb twin). */
  beforePay?: ReactNode;
  /** A pod ticket: Pay may ask about WhatsApp. */
  pod?: boolean;
  /** The pod and shop checkouts: details are rows that open sheets, and Pay is pinned. */
  sheets?: boolean;
  /** What paying agrees to, said under the Pay button. */
  payNote?: string;
  /** Off where the foot promises no emailed invoice (the gift card checkout). */
  receiptNote?: boolean;
  /** Pay is pinned under a screen that keeps its contact fields on the page
   * (the gift card checkout); `sheets` pins it by itself. */
  pinPay?: boolean;
  onSubmit: (values: CheckoutFormValues) => void | Promise<void>;
}

/** Checkout contact + billing form — RN twin of mWeb's checkout form. */
export function CheckoutForm({
  initialValues,
  mainAddress = null,
  contact = null,
  contactLoading = false,
  loading,
  errorMessage,
  dummyMode = true,
  payLabel,
  addressRequired = true,
  gstCharged = true,
  onPincodeChange,
  deliveryStatus = 'READY',
  onRetryDelivery,
  comingSoon = false,
  beforePay = null,
  pod = false,
  shipsParcel = false,
  sheets = false,
  payNote,
  receiptNote = true,
  pinPay = false,
  onSubmit,
}: Readonly<CheckoutFormProps>) {
  const { t } = useTranslation();
  // The server refuses a payment from an account that has not proved the
  // contact it needs. Asking here means the buyer finds out before filling in a
  // card rather than after. Every checkout screen submits through this form, so
  // gating it covers pods, products and gift cards alike.
  const eligibility = useCheckoutEligibility();
  const gate = usePodContactGate();
  const errorLines = useContext(FieldErrorContext);
  // The schemas cannot call `t` at module scope, so they are built here from the
  // reader's own catalogue — the validation messages are copy like any other.
  const schema = useMemo(
    () => (shipsParcel ? makeProductCheckoutSchema(t) : makeCheckoutSchema(t)),
    [shipsParcel, t],
  );
  const { control, handleSubmit } = useForm<CheckoutFormValues, any, CheckoutFormValues>({
    values: { ...checkoutDefaults, ...initialValues },
    // Verifying a contact re-reads the account: what was typed here stays.
    resetOptions: { keepDirtyValues: true },
    resolver: formResolver<CheckoutFormValues>(schema),
    mode: 'onBlur',
  });
  const pincode = useWatch({ control, name: 'pincode' });
  useEffect(() => {
    onPincodeChange?.(pincode);
  }, [pincode, onPincodeChange]);

  return (
    <YStack gap={16}>
      {sheets ? (
        <CheckoutDetailRows
          control={control}
          mainAddress={mainAddress}
          contact={contact}
          contactLoading={contactLoading}
          addressRequired={addressRequired}
          gstCharged={gstCharged}
          deliveryPhone={shipsParcel}
        />
      ) : (
        <>
          <CheckoutContactFields
            control={control}
            contact={contact}
            loading={contactLoading}
            askEmail={contact !== null && !contact.email}
            askDeliveryPhone={shipsParcel}
          />
          <CheckoutBillingSection
            control={control}
            mainAddress={mainAddress}
            addressRequired={addressRequired}
            gstCharged={gstCharged}
          />
        </>
      )}

      {dummyMode ? <SimulateFailureToggle control={control} /> : null}

      {pod ? (
        <PodTicketCard gate={gate} paying={gate.emailOnly && Boolean(loading)} />
      ) : (
        <CheckoutRequirementsCard missing={eligibility.missing} />
      )}
      {beforePay}
      {/* With no frame to pin to this draws in place. */}
      <ScreenFooter>
        <CheckoutPayBar
          pinned={sheets || pinPay}
          errorMessage={errorMessage}
          deliveryStatus={deliveryStatus}
          onRetryDelivery={onRetryDelivery}
          label={loading ? t('mweb.checkout.processing') : (payLabel ?? t('mweb.checkout.payNow'))}
          loading={loading}
          disabled={comingSoon || eligibility.missing.length > 0 || deliveryStatus !== 'READY'}
          onPress={handleSubmit(
            (values) => (pod ? gate.beforePay(() => onSubmit(values)) : onSubmit(values)),
            // A refused Pay goes to what is missing, which is usually far above.
            () => showFirstErrorSoon(errorLines),
          )}
          note={[
            payNote,
            dummyMode ? t('mweb.checkout.dummyGatewayNote') : t('mweb.checkout.razorpayNote'),
            receiptNote ? t('mweb.checkout.receiptNote') : null,
          ]
            .filter(Boolean)
            .join(' ')}
        />
      </ScreenFooter>
      {pod ? <PodContactSheet gate={gate} /> : null}
    </YStack>
  );
}
