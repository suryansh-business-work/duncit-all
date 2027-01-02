import { useState } from 'react';
import { useMutation, useQuery } from '@apollo/client/react';
import { Alert, Box, Chip, Paper, Stack, TextField, Typography, alpha } from '@mui/material';
import WarningAmberIcon from '@mui/icons-material/WarningAmber';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import { DuncitButton } from '@duncit/buttons';
import type { SupportPodOption } from './queries';
import { MY_ACTIVE_SOS, RAISE_SOS } from './queries';
import { useTranslation } from '../../i18n/useTranslation';
import { SURFACE_SX } from '../../theme';
import PinnedBottomBar, { PINNED_BAR_ROOM } from '../../components/PinnedBottomBar';

interface Props {
  selected: SupportPodOption | null;
}

interface GeoSample {
  lat: number;
  lng: number;
  accuracy?: number | null;
}

async function captureLocation(): Promise<GeoSample | null> {
  if (!navigator.geolocation) return null;
  return new Promise((resolve) => {
    const timeout = globalThis.setTimeout(() => resolve(null), 5000);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        globalThis.clearTimeout(timeout);
        resolve({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          accuracy: pos.coords.accuracy,
        });
      },
      () => {
        globalThis.clearTimeout(timeout);
        resolve(null);
      },
      { enableHighAccuracy: true, maximumAge: 30000, timeout: 4500 }
    );
  });
}

export default function SosContent({ selected }: Readonly<Props>) {
  const { t } = useTranslation();
  const [message, setMessage] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const podDocId = selected?.podDocId ?? '';

  const { data, refetch } = useQuery<any>(MY_ACTIVE_SOS, {
    variables: { pod_id: podDocId },
    skip: !selected,
    fetchPolicy: 'cache-and-network',
  });
  const active = data?.myActiveBouncerSos ?? null;

  const [raise, { loading }] = useMutation<any>(RAISE_SOS);

  const handleRaise = async () => {
    setError(null);
    setSuccess(false);
    const location = await captureLocation();
    try {
      await raise({
        variables: {
          input: { pod_id: podDocId, message: message.trim() || null, location },
        },
      });
      setMessage('');
      setSuccess(true);
      refetch();
    } catch (e: any) {
      setError(e.message || 'Could not send SOS. Try again.');
    }
  };

  if (active) {
    return (
      <Paper data-testid="sos-active" sx={{ ...SURFACE_SX, p: 3 }}>
        <Stack
          spacing={1.5}
          sx={{
            alignItems: "center",
            textAlign: "center"
          }}>
          <CheckCircleIcon color="success" sx={{ fontSize: 48 }} />
          <Typography sx={{ fontSize: '1rem', fontWeight: 600 }}>
            SOS sent. Help is on the way.
          </Typography>
          <Chip
            data-testid="sos-status-chip"
            size="small"
            color={active.status === 'ACKNOWLEDGED' ? 'success' : 'warning'}
            label={active.status === 'ACKNOWLEDGED' ? 'Acknowledged by team' : 'Awaiting response'}
          />
          <Typography variant="caption" sx={{
            color: "text.secondary"
          }}>
            We notified the host and admin team. Stay on this screen until someone reaches you.
          </Typography>
        </Stack>
      </Paper>
    );
  }

  return (
    <>
      <Stack data-testid="sos-content" spacing={2} sx={{ pb: PINNED_BAR_ROOM }}>
        <Box
          data-testid="sos-warning"
          sx={{
            p: 2,
            borderRadius: '18px',
            bgcolor: (theme) => alpha(theme.palette.error.main, 0.12),
          }}
        >
          <Stack direction="row" spacing={1.5} sx={{
            alignItems: "flex-start"
          }}>
            <WarningAmberIcon color="error" />
            <Box>
              <Typography variant="subtitle2" sx={{ fontWeight: 600 }}>
                Only tap SOS in a real emergency
              </Typography>
              <Typography variant="caption" sx={{
                color: "text.secondary"
              }}>
                Your live location, profile phone and pod context will be shared with the host & admin.
              </Typography>
            </Box>
          </Stack>
        </Box>

        <TextField
          label={t('mweb.common.quickNoteOptional')}
          placeholder={t('mweb.supportHub.eGMedicalHelpNeeded')}
          data-testid="sos-message-field"
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          size="small"
          multiline
          minRows={2}
          fullWidth
          slotProps={{
            htmlInput: { maxLength: 500, 'data-testid': 'sos-message' }
          }}
        />

        {success && !error && (
          <Alert data-testid="sos-success" severity="success">
            {t('mweb.supportHub.sosSentHangTight')}
          </Alert>
        )}
      </Stack>
      {/* Send stays in reach however long the page is, and a failed send is said
          right above it. */}
      <PinnedBottomBar testId="sos-send-bar">
        <Stack spacing={1} sx={{ flex: 1, minWidth: 0 }}>
          {error && (
            <Alert data-testid="sos-error" severity="error" onClose={() => setError(null)}>
              {error}
            </Alert>
          )}
          <DuncitButton
            data-testid="sos-send"
            variant="contained"
            color="error"
            size="large"
            fullWidth
            disabled={!selected || loading}
            onClick={handleRaise}
            sx={{ letterSpacing: 1 }}
          >
            {loading ? 'Sending SOS…' : 'SEND SOS'}
          </DuncitButton>
        </Stack>
      </PinnedBottomBar>
    </>
  );
}
