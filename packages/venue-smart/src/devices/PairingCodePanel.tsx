import { Box, Stack, Typography } from '@mui/material';
import { spacedVenuePairingCode, spokenVenuePairingCode, venuePairingClock } from '@duncit/utils';
import { useFloorCopy } from '../common/copy';
import type { PairingCode } from './devices.documents';
import { useCountdown } from './useCountdown';

/**
 * The pairing code, big, with how long it still works, its QR for the new
 * phone to scan instead of typing, and the one thing to do on that phone.
 * Once it runs out it says so; the dialog offers a new one.
 */
export default function PairingCodePanel({ pairing }: Readonly<{ pairing: PairingCode }>) {
  const { t } = useFloorCopy();
  const left = useCountdown(pairing.expires_at);
  const expired = left === 0;
  return (
    <Stack spacing={1.5} sx={{ alignItems: 'center', textAlign: 'center', py: 1 }} data-testid="pairing-code">
      <Typography variant="body2" sx={{ color: 'text.secondary' }}>
        {t('venueSmartCameras.devices.pair.codeLabel')}
      </Typography>
      <Typography
        component="p"
        aria-label={spokenVenuePairingCode(pairing.code)}
        sx={{ typography: 'h3', fontWeight: 800, letterSpacing: 4, color: expired ? 'text.disabled' : 'text.primary', textDecoration: expired ? 'line-through' : 'none' }}
        data-testid="pairing-code-digits"
      >
        {spacedVenuePairingCode(pairing.code)}
      </Typography>
      <Typography role="timer" sx={{ fontWeight: 600, color: expired ? 'error.main' : 'primary.main' }} data-testid="pairing-code-countdown">
        {expired ? t('venueSmartCameras.devices.pair.expired') : t('venueSmartCameras.devices.pair.worksFor', { vars: { time: venuePairingClock(left) } })}
      </Typography>
      {expired ? null : (
        <Stack spacing={0.5} sx={{ alignItems: 'center' }}>
          <Box component="img" src={pairing.qr_data_url} alt={t('venueSmartWebFloor.devices.qrAlt')} sx={{ width: 180, height: 180 }} data-testid="pairing-code-qr" />
          <Typography variant="body2" sx={{ color: 'text.secondary' }}>
            {t('venueSmartWebFloor.devices.qrHint')}
          </Typography>
        </Stack>
      )}
      <Typography variant="body2">{t('venueSmartCameras.devices.pair.howTo')}</Typography>
    </Stack>
  );
}
