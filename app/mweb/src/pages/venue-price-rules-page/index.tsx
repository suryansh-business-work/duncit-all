import { useQuery } from '@apollo/client/react';
import { Box } from '@mui/material';
import RuleRoundedIcon from '@mui/icons-material/RuleRounded';
import { VenuePricingPartEditor } from '@duncit/availability-calendar';
import { RISE_CHILDREN_SX } from '../../components/motion/riseChildren';
import VenuePageFrame from '../venue-manage-page/VenuePageFrame';
import { MY_VENUES_SWITCHER } from '../venue-manage-page/queries';
import { useTranslation } from '../../i18n/useTranslation';
import { useSelectedVenue } from '../../hooks/useSelectedVenue';

/**
 * Venue Options > Price Rules (/venues/price-rules): weekday surcharges, date
 * overrides and date ranges for the picked venue, at any status. The editor is
 * the one the Partner app's Price Rules page mounts, so the rules, checks and
 * the save (only the rules change) are the same.
 */
export default function VenuePriceRulesPage() {
  const { t } = useTranslation();
  const { data, loading, error } = useQuery(MY_VENUES_SWITCHER, { fetchPolicy: 'cache-and-network' });
  const venues = data?.myVenues ?? [];
  const { venue, selectVenue } = useSelectedVenue(venues);

  return (
    <VenuePageFrame
      icon={<RuleRoundedIcon fontSize="small" />}
      title={t('mweb.studioOptions.priceRules')}
      info={t('studioMenu.info.priceRules')}
      venues={venues}
      venue={venue}
      onSelect={selectVenue}
      loading={loading && !data}
      error={error}
      noVenuesMessage={t('mweb.venueSettingsPage.noVenues')}
    >
      {venue && (
        <Box sx={RISE_CHILDREN_SX} data-testid="venue-price-rules-page">
          <VenuePricingPartEditor key={venue.id} venueId={venue.id} part="rules" />
        </Box>
      )}
    </VenuePageFrame>
  );
}
