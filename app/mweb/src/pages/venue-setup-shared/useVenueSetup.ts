import { useMutation, useQuery } from '@apollo/client/react';
import { logs } from '@duncit/logs';
import { UPDATE_VENUE_SETUP, VENUE_SETUP, VENUE_SETUP_CONFIG, type VenueSetupInput } from './queries';

/**
 * One venue as a Venue Options setup page edits it, the catalogue it picks
 * from, and the one save — the twin of the native app's useVenueSetup and the
 * Partner app's useVenueSetupForm. `save` re-reads the venue after the write,
 * so the form starts again from what the server stored; a refused save rejects
 * for the page to word.
 */
export function useVenueSetup(venueId: string) {
  const venueQuery = useQuery(VENUE_SETUP, { variables: { venue_id: venueId }, fetchPolicy: 'cache-and-network' });
  const configQuery = useQuery(VENUE_SETUP_CONFIG);
  const [update] = useMutation(UPDATE_VENUE_SETUP);
  const venue = venueQuery.data?.myVenue ?? null;
  const config = configQuery.data?.venueRegistrationConfig ?? null;

  const save = async (input: VenueSetupInput) => {
    try {
      await update({ variables: { venue_id: venueId, input } });
    } catch (error) {
      logs.mWeb.warn('venueSetup', 'save', { error, venue_id: venueId });
      throw error;
    }
    await venueQuery.refetch();
  };

  const refetch = async () => {
    await Promise.all([venueQuery.refetch(), configQuery.refetch()]);
  };

  return {
    venue,
    config,
    loading: (venueQuery.loading && !venue) || (configQuery.loading && !config),
    error: venueQuery.error ?? configQuery.error ?? null,
    refetch,
    save,
  };
}
