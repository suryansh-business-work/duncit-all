import type { ReactNode } from 'react';
import { useQuery } from '@apollo/client/react';
import { Alert, Card, CardContent, CircularProgress, Stack } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';
import { DuncitButton } from '@duncit/buttons';
import { fireAndForget, type LevelFns } from '@duncit/logs';
import type { UploadSurface } from '@duncit/media-picker';
import { editableFoodPart, parseApiError, type FoodMenuMode, type FoodMenuVenue } from '@duncit/utils';
import { ADMIN_FOOD_MENU, FOOD_MENU_CONFIG, OWNER_FOOD_MENU } from '../documents';
import type { FoodAccountMode } from './fields/FoodOrderingFields';
import { FoodMenuForm, type FoodFormPart } from './food-menu';

export interface VenueFoodMenuProps {
  /** The venue whose menu this is — venue selection stays with the host page. */
  venueId: string;
  /** The mounting surface (`partners-app`, `venues`, `mweb`) — roots the test ids. */
  surface: string;
  /** The owner (reads `myVenue`) or a Venues console editor (reads `venue`, may change the GST number). */
  mode: FoodMenuMode;
  /** How this surface handles the Razorpay account guests pay. */
  account: FoodAccountMode;
  /** The Upload Settings surface dish photos are capped and compressed for. */
  uploadSurface?: UploadSurface;
  /** The mounting surface's logger; a failed retry is filed against it. */
  logger: LevelFns;
  /** What to offer where a venue not approved yet cannot be edited: the owner's way to Food Settings, or a console editor's to the venue. */
  notApprovedAction?: ReactNode;
  /**
   * Which half of the food block to draw: the dishes (Food Menu), the rest
   * (Food Settings) or both (the Venues console). Default both.
   */
  part?: FoodFormPart;
  /** Food Settings only: fold licences, ordering and tables into rows that open on a tap. */
  sectionRows?: boolean;
  /** On the Food Menu of a venue that serves no food: the way to Food Settings, where food is switched on. */
  settingsAction?: ReactNode;
  /** The server's copy after a save — a host whose venue list shows "serves food" refreshes it. */
  onSaved?: (venue: FoodMenuVenue) => void;
}

/**
 * A venue's food menu editor — the dishes, QR ordering with its discount and
 * GST, and the invoice GST number — as ONE MUI tool the Partners console, the
 * Venues console and mWeb all mount. It reads the venue and the menu's caps,
 * and saves through `updateApprovedVenue`, or `updateVenueSetup` before approval.
 */
export default function VenueFoodMenu({
  venueId,
  surface,
  mode,
  account,
  uploadSurface = 'PORTALS',
  logger,
  notApprovedAction,
  part = 'all',
  sectionRows,
  settingsAction,
  onSaved,
}: Readonly<VenueFoodMenuProps>) {
  const { t } = useTranslation();
  const variables = { venue_id: venueId };
  const owner = useQuery(OWNER_FOOD_MENU, { variables, skip: mode !== 'owner', fetchPolicy: 'cache-and-network' });
  const admin = useQuery(ADMIN_FOOD_MENU, { variables, skip: mode !== 'admin', fetchPolicy: 'cache-and-network' });
  const configQuery = useQuery(FOOD_MENU_CONFIG);
  const venueQuery = mode === 'admin' ? admin : owner;
  const venue = mode === 'admin' ? admin.data?.venue : owner.data?.myVenue;
  const config = configQuery.data?.venueRegistrationConfig;
  const failure = venueQuery.error ?? configQuery.error;
  const idPrefix = `${surface}-venue-food-${part === 'settings' ? 'settings' : 'menu'}`;

  if ((venueQuery.loading && !venueQuery.data) || (configQuery.loading && !config)) {
    return (
      <Stack sx={{ alignItems: 'center', py: 4 }}>
        <CircularProgress size={24} aria-label={t('venueFoodOwner.common.loading')} />
      </Stack>
    );
  }
  // The caps and the diet and spice choices come from the config, so without
  // it (or the venue) there is no form to draw — say so, and offer the read again.
  if (failure || !config || !venue) {
    const retry = () => {
      fireAndForget(venueQuery.refetch(), logger, 'venue-food-menu', 'refetchVenue');
      fireAndForget(configQuery.refetch(), logger, 'venue-food-menu', 'refetchConfig');
    };
    return (
      <Alert
        severity="error"
        data-testid={`${idPrefix}-load-error`}
        action={
          <DuncitButton size="small" color="inherit" onClick={retry} data-testid={`${idPrefix}-retry`}>
            {t('venueFoodOwner.common.retry')}
          </DuncitButton>
        }
      >
        {failure ? parseApiError(failure) : t('venueFoodOwner.menu.loadFailed')}
      </Alert>
    );
  }
  const drawn = editableFoodPart(venue.status, part, mode);
  if (!drawn) {
    return (
      <Alert severity="info" data-testid={`${idPrefix}-not-approved`} action={notApprovedAction}>
        {t(mode === 'admin' ? 'venueFoodOwner.menu.notApproved' : 'venueFoodOwner.menu.notApprovedOwner')}
      </Alert>
    );
  }

  // The menu lists dishes only once the venue serves food, which Food Settings switches on.
  if (part === 'menu' && !venue.offers_food) {
    return (
      <Alert severity="info" data-testid={`${idPrefix}-food-off`} action={settingsAction}>
        {t('venueFoodOwner.menu.foodOff')}
      </Alert>
    );
  }

  return (
    <Card variant="outlined" sx={{ borderRadius: 2 }}>
      <CardContent>
        <FoodMenuForm
          key={venue.id}
          venue={venue}
          config={config}
          mode={mode}
          account={account}
          upload={{ venueId: venue.id, surface: uploadSurface }}
          idPrefix={idPrefix}
          part={drawn}
          sectionRows={sectionRows}
          onSaved={onSaved}
        />
      </CardContent>
    </Card>
  );
}
