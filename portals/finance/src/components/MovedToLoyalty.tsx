import { MovedToConsole } from '@duncit/shell';
import { useTranslation } from '@duncit/app-settings';
import { urlConfigs } from '../config/url-configs';

/**
 * Duncit Coin, gift cards and referrals moved to the Loyalty console; an old
 * Finance bookmark is sent on to the same screen there.
 */
export default function MovedToLoyalty({ to }: Readonly<{ to: string }>) {
  const { t } = useTranslation();
  return (
    <MovedToConsole
      origin={urlConfigs.loyaltyUrl}
      to={to}
      notice={t('finance.common.movedToLoyalty')}
      linkLabel={t('finance.common.openLoyalty')}
    />
  );
}
