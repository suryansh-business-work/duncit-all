import { useState } from 'react';
import { Alert, Box, Stack, TextField, Typography } from '@mui/material';
import { radii } from '@duncit/auth-tokens';
import { DuncitButton } from '@duncit/buttons';
import { useHostPodActionsConfig } from '../HostPodActionsProvider';
import { useQrScanner } from './useQrScanner';

interface Props {
  active: boolean;
  onCode: (token: string) => void;
  onManualCode: (token: string) => void;
}

/** The live camera frame, plus the paste-the-code fallback for a device that has
 * no camera or has refused it (a desktop browser, or a denied permission). */
export default function ScannerViewport({ active, onCode, onManualCode }: Readonly<Props>) {
  const { labels } = useHostPodActionsConfig();
  const { videoRef, canvasRef, error } = useQrScanner(active, onCode);
  const [manual, setManual] = useState('');

  return (
    <Stack spacing={1.25} data-testid="ticket-scan-viewport">
      {!error && (
        <Box
          data-testid="ticket-scan-camera"
          sx={{
            position: 'relative',
            width: '100%',
            aspectRatio: '1 / 1',
            borderRadius: `${radii.xs}px`,
            overflow: 'hidden',
            bgcolor: 'common.black',
          }}
        >
          <Box
            component="video"
            ref={videoRef}
            muted
            playsInline
            sx={{ width: '100%', height: '100%', objectFit: 'cover' }}
          />
          <Box
            sx={{
              position: 'absolute',
              inset: '18%',
              border: '3px solid rgba(255,255,255,0.85)',
              borderRadius: '12px',
              pointerEvents: 'none',
            }}
          />
        </Box>
      )}
      <Box component="canvas" ref={canvasRef} sx={{ display: 'none' }} />

      {error ? (
        <Alert severity="warning" data-testid="ticket-scan-permission">
          {error}
        </Alert>
      ) : (
        <Typography
          variant="caption"
          sx={{
            color: "text.secondary",
            textAlign: "center"
          }}>
          {labels.scanFrameHint}
        </Typography>
      )}

      <Stack direction="row" spacing={1}>
        <TextField
          size="small"
          fullWidth
          label={labels.pasteTicketCode}
          value={manual}
          onChange={(e) => setManual(e.target.value)}
          data-testid="ticket-scan-manual-code"
        />
        <DuncitButton
          variant="outlined"
          disabled={!manual.trim()}
          onClick={() => onManualCode(manual.trim())}
          data-testid="ticket-scan-check-code"
          sx={{ borderRadius: 999, fontWeight: 700, flex: '0 0 auto' }}
        >
          {labels.checkCode}
        </DuncitButton>
      </Stack>
    </Stack>
  );
}
