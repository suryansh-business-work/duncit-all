import { Box, Stack, Tooltip } from '@mui/material';
import OpenInNewIcon from '@mui/icons-material/OpenInNew';
import { DuncitIconButton } from '@duncit/buttons';
import { useTranslation } from '@duncit/shell';
import { crmSafeHref } from '@duncit/utils';

/**
 * A call's recording played in place (the CRM app's player does the same),
 * with the file also opened in a new tab. Vobiz recordings come as a
 * short-lived signed link, so nothing is fetched until play is pressed.
 * The call's transcript beside it is the text alternative.
 */
export default function CallRecordingPlayer({ url }: Readonly<{ url: string }>) {
  const { t } = useTranslation();
  const href = crmSafeHref(url);
  if (!href) return null;

  return (
    <Stack direction="row" spacing={1} sx={{ alignItems: 'center', width: '100%' }} data-testid="call-recording">
      <Box component="audio" controls preload="none" src={href} aria-label={t('crm.call.playRecording')} sx={{ flex: 1, minWidth: 0, maxWidth: 1 }}>
        <track kind="captions" />
      </Box>
      <Tooltip title={t('crm.components.openRecording')}>
        <DuncitIconButton size="small" component="a" href={href} target="_blank" rel="noreferrer" aria-label={t('crm.components.openRecording')}>
          <OpenInNewIcon fontSize="small" />
        </DuncitIconButton>
      </Tooltip>
    </Stack>
  );
}
