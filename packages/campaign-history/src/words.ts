import { useDateFormat } from '@duncit/app-settings';
import { campaignReasonKey, formatMoney, type CampaignSkipReason, type CampaignWords } from '@duncit/utils';
import { useTranslation, type Translate } from './i18n';

/** How this console writes a campaign's facts: its language, the admin's dates and time zone, and the money it is in. */
export function useCampaignWords(currency?: string): CampaignWords & { t: Translate } {
  const { t } = useTranslation();
  const { formatDateTime } = useDateFormat({ timeZoneAware: true });
  return { t, dateTime: formatDateTime, money: (amount) => formatMoney(amount, { symbol: currency, decimals: 2 }) };
}

/** Why somebody was left out, in words; empty when there is no reason. */
export function useSkipReasonText(): (reason: CampaignSkipReason | null | undefined) => string {
  const { t } = useTranslation();
  return (reason) => {
    const key = campaignReasonKey(reason);
    return key ? t(key) : '';
  };
}
