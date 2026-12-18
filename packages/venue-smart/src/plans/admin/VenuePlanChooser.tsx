import { useQuery } from '@apollo/client/react';
import { fireAndForget, type LevelFns } from '@duncit/logs';
import PlanState from '../PlanState';
import { VENUE_PLAN_STATUS } from '../plans.documents';
import PlanPaymentCard from './PlanPaymentCard';

interface Props {
  venueId: string;
  /** Platform admins and the onboarding manager may record money. */
  canRecord: boolean;
  logger: LevelFns;
}

/** The plan choice on its own, for the review of a venue that is being onboarded: the plan, whether its money is in, and recording it. */
export default function VenuePlanChooser({ venueId, canRecord, logger }: Readonly<Props>) {
  const { data, error, refetch } = useQuery(VENUE_PLAN_STATUS, { variables: { venue_id: venueId }, fetchPolicy: 'cache-and-network' });
  const status = data?.venuePlanStatus;
  const reload = () => fireAndForget(refetch(), logger, 'venue-plan', 'reload');
  return (
    <PlanState loading={!status} error={status ? undefined : error} failedKey="venuePlans.status.loadFailed" onRetry={reload} testId="venue-plan-chooser">
      {status ? <PlanPaymentCard key={`${status.plan}-${status.requested_plan}`} status={status} canRecord={canRecord} logger={logger} onChanged={reload} /> : null}
    </PlanState>
  );
}
