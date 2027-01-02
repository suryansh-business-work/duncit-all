/**
 * Place charges: what a venue bills at its own door (entry, table, cover…),
 * listed on a pod by its host. The member pays them straight to the venue —
 * they are never part of a Duncit payment — so both apps ask the member to
 * accept them before Join / Book, and let them flag charges that look wrong.
 */

export interface PodPlaceCharge {
  label: string;
  amount: number;
  note?: string | null;
  /** True: every guest pays it. False: paid only if used. Null or missing: the
   * host has not said, so the apps claim neither. */
  is_mandatory?: boolean | null;
}

/** The copy key behind a charge's tag; null when the host has not said. */
export function placeChargeTagKey(charge: Pick<PodPlaceCharge, 'is_mandatory'>): string | null {
  if (charge.is_mandatory == null) return null;
  return charge.is_mandatory ? 'mweb.podDetails.chargeMandatory' : 'mweb.podDetails.chargeOptional';
}

/** A charge row as a host starts it: paid by every guest, the cautious reading,
 * so a guest is never told less than they may have to pay. */
export const newPlaceCharge = () => ({ label: '', amount: 0, note: '', is_mandatory: true });

/** Which "who pays" choice is picked; '' while an older charge has not been asked yet. */
export function placeChargePayer(charge: Pick<PodPlaceCharge, 'is_mandatory'>): '' | 'everyone' | 'ifUsed' {
  if (charge.is_mandatory == null) return '';
  return charge.is_mandatory ? 'everyone' : 'ifUsed';
}

export interface PodPriceText {
  /** The ticket as the surface already writes it: "Free" or "₹299". */
  price: string;
  isFree: boolean;
  /** `Pod.mandatory_charges_total`: what every guest pays at the venue. */
  mandatoryCharges?: number | null;
  money: (amount: number) => string;
  t: (key: string, options: { vars: Record<string, string> }) => string;
}

/**
 * The price a guest reads on a card, the pod page and the booking bar. A charge
 * every guest must pay at the venue is part of what the pod costs, so it is said
 * beside the ticket, and a pod that has one never reads plain "Free".
 */
export function podPriceText({ price, isFree, mandatoryCharges, money, t }: PodPriceText): string {
  const due = Number(mandatoryCharges) || 0;
  if (due <= 0) return price;
  const amount = money(due);
  return isFree
    ? t('mweb.podDetails.payAtVenue', { vars: { amount } })
    : t('mweb.podDetails.pricePlusAtVenue', { vars: { price, amount } });
}

/**
 * A price line as the booking bar stacks it: the ticket, then the venue part on
 * its own line, so a narrow phone never breaks the figure mid-phrase. The two
 * joined are the line unchanged.
 */
export function priceLineParts(line: string, price: string): [string, string] {
  return line.startsWith(price) ? [price, line.slice(price.length)] : [line, ''];
}

/** What the listed charges add up to; a missing or non-numeric amount counts as 0. */
export function placeChargesTotal(charges: readonly PodPlaceCharge[] | null | undefined): number {
  return (charges ?? []).reduce((sum, charge) => sum + (Number(charge.amount) || 0), 0);
}

export interface PlaceChargesTicketContext {
  podId: string;
  podTitle: string;
  charges: readonly PodPlaceCharge[];
  /** The admin's currency symbol, as the member saw the amounts. */
  currencySymbol: string;
}

/**
 * The support ticket one tap on "Report to support" opens. Written here rather
 * than in each app so an agent reads the same facts whichever app the member
 * was on: the pod, and every charge exactly as it was shown to them.
 */
export function placeChargesTicketDraft(context: PlaceChargesTicketContext): {
  subject: string;
  body_text: string;
  category: 'BOOKING';
  pod_id: string;
  pod_title: string;
} {
  const money = (amount: number) => `${context.currencySymbol}${amount}`;
  // "- Entry: ₹200 (Includes one drink)" — a blank note adds nothing.
  const rows = context.charges.map((charge) => {
    const note = charge.note?.trim();
    return [`- ${charge.label}:`, money(Number(charge.amount) || 0), note ? `(${note})` : '']
      .filter(Boolean)
      .join(' ');
  });
  const lines = [
    'A member flagged the place charges on this pod as wrong or not relevant, from the confirmation shown before joining.',
    '',
    `Pod: ${context.podTitle}`,
    `Pod id: ${context.podId}`,
    '',
    'Place charges shown to the member (payable directly at the venue):',
    ...rows,
    `Total: ${money(placeChargesTotal(context.charges))}`,
    '',
    'Raised in one tap from the place charges confirmation.',
  ];
  return {
    subject: `Place charges look wrong — ${context.podTitle}`,
    body_text: lines.join('\n'),
    category: 'BOOKING',
    pod_id: context.podId,
    pod_title: context.podTitle,
  };
}
