/**
 * What the menu's Loyalty card cycles through while it is closed — shared by
 * mWeb and the native app (rule 27). Every number comes from the server: the
 * referral coins from the referral settings, the gift amount from Gift Card
 * Settings. A line whose number is missing is left out.
 */

/** How long one line stays up. */
export const LOYALTY_TEASER_MS = 2400;

export type LoyaltyTeaserFace = 'coins' | 'friend' | 'gift';

/** Each face's colour per colour mode (`ink`) and the ground of its tile (`tint`). */
export const LOYALTY_TEASER_COLORS: Record<LoyaltyTeaserFace, { light: string; dark: string; tint: string }> = {
  coins: { light: '#8C6D1F', dark: '#E8C766', tint: 'rgba(212,175,55,0.24)' },
  friend: { light: '#0F766E', dark: '#5EEAD4', tint: 'rgba(45,212,191,0.22)' },
  gift: { light: '#BE185D', dark: '#FF9FD0', tint: 'rgba(236,72,153,0.20)' },
};

export interface LoyaltyTeaserSlide {
  face: LoyaltyTeaserFace;
  textKey: string;
  vars: Record<string, string | number>;
  /** The part of the sentence drawn in the face's colour. */
  highlight: string;
}

/** The cheapest gift card on sale: the smallest preset amount, else the minimum. */
export function smallestGiftAmount(
  settings?: { denominations?: readonly number[] | null; min_amount?: number | null } | null,
): number | null {
  const presets = (settings?.denominations ?? []).filter((amount) => amount > 0);
  const amount = presets.length > 0 ? Math.min(...presets) : Number(settings?.min_amount ?? 0);
  return amount > 0 ? amount : null;
}

/** The lines for a member's Loyalty card; `items` are the rows their card actually lists. */
export function loyaltyTeaserSlides({
  items,
  coins,
  giftAmount,
}: Readonly<{
  items: readonly string[];
  /** Coins each side of a referral earns. */
  coins?: number | null;
  /** The cheapest gift card, already written with its currency. */
  giftAmount?: string | null;
}>): LoyaltyTeaserSlide[] {
  const slides: LoyaltyTeaserSlide[] = [];
  if (items.includes('referral') && coins) {
    slides.push(
      { face: 'coins', textKey: 'mweb.sidebar.loyaltyRefer', vars: { coins }, highlight: String(coins) },
      { face: 'friend', textKey: 'mweb.sidebar.loyaltyFriend', vars: { coins }, highlight: String(coins) },
    );
  }
  if (items.includes('gift-cards-buy') && giftAmount) {
    slides.push({
      face: 'gift',
      textKey: 'mweb.sidebar.loyaltyGift',
      vars: { amount: giftAmount },
      highlight: giftAmount,
    });
  }
  return slides;
}

/** A sentence cut around the part to colour; all of it comes first when the part is not in it. */
export function splitAround(text: string, part: string): [string, string, string] {
  const at = part ? text.indexOf(part) : -1;
  if (at < 0) return [text, '', ''];
  return [text.slice(0, at), part, text.slice(at + part.length)];
}
