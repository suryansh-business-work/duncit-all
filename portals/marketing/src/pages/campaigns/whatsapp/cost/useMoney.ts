import { useMemo } from 'react';
import { useTranslation } from '@duncit/app-settings';
import { useCampaignNumbers } from '../../rates';
import { pricePerMessage } from '../whatsapp-copy';

/** Money in the symbol of the price list: an amount to the paisa, a price per message as fine as it is. */
export function useMoney(symbol: string) {
  const { locale } = useTranslation();
  const numbers = useCampaignNumbers();
  return useMemo(
    () => ({
      amount: (value: number) => (value < 0 ? `-${numbers.money(-value, symbol)}` : numbers.money(value, symbol)),
      price: (value: number) => pricePerMessage(value, symbol, locale),
    }),
    [locale, numbers, symbol],
  );
}

export type Money = ReturnType<typeof useMoney>;
