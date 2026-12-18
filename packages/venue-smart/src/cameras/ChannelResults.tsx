import { Alert, List, ListItem, ListItemIcon, ListItemText, Stack, Typography } from '@mui/material';
import CheckCircleOutlinedIcon from '@mui/icons-material/CheckCircleOutlined';
import ErrorOutlineIcon from '@mui/icons-material/ErrorOutlineOutlined';
import InfoOutlinedIcon from '@mui/icons-material/InfoOutlined';
import { DuncitButton } from '@duncit/buttons';
import { VENUE_CHANNEL_RESULT_KEY, type VenueChannelResult } from '@duncit/utils';
import { useFloorCopy } from '../common/copy';

const ICON = {
  ADDED: <CheckCircleOutlinedIcon color="success" />,
  EXISTS: <InfoOutlinedIcon color="disabled" />,
  FAILED: <ErrorOutlineIcon color="error" />,
} as const;

interface Props {
  results: readonly VenueChannelResult[];
  busy: boolean;
  error: string;
  onRetry: () => void;
  onDone: () => void;
}

/** Several recorder channels added in one go: how each went, with "Try the rest again" while any was refused. */
export default function ChannelResults({ results, busy, error, onRetry, onDone }: Readonly<Props>) {
  const { t } = useFloorCopy();
  const failed = results.some((result) => result.state === 'FAILED');
  return (
    <Stack spacing={1.5} data-testid="channel-results">
      <Typography variant="h6" component="h3" role="status">
        {t('venueSmartCameras.cameras.channels.title')}
      </Typography>
      <List disablePadding>
        {results.map((result) => (
          <ListItem key={result.channel} disableGutters data-testid={`channel-${result.channel}`}>
            <ListItemIcon>{ICON[result.state]}</ListItemIcon>
            <ListItemText
              primary={`${t('venueSmartCameras.cameras.channels.row', { vars: { channel: result.channel } })} · ${t(VENUE_CHANNEL_RESULT_KEY[result.state])}`}
              secondary={result.state === 'FAILED' ? result.reason : null}
            />
          </ListItem>
        ))}
      </List>
      {error ? (
        <Alert severity="error" role="alert" data-testid="channels-error">
          {error}
        </Alert>
      ) : null}
      <Stack direction="row" spacing={1} sx={{ justifyContent: 'flex-end' }}>
        {failed ? (
          <DuncitButton variant="outlined" disabled={busy} onClick={onRetry} data-testid="channels-retry">
            {t('venueSmartCameras.cameras.channels.retry')}
          </DuncitButton>
        ) : null}
        <DuncitButton variant="contained" disabled={busy} onClick={onDone} data-testid="channels-done">
          {t('venueSmartCameras.common.done')}
        </DuncitButton>
      </Stack>
    </Stack>
  );
}
