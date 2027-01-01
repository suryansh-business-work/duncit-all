import { useEffect, useState } from 'react';
import {
  LOYALTY_TEASER_MS,
  formatMoney,
  loyaltyTeaserSlides,
  smallestGiftAmount,
} from '@duncit/utils';

import { useReduceMotion } from '@/hooks/useReduceMotion';
import { useTranslation } from '@/hooks/useTranslation';
import { useLoyaltyTeaserStore } from '@/stores/loyalty-teaser.store';

export interface LoyaltyTeaserLine {
  face: 'coins' | 'friend' | 'gift';
  text: string;
  highlight: string;
}

/**
 * The line the closed Loyalty card is on. It moves on every few seconds until
 * the card has been opened once (`rest`); with reduced motion it never moves.
 * mWeb twin: profile-drawer/loyalty/useLoyaltyTeaser.
 */
export function useLoyaltyTeaser(items: readonly string[]) {
  const { t } = useTranslation();
  const still = useReduceMotion();
  const data = useLoyaltyTeaserStore((s) => s.data);
  const fetch = useLoyaltyTeaserStore((s) => s.fetch);
  const [step, setStep] = useState(0);
  const [rested, setRested] = useState(false);

  useEffect(() => {
    fetch();
  }, [fetch]);

  const store = data?.giftCardStorefront;
  const amount = smallestGiftAmount(store?.settings);
  const slides = loyaltyTeaserSlides({
    items,
    coins: data?.myReferral.coins_per_referral,
    giftAmount: amount === null ? null : formatMoney(amount, { symbol: store?.currency_symbol }),
  });

  const moving = !still && !rested && slides.length > 1;
  useEffect(() => {
    if (!moving) return undefined;
    const timer = setInterval(() => setStep((value) => value + 1), LOYALTY_TEASER_MS);
    return () => clearInterval(timer);
  }, [moving]);

  const index = moving ? step % slides.length : 0;
  const slide = slides[index];
  const line: LoyaltyTeaserLine | null = slide
    ? { face: slide.face, text: t(slide.textKey, { vars: slide.vars }), highlight: slide.highlight }
    : null;

  return { line, moving, rest: () => setRested(true) };
}
