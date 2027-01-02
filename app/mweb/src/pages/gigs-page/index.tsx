import { GigBoard } from '@duncit/gig-jobs';
import { GIG_STUDIO_APP, type StudioAppTarget } from '@duncit/utils';
import StudioAppCard from '../../components/StudioAppCard';
import GigsShell from './GigsShell';

/** Gig Jobs advertises the Gig Jobs app. */
const GIG_APP_TARGET: StudioAppTarget = { studio: GIG_STUDIO_APP };

/** /gigs — the Gig Jobs board (sidebar: Gig Jobs), ending with the Gig Jobs app's card. */
export default function GigsPage() {
  return (
    <GigsShell testId="gigs-page" backTo="/">
      <GigBoard />
      <StudioAppCard target={GIG_APP_TARGET} />
    </GigsShell>
  );
}
