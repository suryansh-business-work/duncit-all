import { YStack } from 'tamagui';

import { useTranslation } from '@/hooks/useTranslation';

import { LoadStates } from '../devices/LoadStates';
import { VenueSmartPage } from '../devices/VenueSmartPage';
import { PlanFeatures } from './PlanFeatures';
import { PlanStatusCard } from './PlanStatusCard';
import { PosLinkCard } from './PosLinkCard';
import { useVenuePlan } from './useVenuePlan';

function PlansBody({ venueId }: Readonly<{ venueId: string }>) {
  const plan = useVenuePlan(venueId);
  return (
    <LoadStates state={plan} testID="venue-plan">
      {plan.data ? (
        <YStack gap={16}>
          <PlanStatusCard status={plan.data.venuePlanStatus} />
          <PosLinkCard venueId={venueId} features={plan.data.venuePlanStatus.features} />
          <PlanFeatures
            plan={plan.data.venuePlanStatus.plan}
            live={plan.data.venuePlans.flatMap((offer) => offer.live_features)}
          />
        </YStack>
      ) : null}
    </LoadStates>
  );
}

/**
 * Studio → Plans: the plan the picked venue is on, its POS link and every
 * feature with the plan it belongs to. A plan is paid for on the web (Partners
 * console, mWeb) or through Duncit, never here: the app stores allow a plan to
 * be sold inside an app only through their own billing, so no price is shown.
 */
export function VenuePlansScreen() {
  const { t } = useTranslation();
  return (
    <VenueSmartPage title={t('mweb.studioOptions.venuePlans')} testID="venue-plans-screen" on>
      {(venueId) => <PlansBody venueId={venueId} />}
    </VenueSmartPage>
  );
}
