import { useLocation, useNavigate, useParams } from 'react-router';
import { Box, Chip, Stack, Typography } from '@mui/material';
import { BackButton } from '@duncit/ui';
import { VenueRegistration, type VenueRegistrationHeader } from '@duncit/venue-registration';
import { useTranslation } from '@duncit/shell';
import { primaryHeroBackground } from '../components/primaryHero';
import { tokens } from '../theme';

/** Fills that keep the chip's white label at 4.5:1 on the accent banner in both
 * modes: the light-mode success green (the dark-mode one is a pale text
 * colour), and a black scrim rather than a white one. */
const statusChipColor = (status: string) => {
  if (status === 'APPROVED') return tokens.semantic.success;
  return 'rgba(0,0,0,0.28)';
};

function RegistrationBanner({ title, status }: Readonly<VenueRegistrationHeader>) {
  const { t } = useTranslation();
  return (
    <Box sx={{ p: 2.5, borderRadius: 2, color: 'common.white', background: primaryHeroBackground }}>
      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.25} sx={{ alignItems: 'flex-start' }}>
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Typography variant="overline" sx={{ letterSpacing: 0.4, lineHeight: 1, fontWeight: 800 }}>
            {t('partners.venueListingsPage.venueRegistration')}
          </Typography>
          <Typography variant="h4" component="h1" sx={{ fontWeight: 900, lineHeight: 1.05 }} data-testid="register-venue-title">
            {title}
          </Typography>
          <Typography variant="body2" sx={{ fontWeight: 600, mt: 0.5 }}>
            {t('partners.registerVenuePage.completeEachSection')}
          </Typography>
        </Box>
        {status && (
          <Chip
            size="small"
            label={status}
            data-testid="register-venue-status"
            sx={{ bgcolor: statusChipColor(status), color: 'common.white', fontWeight: 800 }}
          />
        )}
      </Stack>
      <BackButton to="/register-venue" sx={{ mt: 1.5, color: 'common.white', fontWeight: 800 }}>
        {t('partners.venueListingsPage.yourVenueRegistrations')}
      </BackButton>
    </Box>
  );
}

/** Registering or editing a venue: the shared form (mWeb mounts the same one) under this portal's banner. */
export default function RegisterVenuePage() {
  const { venueId } = useParams();
  const { pathname } = useLocation();
  const navigate = useNavigate();
  return (
    <VenueRegistration
      venueId={venueId}
      current={pathname.endsWith('/current')}
      header={(info) => <RegistrationBanner {...info} />}
      onSubmitted={(id) => navigate(`/register-venue/${id}`, { replace: true })}
    />
  );
}
