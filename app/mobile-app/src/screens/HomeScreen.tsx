import { TabScreen } from '@/components/TabScreen';
import { CityLaunchView } from '@/components/city-launch';
import { HomeFeed } from '@/components/home/HomeFeed';
import { LiveRolesDock } from '@/components/live-roles';
import { useBottomInset } from '@/hooks/useBottomNavSpace';
import { useComingSoonCity } from '@/hooks/useComingSoonCity';
import { useLocations } from '@/hooks/useLocations';
import { useLiveBarStore } from '@/stores/live-bar.store';

/** Authenticated home — the shared tab scaffold (gradient + header) above the
 * live pod feed, or above the launch waitlist when the chosen city is not live
 * yet (no bottom nav there, so only the system inset is reserved). Whatever is
 * live for the member sits in a bar at its foot. RN counterpart of mWeb's HomePage. */
export function HomeScreen() {
  const { selectedId } = useLocations();
  const comingSoon = useComingSoonCity();
  const bottomInset = useBottomInset();
  const liveBar = useLiveBarStore((s) => s.height);
  const waitlist = !!selectedId && comingSoon;

  return (
    <TabScreen testID="home-screen">
      {waitlist ? (
        <CityLaunchView locationId={selectedId} bottomSpace={bottomInset + liveBar} />
      ) : (
        <HomeFeed />
      )}
      <LiveRolesDock navShown={!waitlist} />
    </TabScreen>
  );
}
