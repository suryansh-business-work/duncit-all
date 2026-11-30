import { MovedToConsole } from '@duncit/shell';
import { useTranslation } from '@duncit/app-settings';
import { urlConfigs } from '../config/url-configs';

/** Coupons are Loyalty's: an old bookmark opens the same coupon there. */
export function MovedToLoyalty() {
  const { t } = useTranslation();
  return (
    <MovedToConsole
      origin={urlConfigs.loyaltyUrl}
      notice={t('marketing.common.movedToLoyalty')}
      linkLabel={t('marketing.common.openLoyalty')}
    />
  );
}

/** Mail Preferences are Communications': an old bookmark is sent on to the page there. */
export function MovedToCommunications({ to }: Readonly<{ to: string }>) {
  const { t } = useTranslation();
  return (
    <MovedToConsole
      origin={urlConfigs.communicationsUrl}
      to={to}
      notice={t('marketing.common.movedToCommunications')}
      linkLabel={t('marketing.common.openCommunications')}
    />
  );
}
