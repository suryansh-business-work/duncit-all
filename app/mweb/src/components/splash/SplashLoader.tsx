import { useEffect, useState } from 'react';
import { Box, Stack, Typography, keyframes } from '@mui/material';
import CalendarMonthOutlinedIcon from '@mui/icons-material/CalendarMonthOutlined';
import CelebrationOutlinedIcon from '@mui/icons-material/CelebrationOutlined';
import GroupsOutlinedIcon from '@mui/icons-material/GroupsOutlined';
import PlaceOutlinedIcon from '@mui/icons-material/PlaceOutlined';
import { light, motion, radii, spacing, typography } from '@duncit/auth-tokens';
import { SPLASH_CAPTION_KEYS, SPLASH_STEPS, SPLASH_TIMING, type SplashStep } from '@duncit/utils';
import { useTranslation } from '../../i18n/useTranslation';

const ICONS: Record<SplashStep, typeof GroupsOutlinedIcon> = {
  people: GroupsOutlinedIcon,
  plans: CalendarMonthOutlinedIcon,
  places: PlaceOutlinedIcon,
  party: CelebrationOutlinedIcon,
};
const DISC = 48;
const GLYPH = 26;
const TRACK = 160;
const RUNNER = 56;
const CYCLE = SPLASH_STEPS.length * SPLASH_TIMING.step;

// One turn is a quarter of the cycle: each icon waits for its own.
const lift = keyframes`
  0%, 25%, 100% { transform: translateY(0) scale(1); }
  12.5%         { transform: translateY(-${spacing.sm}px) scale(1.12); }
`;
const glow = keyframes`
  0%, 25%, 100% { opacity: 0.14; }
  12.5%         { opacity: 0.32; }
`;
const run = keyframes`
  from { transform: translateX(-${RUNNER}px); }
  to   { transform: translateX(${TRACK}px); }
`;
const rise = keyframes`
  from { opacity: 0; transform: translateY(${motion.rise}px); }
  to   { opacity: 1; transform: translateY(0); }
`;

/**
 * The live loader at the foot of the boot splash: meet, plan, find and party
 * light up in turn, a runner crosses the track and a line says what is coming.
 * Under reduced motion it is all still. Native twin: SplashOverlay/SplashLoader.
 */
export default function SplashLoader({ reduceMotion }: Readonly<{ reduceMotion: boolean }>) {
  const { t } = useTranslation();
  const [caption, setCaption] = useState(0);

  useEffect(() => {
    if (reduceMotion) {
      setCaption(0);
      return undefined;
    }
    const turn = globalThis.setInterval(
      () => setCaption((at) => (at + 1) % SPLASH_CAPTION_KEYS.length),
      SPLASH_TIMING.caption,
    );
    return () => globalThis.clearInterval(turn);
  }, [reduceMotion]);

  const moving = (animation: string) => (reduceMotion ? 'none' : animation);

  return (
    // The splash itself says "Loading"; this is the picture of it.
    <Stack
      aria-hidden="true"
      sx={{
        position: 'absolute',
        left: 0,
        right: 0,
        bottom: 0,
        alignItems: 'center',
        gap: `${spacing.lg}px`,
        px: `${spacing.screen}px`,
        pb: `calc(env(safe-area-inset-bottom, 0px) + ${spacing.xxl}px)`,
      }}
    >
      <Stack direction="row" sx={{ gap: `${spacing.lg}px` }}>
        {SPLASH_STEPS.map((step, index) => {
          const Icon = ICONS[step];
          const delay = `${index * SPLASH_TIMING.step}ms`;
          return (
            <Box
              key={step}
              data-testid="splash-step"
              sx={{
                position: 'relative',
                width: DISC,
                height: DISC,
                display: 'grid',
                placeItems: 'center',
                color: light.onPrimary,
                animation: moving(`${lift} ${CYCLE}ms linear ${delay} infinite`),
              }}
            >
              <Box
                sx={{
                  position: 'absolute',
                  inset: 0,
                  borderRadius: `${radii.pill}px`,
                  bgcolor: light.onPrimary,
                  opacity: 0.14,
                  animation: moving(`${glow} ${CYCLE}ms linear ${delay} infinite`),
                }}
              />
              <Icon sx={{ fontSize: GLYPH, position: 'relative' }} />
            </Box>
          );
        })}
      </Stack>
      <Box
        sx={{
          position: 'relative',
          width: TRACK,
          height: spacing.xs,
          borderRadius: `${radii.pill}px`,
          overflow: 'hidden',
        }}
      >
        <Box sx={{ position: 'absolute', inset: 0, bgcolor: light.onPrimary, opacity: 0.3 }} />
        <Box
          data-testid="splash-runner"
          sx={{
            position: 'relative',
            width: RUNNER,
            height: '100%',
            borderRadius: `${radii.pill}px`,
            bgcolor: light.onPrimary,
            animation: moving(`${run} ${CYCLE}ms linear infinite`),
          }}
        />
      </Box>
      {/* Keyed, so each new line fades and rises in. */}
      <Typography
        key={caption}
        data-testid="splash-caption"
        sx={{
          color: light.onPrimary,
          fontSize: typography.size.body,
          fontWeight: typography.weight.semibold,
          textAlign: 'center',
          animation: moving(`${rise} ${motion.base}ms ease-out both`),
        }}
      >
        {t(SPLASH_CAPTION_KEYS[caption])}
      </Typography>
    </Stack>
  );
}
