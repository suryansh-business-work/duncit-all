import type { ReactNode } from 'react';
import { useQuery } from '@apollo/client/react';
import { Link as RouterLink, useNavigate } from 'react-router';
import { Alert, Box } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { FOOD_OWNER_VENUES } from '@duncit/venue-food';
import { PlanLock } from '@duncit/venue-smart/plans';
import { STUDIO_OPTION_ICON } from '../../components/app-header/profile-drawer/studioOptionIcons';
import { profileIcon } from '../../components/app-header/profile-drawer/profileIcons';
import { useSelectedVenue } from '../../hooks/useSelectedVenue';
import { useTranslation } from '../../i18n/useTranslation';
import VenuePageFrame from '../venue-manage-page/VenuePageFrame';
import PinnedActionPage from '../../components/PinnedActionPage';
import { PLANS_PATH, smartOption, type SmartOptionKey } from './smartOptions';
import { RISE_IN_SX } from '../../components/motion/riseChildren';

interface Props {
  /** The page's Studio catalogue option: its label and icon head the page; `venue-<option>` roots its test ids. */
  option: SmartOptionKey;
  /** What the page is for, behind the ⓘ beside the title — the tool's own hint. */
  info: string;
  /** A counter page's sentence for a venue that serves no food; absent on the floor pages, which need no food. */
  noFoodMessage?: string;
  /** The page's tool for the selected venue. */
  children: (venueId: string) => ReactNode;
}

/**
 * A Venue Smart page on mWeb: the studio header, the venue switcher, then the
 * tool for the picked venue — the Partners console's SmartFrame and
 * VenueFoodToolPage on the phone. A tool the venue's plan does not have names
 * the plan that does. A counter page for a venue that serves no
 * food gets the way to Food Settings instead of the tool.
 */
export default function SmartFrame({ option, info, noFoodMessage, children }: Readonly<Props>) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { data, loading, error } = useQuery(FOOD_OWNER_VENUES, { fetchPolicy: 'cache-and-network' });
  const venues = data?.myVenues ?? [];
  const { venue, selectVenue } = useSelectedVenue(venues);
  const item = smartOption(option);

  return (
    <PinnedActionPage>
      <VenuePageFrame
        icon={profileIcon(STUDIO_OPTION_ICON[item.icon])}
        title={t(item.labelKey)}
        info={info}
        venues={venues}
        venue={venue}
        onSelect={selectVenue}
        loading={loading && !data}
        error={error}
        noVenuesMessage={t('mweb.studioOptions.noVenuesYet')}
      >
        {venue && (venue.offers_food || !noFoodMessage) ? (
          <Box key={venue.id} sx={RISE_IN_SX}>
            <PlanLock venueId={venue.id} flags={item.featureFlags ?? []} onSeePlans={() => navigate(PLANS_PATH)}>
              {children(venue.id)}
            </PlanLock>
          </Box>
        ) : (
          <Alert
            severity="info"
            data-testid={`venue-${option}-no-food`}
            action={
              <DuncitButton size="small" color="inherit" component={RouterLink} to="/venues/food-settings">
                {t('venueFoodOwner.common.editVenue')}
              </DuncitButton>
            }
          >
            {noFoodMessage}
          </Alert>
        )}
      </VenuePageFrame>
    </PinnedActionPage>
  );
}
