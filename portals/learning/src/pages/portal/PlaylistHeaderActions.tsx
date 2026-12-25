import { Link as RouterLink } from 'react-router';
import { Button, Stack } from '@mui/material';
import { LearningShareButtons, useTranslation } from '@duncit/shell';
import { absoluteUrl, playlistLinkPath } from '../../lib/learning';

/** A playlist's own actions: open its page, and Share / Copy its short link. */
export default function PlaylistHeaderActions({ name, leadId, openTo }: Readonly<{ name: string; leadId: string; openTo?: string | null }>) {
  const { t } = useTranslation();
  return (
    <Stack direction="row" spacing={0.5} sx={{ alignItems: 'center', flexShrink: 0 }}>
      {openTo && (
        <Button component={RouterLink} to={openTo} size="small">
          {t('learning.playlist.open')}
        </Button>
      )}
      <LearningShareButtons url={absoluteUrl(playlistLinkPath(leadId))} title={name} size="small" />
    </Stack>
  );
}
