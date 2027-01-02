import { useNavigate } from 'react-router';
import { useQuery } from '@apollo/client/react';
import { Alert, Box, Chip, Divider, ListItemButton, Skeleton, Stack, Typography } from '@mui/material';
import StoreRoundedIcon from '@mui/icons-material/StoreRounded';
import CheckCircleRoundedIcon from '@mui/icons-material/CheckCircleRounded';
import { DuncitButton } from '@duncit/buttons';
import { venueLabel, type SwitchableVenue } from '@duncit/utils';
import { PINNED_BAR_ROOM } from '../../components/PinnedBottomBar';
import StudioPageHeader from '../../components/StudioPageHeader';
import DeskPrimaryAction from '../brand-studio-shared/DeskPrimaryAction';
import { SURFACE_SX } from '../../theme';
import { useSelectedVenue } from '../../hooks/useSelectedVenue';
import { useTranslation } from '../../i18n/useTranslation';
import { MY_VENUES_SWITCHER } from '../venue-manage-page/queries';
import { venueStatusColor } from './venueStatusColor';
import { RISE_CHILDREN_SX } from '../../components/motion/riseChildren';

/**
 * Venue Options → Your Venues: every venue the owner runs — name, city and
 * status. Tapping one makes it THE venue (remembered for every venue page)
 * and opens its dashboard; Add and Edit open the registration form here,
 * the same one the Partner app opens.
 */
export default function VenueListPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { data, loading, error } = useQuery(MY_VENUES_SWITCHER, { fetchPolicy: 'cache-and-network' });
  const venues: SwitchableVenue[] = data?.myVenues ?? [];
  const { venueId, selectVenue } = useSelectedVenue(venues);
  const untitled = t('mweb.venueManagePage.untitledVenue');

  let body;
  if (loading && !data) {
    body = <Skeleton variant="rounded" height={160} data-testid="venue-list-loading" />;
  } else if (error && !data) {
    body = <Alert severity="error" data-testid="venue-list-error">{error.message}</Alert>;
  } else if (venues.length === 0) {
    body = <Alert severity="info" data-testid="venue-list-empty">{t('mweb.studioOptions.noVenuesYet')}</Alert>;
  } else {
    body = (
      <Box component="ul" data-testid="venue-list" sx={{ ...SURFACE_SX, overflow: 'hidden', listStyle: 'none', m: 0, p: 0, ...RISE_CHILDREN_SX }}>
        {venues.map((venue, index) => (
          <Box component="li" key={venue.id}>
            {index > 0 && <Divider sx={{ mx: 2 }} />}
            <Stack direction="row" sx={{ alignItems: 'center', pr: 1 }}>
              <ListItemButton
                data-testid={`venue-list-row-${venue.id}`}
                selected={venue.id === venueId}
                onClick={() => {
                  selectVenue(venue.id);
                  navigate('/venues/dashboard');
                }}
                sx={{ py: 1.5, gap: 1.5, minWidth: 0 }}
              >
                <Box sx={{ flex: 1, minWidth: 0 }}>
                  <Typography noWrap sx={{ fontWeight: 600 }}>{venueLabel(venue, untitled)}</Typography>
                  <Stack direction="row" spacing={1} sx={{ alignItems: 'center', minWidth: 0 }}>
                    {venue.city && (
                      <Typography noWrap variant="caption" sx={{ color: 'text.secondary' }}>{venue.city}</Typography>
                    )}
                    {venue.status && <Chip size="small" label={venue.status} color={venueStatusColor(venue.status)} />}
                  </Stack>
                </Box>
                {venue.id === venueId && (
                  <CheckCircleRoundedIcon color="primary" fontSize="small" data-testid={`venue-list-selected-${venue.id}`} />
                )}
              </ListItemButton>
              <DuncitButton
                size="small"
                variant="outlined"
                onClick={() => navigate(`/register-venue/${venue.id}`)}
                aria-label={`${t('mweb.studioOptions.editVenue')} ${venueLabel(venue, untitled)}`}
                data-testid={`venue-list-edit-${venue.id}`}
              >
                {t('mweb.studioOptions.editVenue')}
              </DuncitButton>
            </Stack>
          </Box>
        ))}
      </Box>
    );
  }

  return (
    <Stack spacing={3} sx={{ maxWidth: 760, mx: 'auto', width: '100%', pb: PINNED_BAR_ROOM }} data-testid="venue-list-page">
      <StudioPageHeader icon={<StoreRoundedIcon fontSize="small" />} title={t('mweb.studioOptions.yourVenues')} />
      {body}
      <DeskPrimaryAction
        label={t('mweb.studioOptions.addVenue')}
        testId="venue-list-add"
        onClick={() => navigate('/register-venue/new')}
      />
    </Stack>
  );
}
