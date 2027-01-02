import { useEffect, useState } from 'react';
import { Box, Typography } from '@mui/material';
import TimerOutlinedIcon from '@mui/icons-material/TimerOutlined';
import { formatCountdown, isVenueRequestUrgent, tickCountdown } from '@duncit/utils';
import { useTranslation } from '../../i18n/useTranslation';

/** The time a code has left, ticking each second: the warning colour, then the error colour in the last hour. */
export default function CouponCountdown({ endsAt }: Readonly<{ endsAt: number }>) {
  const { t } = useTranslation();
  const [left, setLeft] = useState(() => endsAt - Date.now());
  useEffect(() => tickCountdown(endsAt, setLeft), [endsAt]);
  const urgent = isVenueRequestUrgent(left);
  return (
    // role="timer" is read on demand, never announced every second.
    <Box role="timer" data-urgent={urgent || undefined} sx={{ display: 'flex', alignItems: 'center', gap: 0.5, color: urgent ? 'error.main' : 'warning.main' }}>
      <TimerOutlinedIcon fontSize="small" aria-hidden />
      <Typography variant="body2" component="span">
        {t('mweb.coupons.endsIn')}
      </Typography>
      <Typography variant="subtitle1" component="span" sx={{ fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}>
        {formatCountdown(left)}
      </Typography>
    </Box>
  );
}
