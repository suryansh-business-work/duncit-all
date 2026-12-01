import { WelcomeDashboard } from '@duncit/shell';
import { appConfig } from '../../config/app-config';
import TargetsOverview from './TargetsOverview';

/** The shared dashboard and account card, with where the console's targets stand as its body. */
export default function TargetsDashboardPage() {
  return (
    <WelcomeDashboard
      dashboardId={`${appConfig.key}.overview`}
      name={appConfig.name}
      modules={appConfig.modules}
    >
      <TargetsOverview />
    </WelcomeDashboard>
  );
}
