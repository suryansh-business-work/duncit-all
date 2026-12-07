import { Fragment } from 'react';
import { useQuery } from '@apollo/client/react';
import { Alert, Stack } from '@mui/material';
import { FOOD_OWNER_VENUES } from '@duncit/venue-food';
import { VenueRentalDesk, type RentalDetailLinks } from '@duncit/venue-rentals';
import { parseApiError } from '@duncit/utils';
import { useTranslation } from '@duncit/shell';
import StudioPageHeader from '../../components/studio/StudioPageHeader';
import VenueStudioBody from '../../components/venue/VenueStudioBody';
import { urlConfigs } from '../../config/url-configs';

/** A rental's pod opens on mWeb. A venue sees no guest profile link: that view is Finance's. */
const RENTAL_LINKS: RentalDetailLinks = {
  // Read when a link is built, after boot has loaded the Tech portal's product domains.
  get mwebUrl() {
    return urlConfigs.mwebUrl;
  },
};

/**
 * Rented Items — what the selected venue rents out with a pod booking, its
 * numbers and its bookings to mark back. The desk is @duncit/venue-rentals',
 * the same one mWeb and the Venues console mount.
 */
export default function VenueRentedItemsPage() {
  const { t } = useTranslation();
  // The owner's venue list (any venue, food or not) — the picker reads only id and name.
  const { data, loading, error } = useQuery(FOOD_OWNER_VENUES, { fetchPolicy: 'cache-and-network' });
  const errorAlert = error ? (
    <Alert severity="error" data-testid="venue-rented-items-error">
      {parseApiError(error)}
    </Alert>
  ) : null;

  return (
    <Stack spacing={2.5} sx={{ width: '100%' }} data-testid="venue-rented-items-page">
      <StudioPageHeader
        title={t('venueRentals.items.pageTitle')}
        hint={t('venueRentals.items.pageHint')}
        info={t('studioMenu.info.rentedItems')}
      />
      <VenueStudioBody venues={data?.myVenues} loading={loading} errorAlert={errorAlert}>
        {(venue) => (
          <Fragment key={venue.id}>
            <VenueRentalDesk venueId={venue.id} surface="partners-app" mode="owner" links={RENTAL_LINKS} />
          </Fragment>
        )}
      </VenueStudioBody>
    </Stack>
  );
}
