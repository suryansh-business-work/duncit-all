import { formatMoney, type CampaignWords } from '@duncit/utils';

import { displayDateTime } from '@/features/reminders/reminderTime';
import { useTranslation } from '@/hooks/useTranslation';

/** How the app writes a campaign: its language, the platform's dates and the money it is in. */
export function useCampaignWords(currency?: string): CampaignWords {
  const { t } = useTranslation();
  return {
    t,
    dateTime: displayDateTime,
    money: (amount) => formatMoney(amount, { symbol: currency, decimals: 2 }),
  };
}
