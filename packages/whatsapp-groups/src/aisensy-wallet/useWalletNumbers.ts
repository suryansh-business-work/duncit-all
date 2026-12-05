import { useMemo } from 'react';
import { EM_DASH } from '@duncit/table';
import { formatMoney } from '@duncit/utils';
import { useTranslation } from './i18n';

/** The figures the wallet and the bills are shown in: counts and shares in the reader's language, money in the saved symbol. */
export function useWalletNumbers(symbol: string) {
  const { locale } = useTranslation();
  return useMemo(
    () => ({
      count: (value: number) => value.toLocaleString(locale),
      percent: (rate: number | null) => (rate === null ? EM_DASH : `${(rate * 100).toLocaleString(locale, { maximumFractionDigits: 1 })}%`),
      /** An amount, to the paisa. */
      amount: (value: number) => (value < 0 ? `-${formatMoney(-value, { symbol, decimals: 2 })}` : formatMoney(value, { symbol, decimals: 2 })),
      /** A price per message: as many decimals as it has, up to four. */
      price: (value: number) => `${symbol}${value.toLocaleString(locale, { minimumFractionDigits: 2, maximumFractionDigits: 4 })}`,
    }),
    [locale, symbol],
  );
}

export type WalletNumbers = ReturnType<typeof useWalletNumbers>;
