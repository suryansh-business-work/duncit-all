import { useQuery } from '@apollo/client/react';
import { Box } from '@mui/material';
import { STUDIO_OPTION_LIST } from '@duncit/utils';
import { FOOD_OWNER_VENUES } from '@duncit/venue-food';
import { VenueRentalDesk, type RentalDetailLinks } from '@duncit/venue-rentals';
import { STUDIO_OPTION_ICON } from '../../components/app-header/profile-drawer/studioOptionIcons';
import { profileIcon } from '../../components/app-header/profile-drawer/profileIcons';
import { useSelectedVenue } from '../../hooks/useSelectedVenue';
import { useTranslation } from '../../i18n/useTranslation';
import { RISE_CHILDREN_SX } from '../../components/motion/riseChildren';
import VenuePageFrame from '../venue-manage-page/VenuePageFrame';

/** On mWeb a rental's pod page is this site's own: an empty origin links relative. */
const RENTAL_LINKS: RentalDetailLinks = { mwebUrl: '' };

/**
 * Venue Options → Rented Items for the selected venue: its numbers, its items
 * and its bookings to mark back — the same desk the Partners console and the
 * Venues console mount (@duncit/venue-rentals).
 */
export default function VenueRentedItemsPage() {
  const { t } = useTranslation();
  const { data, loading, error } = useQuery(FOOD_OWNER_VENUES, { fetchPolicy: 'cache-and-network' });
  const venues = data?.myVenues ?? [];
  const { venue, selectVenue } = useSelectedVenue(venues);
  const option = STUDIO_OPTION_LIST.VENUE.find((item) => item.key === 'rented-items');

  return (
    <VenuePageFrame
      icon={option ? profileIcon(STUDIO_OPTION_ICON[option.icon]) : null}
      title={option ? t(option.labelKey) : ''}
      venues={venues}
      venue={venue}
      onSelect={selectVenue}
      loading={loading && !data}
      error={error}
      noVenuesMessage={t('mweb.studioOptions.noVenuesYet')}
      info={t('studioMenu.info.rentedItems')}
    >
      {venue && (
        <Box key={venue.id} sx={{ '& [role="tabpanel"]': RISE_CHILDREN_SX }} data-testid="venue-rented-items">
          <VenueRentalDesk venueId={venue.id} surface="mweb" mode="owner" uploadSurface="MWEB" links={RENTAL_LINKS} />
        </Box>
      )}
    </VenuePageFrame>
  );
}
