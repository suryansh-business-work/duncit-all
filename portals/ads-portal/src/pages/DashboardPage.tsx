import { WelcomeDashboard } from '@duncit/shell';
import { appConfig } from '../config/app-config';
import AdsOverview from './dashboard';

/** The shared dashboard, with the live ads overview as its body. */
export default function DashboardPage() {
  return (
    <WelcomeDashboard dashboardId="ads.overview" name={appConfig.name}>
      <AdsOverview />
    </WelcomeDashboard>
  );
}
