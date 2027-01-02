/**
 * The words and small rules of the checkout's summary rows, shared by mWeb and
 * the native app so the two never read differently.
 */

type Translate = (key: string, options?: { vars?: Record<string, string | number> }) => string;

/** The contact as the checkout shows it. */
export interface CheckoutContactSummary {
  name: string;
  email: string;
  phone: string;
}

/** The form values the billing and GST rows are written from. */
export interface CheckoutDetailValues {
  same_as_main?: boolean;
  line1?: string;
  city?: string;
  pincode?: string;
  delivery_phone?: string;
  has_gstin?: boolean;
  gstin?: string;
}

export interface CheckoutDetailFlags {
  contactLoading: boolean;
  /** A courier will ring: the delivery number belongs on the contact row. */
  deliveryPhone: boolean;
}

/** One line per detail row, saying what will be sent with the payment. */
export function checkoutDetailLines(
  contact: CheckoutContactSummary,
  values: CheckoutDetailValues,
  { contactLoading, deliveryPhone }: CheckoutDetailFlags,
  t: Translate,
) {
  const courierPhone = deliveryPhone ? values.delivery_phone : '';
  const address = [values.line1, values.city, values.pincode].filter(Boolean).join(', ');
  return {
    // Nothing until the account has loaded, so the row never shows half a buyer.
    contact: contactLoading
      ? undefined
      : [contact.name, contact.email, contact.phone, courierPhone].filter(Boolean).join(' · '),
    billing: values.same_as_main ? t('mweb.checkout.sameAsMain') : address,
    gst: (values.has_gstin && values.gstin) || t('mweb.checkout.hasGstin'),
  };
}

/**
 * The "Price details" row: its labels and the subtitle naming what is inside.
 * Null when there is nothing to open, because the ticket line is the whole bill.
 */
export function priceDetailLines(
  discounts: readonly { label: string }[],
  gstPct: number,
  roundOff: number,
  t: Translate,
) {
  // No GST is charged while Duncit is not GST-registered: no tax rows at all.
  const taxed = gstPct > 0;
  if (!taxed && discounts.length === 0 && roundOff <= 0) return null;
  const subtotalLabel = t('mweb.checkout.subtotalExclGst');
  const gstLabel = t('mweb.checkout.gst', { vars: { pct: gstPct } });
  const roundOffLabel = t('mweb.checkout.roundOff');
  const inside = [
    taxed && subtotalLabel,
    ...discounts.map((discount) => discount.label),
    taxed && gstLabel,
    roundOff > 0 && roundOffLabel,
  ]
    .filter(Boolean)
    .join(', ');
  return { taxed, subtotalLabel, gstLabel, roundOffLabel, inside };
}

/** Hands the selected saved address to the form once each time it changes. */
export function handOverPickedAddress<T extends { id: string }>(
  selected: T | null | undefined,
  handed: { current: string },
  onPick: (address: T) => void,
) {
  if (!selected || handed.current === selected.id) return;
  handed.current = selected.id;
  onPick(selected);
}
