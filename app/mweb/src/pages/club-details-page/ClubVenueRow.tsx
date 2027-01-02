import ChevronRightIcon from '@mui/icons-material/ChevronRightRounded';
import MapIcon from '@mui/icons-material/MapOutlined';
import StoreIcon from '@mui/icons-material/StorefrontRounded';
import { Avatar, Box, ButtonBase, Stack, Typography } from '@mui/material';
import { Link as RouterLink } from 'react-router';
import { radii } from '@duncit/auth-tokens';
import { DuncitIconButton } from '@duncit/buttons';
import { useTranslation } from '../../i18n/useTranslation';
import { venueUrl } from '../../utils/seoUrls';

interface Props {
  venue: {
    id: string;
    venue_name: string;
    venue_type?: string | null;
    locality?: string | null;
    city?: string | null;
    cover_image_url?: string | null;
  };
  distance: string | null;
  selected: boolean;
  /** Absent when there is only one venue, whose map is already the one shown. */
  onShowMap?: () => void;
}

/** One place the club meets: photo, name, type and area. The row opens the venue. */
export default function ClubVenueRow({ venue, distance, selected, onShowMap }: Readonly<Props>) {
  const { t } = useTranslation();
  const place = [venue.venue_type, venue.locality || venue.city, distance].filter(Boolean).join(' · ');
  return (
    <Stack data-testid={`club-venue-card-${venue.id}`} direction="row" spacing={1} sx={{ alignItems: 'center' }}>
      <ButtonBase
        data-testid={`club-venue-details-${venue.id}`}
        component={RouterLink}
        to={venueUrl(venue.id)}
        sx={{ flex: 1, minWidth: 0, gap: 1.5, justifyContent: 'flex-start', textAlign: 'left', borderRadius: '16px' }}
      >
        <Avatar variant="rounded" src={venue.cover_image_url || undefined} alt="" sx={{ width: 72, height: 56, borderRadius: `${radii.xs}px`, bgcolor: 'action.hover', color: 'accent.main' }}>
          <StoreIcon />
        </Avatar>
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Typography noWrap sx={{ fontWeight: 700 }}>
            {venue.venue_name}
          </Typography>
          <Typography noWrap variant="body2" sx={{ color: 'text.secondary' }}>
            {place}
          </Typography>
        </Box>
        {!onShowMap && <ChevronRightIcon sx={{ color: 'text.secondary' }} />}
      </ButtonBase>
      {onShowMap && (
        <DuncitIconButton
          data-testid={`club-venue-map-${venue.id}`}
          aria-label={t('mweb.clubDetails.showOnMap', { vars: { name: venue.venue_name } })}
          aria-pressed={selected}
          onClick={onShowMap}
          sx={{ color: selected ? 'accent.main' : 'text.secondary' }}
        >
          <MapIcon />
        </DuncitIconButton>
      )}
    </Stack>
  );
}
