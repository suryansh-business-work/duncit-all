import type { ReactNode } from 'react';
import { Alert, Box, Stack, Typography } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';
import { isClubWaFormView } from '@duncit/forms/schemas';
import CommunicationsTable from './CommunicationsTable';
import PreviewCard from './PreviewCard';
import StatusCard from './StatusCard';
import { FollowerMessageCard } from './follower-message';
import type { ClubWhatsappNav } from './hub/nav';
import type { WhatsappSettings } from './queries';

interface Props {
  clubId: string;
  nav: ClubWhatsappNav;
  settings: WhatsappSettings | undefined;
  /** The settings form, which stays mounted on every page so edits are kept. */
  form: ReactNode;
  /** The hub's other doors, shown here until the form can hold them. */
  links: ReactNode;
  saved: boolean;
}

/** The club's WhatsApp as a hub with a page per part — the layout mWeb and the native app share. */
export default function ClubWhatsappHub({ clubId, nav, settings, form, links, saved }: Readonly<Props>) {
  const { t } = useTranslation();
  const { view } = nav;
  const onForm = isClubWaFormView(view);
  return (
    <Stack spacing={1.5} useFlexGap data-testid="club-whatsapp-panel">
      {view === null && (
        <Box>
          <Typography variant="h6" component="h2" sx={{ fontWeight: 700, mb: 1 }}>
            {t('directory.clubs.whatsapp.title')}
          </Typography>
          <Typography variant="body2" sx={{ color: 'text.secondary' }}>
            {t('directory.clubs.whatsapp.subtitle')}
          </Typography>
        </Box>
      )}
      <Box hidden={!onForm}>{form}</Box>
      {view === null && !settings && links}
      {onForm && saved && <Alert severity="success">{t('directory.clubs.whatsapp.saved')}</Alert>}
      {view === 'preview' && <PreviewCard clubId={clubId} canTest={(settings?.destinations.length ?? 0) > 0} bare />}
      {view === 'status' && <StatusCard clubId={clubId} bare />}
      {view === 'write' && settings && <FollowerMessageCard clubId={clubId} lastSentAt={settings.last_follower_message_at} wide />}
      {view === 'log' && <CommunicationsTable clubId={clubId} />}
    </Stack>
  );
}
