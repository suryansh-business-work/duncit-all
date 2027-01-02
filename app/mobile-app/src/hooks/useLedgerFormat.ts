import type { LedgerFormat } from '@duncit/utils';

import { useTranslation } from '@/hooks/useTranslation';
import { formatDateTime } from '@/utils/date-format';

/** The wallet's words, money and date-time, in the app's language and admin
 * format — twin of mWeb's useLedgerFormat (rule 27). */
export function useLedgerFormat(symbol: string): LedgerFormat {
  const { t } = useTranslation();
  return { t, money: (value) => `${symbol}${value.toFixed(2)}`, dateTime: formatDateTime };
}
