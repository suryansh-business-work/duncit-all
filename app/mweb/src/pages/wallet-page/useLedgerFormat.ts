import type { LedgerFormat } from '@duncit/utils';
import { useTranslation } from '../../i18n/useTranslation';
import { formatDateTime } from '../../utils/dateFormat';

/** The wallet's words, money and date-time, in mWeb's language and admin format. */
export function useLedgerFormat(currency: string): LedgerFormat {
  const { t } = useTranslation();
  return { t, money: (value) => `${currency}${value.toFixed(2)}`, dateTime: formatDateTime };
}
