import { Link as RouterLink, useParams } from 'react-router';
import { Stack, Typography } from '@mui/material';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import { DuncitButton } from '@duncit/buttons';
import { useTranslation } from '@duncit/shell';
import { ClubWhatsappPanel } from '@duncit/whatsapp-groups';

/**
 * A club admin's WhatsApp for their own club: what is announced to its groups,
 * the live preview, the status and the log. The Clubs console's WhatsApp tab,
 * the same panel; the server lets a club admin tune only groups a Duncit city
 * admin already mapped to this club.
 */
export default function ClubAdminWhatsappPage() {
  const { t } = useTranslation();
  const { clubId = '' } = useParams();
  return (
    <Stack spacing={2} data-testid="club-admin-whatsapp">
      <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
        <DuncitButton variant="text" startIcon={<ArrowBackIcon />} component={RouterLink} to={`/club-admin/clubs/${clubId}`}>
          {t('clubAdmin.pods.clubPods')}
        </DuncitButton>
      </Stack>
      <Typography variant="h6" component="h1" sx={{ fontWeight: 950 }}>
        {t('directory.clubs.tabWhatsapp')}
      </Typography>
      <ClubWhatsappPanel clubId={clubId} />
    </Stack>
  );
}
