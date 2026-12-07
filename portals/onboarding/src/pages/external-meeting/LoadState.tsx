import { Alert, CircularProgress, Stack, Typography } from '@mui/material';
import RefreshIcon from '@mui/icons-material/Refresh';
import { DuncitButton } from '@duncit/buttons';

interface Props {
  loading: boolean;
  error: string | null;
  onRetry: () => void;
  loadingLabel: string;
  retryLabel: string;
}

/** The loading line or the failure with a retry, for any step that reads from the server first. Renders nothing once loaded. */
export function LoadState({ loading, error, onRetry, loadingLabel, retryLabel }: Readonly<Props>) {
  if (error) {
    return (
      <Alert
        severity="error"
        action={
          <DuncitButton color="inherit" size="small" startIcon={<RefreshIcon />} onClick={onRetry}>
            {retryLabel}
          </DuncitButton>
        }
      >
        {error}
      </Alert>
    );
  }
  if (!loading) return null;
  return <BusyLine label={loadingLabel} />;
}

/** A spinner and the words for what is happening, announced politely. */
export function BusyLine({ label }: Readonly<{ label: string }>) {
  return (
    <Stack direction="row" spacing={1} role="status" sx={{ alignItems: 'center', color: 'text.secondary' }}>
      <CircularProgress size="1rem" color="inherit" aria-hidden />
      <Typography variant="body2">{label}</Typography>
    </Stack>
  );
}
