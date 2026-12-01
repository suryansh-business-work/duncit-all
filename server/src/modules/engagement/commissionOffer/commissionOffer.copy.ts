/**
 * What an offer says in a message. Plain words a host or a venue owner reads in
 * their inbox — the screens build their own localized text from the fields.
 */
import { FREE_DISCOUNT_PCT, type BeneficiaryKind, type CommissionComponent } from './commissionOffer.rules';

/** Each Duncit line, as a message names it. */
const LINE_NAME: Record<CommissionComponent, string> = {
  PLATFORM_FEE: 'platform fee',
  HOST_COMMISSION: 'host commission',
  VENUE_COMMISSION: 'venue commission',
  CLUB_ADMIN: 'club admin cut',
};

/** "a, b and c". */
function listOf(items: readonly string[]): string {
  if (items.length < 2) return items.join('');
  return `${items.slice(0, -1).join(', ')} and ${items.at(-1)}`;
}

/** "No Duncit platform fee, host commission and club admin cut" / "50% off Duncit's host commission". */
export function benefitText(offer: { discount_pct: number; components: readonly CommissionComponent[] }): string {
  const lines = listOf(offer.components.map((component) => LINE_NAME[component]));
  return offer.discount_pct >= FREE_DISCOUNT_PCT ? `No Duncit ${lines}` : `${offer.discount_pct}% off Duncit's ${lines}`;
}

/** "your next pod" / "your next 5 pods", as a host reads it; "the next … at your venue" for a venue. */
export function podsText(pods: number, kind: BeneficiaryKind): string {
  const count = pods === 1 ? 'pod' : `${pods} pods`;
  return kind === 'HOST' ? `your next ${count}` : `the next ${count} at your venue`;
}
