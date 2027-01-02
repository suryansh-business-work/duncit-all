import { useEffect, useState } from 'react';
import { useQuery } from '@apollo/client/react';
import { useMediaQuery } from '@mui/material';
import { LOYALTY_TEASER_MS, formatMoney, loyaltyTeaserSlides, smallestGiftAmount, type LoyaltyTeaserFace } from '@duncit/utils';
import { logs } from '@duncit/logs';
import { useTranslation } from '../../../../i18n/useTranslation';
import { LOYALTY_TEASER, type LoyaltyTeaserData } from './queries';

export interface LoyaltyTeaserLine {
  face: LoyaltyTeaserFace;
  text: string;
  highlight: string;
}

/**
 * The line the closed Loyalty card is on. It moves on every few seconds until
 * the card has been opened once (`rest`); with reduced motion it never moves.
 * Native twin: Sidebar/loyalty/useLoyaltyTeaser.
 */
export function useLoyaltyTeaser(items: readonly string[]) {
  const { t } = useTranslation();
  const still = useMediaQuery('(prefers-reduced-motion: reduce)');
  const { data, error } = useQuery<LoyaltyTeaserData>(LOYALTY_TEASER);
  const [step, setStep] = useState(0);
  const [rested, setRested] = useState(false);

  useEffect(() => {
    // The card then keeps its ordinary line, so only the log says why.
    if (error) logs.mWeb.error('loyalty-teaser', 'fetch', { error });
  }, [error]);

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
