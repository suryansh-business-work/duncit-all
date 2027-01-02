import { YStack } from 'tamagui';

import { LiveRolesDock } from '@/components/live-roles';
import { DashboardTab } from '@/studio/screens/DashboardTab';
import { StudioTabScreen } from '@studio/components/StudioTabScreen';
import { GigDashboardBody } from '@studio/dashboard/GigDashboardBody';
import { currentStudio } from '@studio/variant/currentStudio';
import { useVenueDevice } from '@studio/venueSmart/device/deviceSession.store';

/** A studio app's home: the shared studio dashboard (Gig Jobs: its ways in), with
 * what is live for the signed-in partner above the tabs. */
export function DashboardScreen() {
  const studio = currentStudio();
  // A paired venue device has no account, so nothing is live "for" it.
  const device = useVenueDevice();
  return (
    <YStack flex={1}>
      <StudioTabScreen testID="studio-dashboard-screen">
        <DashboardTab studio={studio}>
          <GigDashboardBody studio={studio} />
        </DashboardTab>
      </StudioTabScreen>
      {device ? null : <LiveRolesDock navShown />}
    </YStack>
  );
}
