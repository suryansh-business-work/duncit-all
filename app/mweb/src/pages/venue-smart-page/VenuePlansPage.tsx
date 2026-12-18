import { logs } from '@duncit/logs';
import { VenuePlans } from '@duncit/venue-smart/plans';
import { useTranslation } from '../../i18n/useTranslation';
import SmartFrame from './SmartFrame';

/** /venues/plans: the picked venue's plan, how to pay for the next one, its payments and its POS link (@duncit/venue-smart/plans). */
export default function VenuePlansPage() {
  const { t } = useTranslation();
  return (
    <SmartFrame option="plans" info={t('studioMenu.info.venuePlans')}>
      {(venueId) => <VenuePlans venueId={venueId} posOrigin={globalThis.location.origin} logger={logs.mWeb} />}
    </SmartFrame>
  );
}
