import { useMe } from '@/hooks/useMe';
import { useStudioEmailGate } from '@/hooks/useStudioEmailGate';
import { StudioEmailGateNotice } from '@/components/studio-options/StudioEmailGateNotice';
import { StudioOptionsList } from '@/components/studio-options/StudioOptionsList';
import { StudioSearchField } from '@/components/studio-options/StudioSearchField';
import { VenueTabScreen } from '@venue/components/VenueTabScreen';
import { useVenueStudioMenu } from '@venue/studio/useVenueStudioMenu';

/**
 * Every venue option, grouped and searchable exactly as on the Duncit app's
 * Venue Options screen and the Partner console's sidebar — the same rows, the
 * same red counts, the same Help, Gig Jobs and Earn sections, the same
 * "verify your email first" lock — without the switch to other studios.
 */
export function StudioScreen() {
  const menu = useVenueStudioMenu();
  const emailGate = useStudioEmailGate();
  const locked = !!useMe().data?.me && emailGate.blocks('VENUE');

  return (
    <VenueTabScreen testID="venue-studio-screen">
      {locked ? (
        <StudioEmailGateNotice onVerify={emailGate.verifyEmail} />
      ) : (
        <>
          <StudioSearchField value={menu.query} onChange={menu.setQuery} />
          <StudioOptionsList
            mode="VENUE"
            sections={menu.sections}
            results={menu.results}
            searching={menu.searching}
            query={menu.query}
            countFor={menu.countFor}
            recentShown={menu.recentShown}
            onToggleRecent={menu.toggleRecent}
            onOpen={menu.open}
          />
        </>
      )}
    </VenueTabScreen>
  );
}
