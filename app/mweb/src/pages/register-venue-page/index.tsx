import { useNavigate, useParams } from 'react-router';
import { Box, Chip, Stack, Typography } from '@mui/material';
import { VenueRegistration, type VenueRegistrationHeader } from '@duncit/venue-registration';
import StudioPageHeader from '../../components/StudioPageHeader';
import { useTranslation } from '../../i18n/useTranslation';
import { venueStatusColor } from '../venue-list-page/venueStatusColor';
import { RISE_IN_SX } from '../../components/motion/riseChildren';

function RegistrationHeader({ title, status }: Readonly<VenueRegistrationHeader>) {
  const { t } = useTranslation();
  return (
    <Stack spacing={0.75}>
      <StudioPageHeader
        title={title}
        backTo="/venues/list"
        action={status && <Chip size="small" label={status} color={venueStatusColor(status)} data-testid="register-venue-status" />}
      />
      <Typography variant="body2" sx={{ color: 'text.secondary' }}>
        {t('partners.registerVenuePage.completeEachSection')}
      </Typography>
    </Stack>
  );
}

/**
 * Add a venue (/register-venue/new) or edit one (/register-venue/:venueId):
 * the Partner app's own form, under mWeb's page header.
 */
export default function RegisterVenuePage() {
  const { venueId } = useParams();
  const navigate = useNavigate();
  return (
    <Box sx={{ maxWidth: 1080, mx: 'auto', width: '100%', ...RISE_IN_SX }} data-testid="register-venue-page">
      <VenueRegistration
        // Each venue is its own form: moving from one to another starts afresh.
        key={venueId ?? 'new'}
        venueId={venueId}
        header={(info) => <RegistrationHeader {...info} />}
        onSubmitted={(id) => navigate(`/register-venue/${id}`, { replace: true })}
      />
    </Box>
  );
}
