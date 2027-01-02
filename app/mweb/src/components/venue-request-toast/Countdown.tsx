import { useEffect, useState } from 'react';
import { Box, Typography } from '@mui/material';
import { formatCountdown, isVenueRequestUrgent, tickCountdown } from '@duncit/utils';

import { useTranslation } from '../../i18n/useTranslation';

interface Props {
  /** When the request cancels itself, on this device's clock. */
  cancelsAt: number;
}

/** The time left, ticking each second: the warning colour, then the error colour near the end. */
export default function Countdown({ cancelsAt }: Readonly<Props>) {
  const { t } = useTranslation();
  const [left, setLeft] = useState(() => cancelsAt - Date.now());
  useEffect(() => tickCountdown(cancelsAt, setLeft), [cancelsAt]);
  const urgent = isVenueRequestUrgent(left);
  return (
    // role="timer" is read on demand, never announced every second.
    <Box role="timer" component="span" data-urgent={urgent || undefined} sx={{ flexShrink: 0 }}>
      <Box component="span" sx={{ position: 'absolute', width: '1px', height: '1px', overflow: 'hidden', clip: 'rect(0 0 0 0)', whiteSpace: 'nowrap' }}>
        {t('mweb.venueRequestToast.timeLeft')}
      </Box>
      <Typography variant="subtitle1" component="span" sx={{ color: urgent ? 'error.main' : 'warning.main', fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}>
        {formatCountdown(left)}
      </Typography>
    </Box>
  );
}
