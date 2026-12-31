import { DashboardTab } from '@/studio/screens/DashboardTab';
import { StudioTabScreen } from '@studio/components/StudioTabScreen';
import { GigDashboardBody } from '@studio/dashboard/GigDashboardBody';
import { currentStudio } from '@studio/variant/currentStudio';

/** A studio app's home: the shared studio dashboard (Gig Jobs: its ways in). */
export function DashboardScreen() {
  const studio = currentStudio();
  return (
    <StudioTabScreen testID="studio-dashboard-screen">
      <DashboardTab studio={studio}>
        <GigDashboardBody studio={studio} />
      </DashboardTab>
    </StudioTabScreen>
  );
}
