import { Link as RouterLink, useParams } from 'react-router';
import { Stack } from '@mui/material';
import ArrowBackRoundedIcon from '@mui/icons-material/ArrowBackRounded';
import WhatsAppIcon from '@mui/icons-material/WhatsApp';
import { DuncitButton } from '@duncit/buttons';
import { ClubWhatsappPanel } from '@duncit/whatsapp-groups';
import StudioPageHeader from '../../components/StudioPageHeader';
import { useTranslation } from '../../i18n/useTranslation';
import { RISE_CHILDREN_SX } from '../../components/motion/riseChildren';

/**
 * A club admin's WhatsApp for their own club: what is announced to its groups,
 * the live preview, the status and the log — the same panel the Partners
 * console's Club admin › club › WhatsApp page renders (rule 27). The server
 * lets a club admin tune only groups a Duncit city admin already mapped to
 * this club.
 */
export default function ClubWhatsappPage() {
  const { t } = useTranslation();
  const { clubId = '' } = useParams();
  return (
    <Stack data-testid="club-whatsapp-page" spacing={2} sx={{ maxWidth: 760, mx: 'auto', width: '100%', ...RISE_CHILDREN_SX }}>
      <StudioPageHeader icon={<WhatsAppIcon fontSize="small" />} title={t('directory.clubs.tabWhatsapp')} />
      <DuncitButton
        variant="text"
        startIcon={<ArrowBackRoundedIcon />}
        component={RouterLink}
        to={`/clubs/${clubId}/pods`}
        data-testid="club-whatsapp-back"
        sx={{ alignSelf: 'flex-start' }}
      >
        {t('clubAdmin.pods.clubPods')}
      </DuncitButton>
      <ClubWhatsappPanel clubId={clubId} />
    </Stack>
  );
}
