import { Suspense, lazy } from 'react';
import { Loader } from '@duncit/ui';

/** The one page that carries Remotion, so it is fetched when a video is opened and not by everybody who signs in. */
const StudioPage = lazy(() => import('./StudioPage'));

export default function VideoEditorPage() {
  return (
    <Suspense fallback={<Loader variant="page" />}>
      <StudioPage />
    </Suspense>
  );
}
