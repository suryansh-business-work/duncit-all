import { Link as RouterLink, useParams, useSearchParams } from 'react-router';
import { Stack } from '@mui/material';
import ArrowBackRoundedIcon from '@mui/icons-material/ArrowBackRounded';
import WhatsAppIcon from '@mui/icons-material/WhatsApp';
import { DuncitButton } from '@duncit/buttons';
import { CLUB_WA_VIEW_TITLE_KEY, clubWaViewOf, type ClubWaView } from '@duncit/forms/schemas';
import { ClubWhatsappPanel } from '@duncit/whatsapp-groups';
import PinnedActionPage from '../../components/PinnedActionPage';
import StudioPageHeader from '../../components/StudioPageHeader';
import { useTranslation } from '../../i18n/useTranslation';
import { RISE_CHILDREN_SX } from '../../components/motion/riseChildren';

/**
 * A club admin's WhatsApp for their own club: a hub with a page each for its
 * groups, what is announced, the live preview, the status and the log — the
 * same panel as the consoles' (rule 27), laid out as the native app's. The open
 * page is in the address, so Back steps out of it. The server lets a club admin
 * tune only groups a Duncit city admin already mapped to this club.
 */
export default function ClubWhatsappPage() {
  const { t } = useTranslation();
  const { clubId = '' } = useParams();
  const [params, setParams] = useSearchParams();
  const view = clubWaViewOf(params.get('view'));
  const open = (next: ClubWaView | null) => setParams(next ? { view: next } : {});
  return (
    <PinnedActionPage>
      <Stack data-testid="club-whatsapp-page" spacing={1.5} sx={{ maxWidth: 760, mx: 'auto', width: '100%', ...RISE_CHILDREN_SX }}>
        <StudioPageHeader
          icon={<WhatsAppIcon fontSize="small" />}
          title={view ? t(CLUB_WA_VIEW_TITLE_KEY[view]) : t('directory.clubs.tabWhatsapp')}
          backTo={view ? `/clubs/${clubId}/whatsapp` : undefined}
        />
        {!view && (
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
        )}
        <ClubWhatsappPanel clubId={clubId} nav={{ view, open }} />
      </Stack>
    </PinnedActionPage>
  );
}
