import { Stack } from '@mui/material';
import { fireAndForget, type LevelFns } from '@duncit/logs';
import PlanPayments from '../PlanPayments';
import PlanState from '../PlanState';
import PlanStatusCard from '../PlanStatusCard';
import PosLinkCard from '../PosLinkCard';
import { useVenuePlan } from '../useVenuePlan';
import PlanPaymentCard from './PlanPaymentCard';
import PlanUsageCard from './PlanUsageCard';

export interface AdminVenuePlanProps {
  venueId: string;
  /** The Partners console's address, where the venue's own POS link opens. */
  posOrigin: string;
  /** Platform admins and the onboarding manager may record money. */
  canRecord: boolean;
  logger: LevelFns;
}

/**
 * Staff view of one venue's plan, in the Venues and Onboarding portals: the
 * plan that is on, its payment, the POS link to hand over, every payment, and
 * how much the venue uses with what its AI cost.
 */
export default function AdminVenuePlan({ venueId, posOrigin, canRecord, logger }: Readonly<AdminVenuePlanProps>) {
  const view = useVenuePlan(venueId);
  const { status } = view;
  const reload = () => fireAndForget(view.refetch(), logger, 'venue-plan', 'reload');
  return (
    <PlanState loading={view.loading} error={view.error} failedKey="venuePlans.status.loadFailed" onRetry={reload} testId="admin-venue-plan">
      {status ? (
        <Stack spacing={2.5} data-testid="admin-venue-plan">
          <PlanStatusCard status={status} />
          <PlanPaymentCard key={`${status.plan}-${status.requested_plan}`} status={status} canRecord={canRecord} logger={logger} onChanged={reload} />
          <PosLinkCard venueId={venueId} origin={posOrigin} features={status.features} />
          <PlanPayments payments={view.payments} />
          <PlanUsageCard venueId={venueId} logger={logger} />
        </Stack>
      ) : null}
    </PlanState>
  );
}
