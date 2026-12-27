import type { CommTranslate } from './comm-preference';

/** The Duncit Coin rules in words. At checkout only the ones that change this bill; the coin page has them all. */
export function coinTerms(t: CommTranslate, place: 'checkout' | 'coinPage'): string[] {
  const bill = [t('mweb.coin.terms.roundUp'), t('mweb.coin.terms.refund')];
  if (place === 'checkout') return bill;
  return [t('mweb.coin.terms.owner'), t('mweb.coin.terms.use'), t('mweb.coin.terms.expiry'), ...bill];
}
