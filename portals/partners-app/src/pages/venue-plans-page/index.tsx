import { logs } from '@duncit/logs';
import { useTranslation } from '@duncit/shell';
import { VenuePlans } from '@duncit/venue-smart/plans';
import SmartFrame from '../venue-smart-common/SmartFrame';

/** /venues/plans: the picked venue's plan, how to pay for the next one, its payments and its POS link (@duncit/venue-smart/plans). */
export default function VenuePlansPage() {
  const { t } = useTranslation();
  return (
    <SmartFrame title={t('mweb.studioOptions.venuePlans')} hint={t('mweb.studioOptions.venuePlansHint')} testId="venue-plans">
      {(venueId) => <VenuePlans venueId={venueId} posOrigin={globalThis.location.origin} logger={logs.portal['partners-app']} />}
    </SmartFrame>
  );
}
