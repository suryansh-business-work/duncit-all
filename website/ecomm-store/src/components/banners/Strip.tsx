import { useState } from 'react';
import { Box, Typography } from '@mui/material';
import { keyframes } from '@mui/material/styles';
import CloseRoundedIcon from '@mui/icons-material/CloseRounded';
import PauseRoundedIcon from '@mui/icons-material/PauseRounded';
import PlayArrowRoundedIcon from '@mui/icons-material/PlayArrowRounded';
import { DuncitIconButton } from '@duncit/buttons';

import type { StoreBanner } from '../../graphql/banners';
import { useStoreT } from '../../i18n';
import { SmartLink } from '../SmartLink';
import { BANNER_LOOK, BannerIcon } from './look';

const slide = keyframes`from { transform: translateX(100%); } to { transform: translateX(-100%); }`;
const pulse = keyframes`50% { opacity: 0.55; }`;
const SECONDS = { SLOW: 32, NORMAL: 22, FAST: 14 } as const;
const STILL = '@media (prefers-reduced-motion: reduce)';

/** Runs across once every few seconds, until paused; a pulse beats three times and rests (WCAG 2.2.2). */
function motionOf(strip: StoreBanner, paused: boolean) {
  if (strip.animation === 'PULSE') return { animation: `${pulse} 1.4s ease-in-out 3`, [STILL]: { animation: 'none' } };
  if (strip.animation === 'NONE') return {};
  return {
    animation: `${slide} ${SECONDS[strip.marquee_speed]}s linear infinite`,
    animationDirection: strip.marquee_direction === 'RIGHT' ? 'reverse' : 'normal',
    animationPlayState: paused ? 'paused' : 'running',
    whiteSpace: 'nowrap',
    '&:hover, &:focus-within': { animationPlayState: 'paused' },
    [STILL]: { animation: 'none', whiteSpace: 'normal' },
  };
}

/** One line above the header: an icon, the offer, its link and its terms. */
export function Strip({ strip, onClose }: Readonly<{ strip: StoreBanner; onClose: () => void }>) {
  const { t } = useStoreT();
  const [paused, setPaused] = useState(false);
  const words = strip.link && !strip.link_label ? <SmartLink to={strip.link} color="inherit" underline="always">{strip.text}</SmartLink> : strip.text;
  return (
    <Box component="aside" aria-label={strip.text} data-testid="store-strip" sx={{ ...BANNER_LOOK[strip.theme], display: 'flex', alignItems: 'center', minHeight: 44, px: { xs: '8px', md: '20px' } }}>
      <Box sx={{ flexGrow: 1, minWidth: 0, overflow: 'hidden', py: '8px' }}>
        <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'center', columnGap: '10px', textAlign: 'center', ...motionOf(strip, paused) }}>
          <BannerIcon icon={strip.icon} />
          <Typography component="span" sx={{ fontWeight: 600, fontSize: { xs: '0.875rem', md: '0.9375rem' }, lineHeight: 1.5 }}>
            {words}
          </Typography>
          {strip.link && strip.link_label ? (
            <SmartLink to={strip.link} color="inherit" underline="always" sx={{ fontWeight: 600, fontSize: '0.9375rem' }}>
              {strip.link_label}
            </SmartLink>
          ) : null}
          {strip.terms_link ? (
            <SmartLink to={strip.terms_link} color="inherit" underline="always" sx={{ fontSize: '0.8125rem' }}>
              {strip.terms_label}
            </SmartLink>
          ) : null}
        </Box>
      </Box>
      {strip.animation === 'MARQUEE' ? (
        <DuncitIconButton size="small" color="inherit" aria-label={t(paused ? 'ecommStore.banners.play' : 'ecommStore.banners.pause')} onClick={() => setPaused(!paused)}>
          {paused ? <PlayArrowRoundedIcon fontSize="small" /> : <PauseRoundedIcon fontSize="small" />}
        </DuncitIconButton>
      ) : null}
      {strip.dismissible ? (
        <DuncitIconButton size="small" color="inherit" aria-label={t('ecommStore.banners.close', { vars: { name: strip.text } })} onClick={onClose}>
          <CloseRoundedIcon fontSize="small" />
        </DuncitIconButton>
      ) : null}
    </Box>
  );
}
