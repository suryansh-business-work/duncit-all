import { lazy, Suspense } from 'react';
import { useLocation } from 'react-router';
import { studioOfPath } from '../studio/studioPaths';
import BottomNav from './BottomNav';

// The studios' words and tabs load with the first studio page, not with the app.
const StudioTabBar = lazy(() => import('../studio/StudioTabBar'));

/** The bar at the foot of the app: a studio's own tabs on its pages, the member's places everywhere else. */
export default function AppBottomBar() {
  const mode = studioOfPath(useLocation().pathname);
  if (!mode) return <BottomNav />;
  return (
    <Suspense fallback={<BottomNav />}>
      <StudioTabBar mode={mode} />
    </Suspense>
  );
}
