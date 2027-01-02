import { Box, Stack, Typography } from '@mui/material';
import { radii } from '@duncit/auth-tokens';
import { spacedVenuePairingCode, spokenVenuePairingCode, venuePairingClock } from '@duncit/utils';
import { useFloorCopy } from '../common/copy';
import type { PairingCode } from './devices.documents';
import { useCountdown } from './useCountdown';

/** Big enough to scan from an arm's length. */
const QR_SIZE = 240;

interface Props {
  pairing: PairingCode;
  /** This page moves on by itself once the phone joins: say that it is waiting. */
  waiting?: boolean;
}

/**
 * One QR for the other phone to scan, with the one thing to do there, how long
 * it still works and, for a phone that cannot scan, the six digits to type.
 * Once it runs out it says so; the dialog offers a new one.
 */
export default function PairingCodePanel({ pairing, waiting = false }: Readonly<Props>) {
  const { t } = useFloorCopy();
  const left = useCountdown(pairing.expires_at);
  const expired = left === 0;
  return (
    <Stack spacing={1.5} sx={{ alignItems: 'center', textAlign: 'center', py: 1 }} data-testid="pairing-code">
      <Typography>{t('venueSmartCameras.devices.pair.qrHowTo')}</Typography>
      <Box
        component="img"
        src={pairing.qr_data_url}
        alt={t('venueSmartCameras.devices.pair.qrAlt')}
        sx={{ width: QR_SIZE, height: QR_SIZE, borderRadius: `${radii.xs}px`, opacity: expired ? 0.2 : 1 }}
        data-testid="pairing-code-qr"
      />
      <Typography role="timer" sx={{ fontWeight: 600, color: expired ? 'error.main' : 'primary.main' }} data-testid="pairing-code-countdown">
        {expired ? t('venueSmartCameras.devices.pair.expired') : t('venueSmartCameras.devices.pair.worksFor', { vars: { time: venuePairingClock(left) } })}
      </Typography>
      <Typography variant="body2" sx={{ color: 'text.secondary' }}>
        {t('venueSmartCameras.devices.pair.orCode')}
      </Typography>
      <Typography
        component="p"
        aria-label={spokenVenuePairingCode(pairing.code)}
        sx={{ typography: 'h4', fontWeight: 800, letterSpacing: 4, color: expired ? 'text.disabled' : 'text.primary', textDecoration: expired ? 'line-through' : 'none' }}
        data-testid="pairing-code-digits"
      >
        {spacedVenuePairingCode(pairing.code)}
      </Typography>
      {waiting && !expired ? (
        <Typography role="status" variant="body2" sx={{ color: 'text.secondary' }} data-testid="pairing-code-waiting">
          {t('venueSmartCameras.devices.pair.waiting')}
        </Typography>
      ) : null}
    </Stack>
  );
}
