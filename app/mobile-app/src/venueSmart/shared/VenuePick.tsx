import { createContext, useContext, type ComponentType } from 'react';
import { YStack } from 'tamagui';
import { spacing } from '@duncit/auth-tokens';
import type { SwitchableVenue } from '@duncit/utils';

import { SelectedVenueBar } from '@/components/studio-options/SelectedVenueBar';

/**
 * Whether this screen shows which venue it is about, with the switcher. The
 * Duncit app's Venue Smart screens do (withVenuePick), like the food desk.
 * Venue Studio picks the venue once, at the top of its tabs, and a paired
 * venue device has only its own venue, so there it stays false.
 */
const VenuePickContext = createContext(false);

/** A Venue Smart screen that opens on its venue pick, the Duncit app's way of registering it. */
export function withVenuePick(Screen: ComponentType): ComponentType {
  function VenuePickScreen() {
    return (
      <VenuePickContext.Provider value>
        <Screen />
      </VenuePickContext.Provider>
    );
  }
  VenuePickScreen.displayName = `withVenuePick(${Screen.displayName ?? Screen.name})`;
  return VenuePickScreen;
}

export interface VenuePickBarProps {
  venues: readonly SwitchableVenue[];
  venue: SwitchableVenue | null;
  onSelect: (venueId: string) => void;
  /** The screen's own side gutter, for a page whose content is not padded already. */
  inset?: boolean;
}

/**
 * The picked venue (several venues get the switcher; the pick is remembered for
 * every venue screen) above the screen's content, from the venue list the
 * screen already loaded. Loading, a failed load and "no venue yet" are the
 * screen's own states, so it draws nothing until a venue is picked.
 */
export function VenuePickBar({
  venues,
  venue,
  onSelect,
  inset = false,
}: Readonly<VenuePickBarProps>) {
  const shown = useContext(VenuePickContext);
  if (!shown || !venue) return null;
  return (
    <YStack
      testID="venue-smart-venue-pick"
      paddingHorizontal={inset ? spacing.screen : 0}
      paddingTop={inset ? 12 : 0}
    >
      <SelectedVenueBar
        venues={venues}
        venue={venue}
        onSelect={onSelect}
        isLoading={false}
        error={null}
      />
    </YStack>
  );
}
