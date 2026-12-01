import { Box, Stack } from '@mui/material';
import type { Theme } from '@mui/material/styles';

interface Props {
  width: number;
  height: number;
  frame: string;
  /** The longest side of the drawing, in theme spacing units. */
  size?: number;
}

interface Look {
  radius: number;
  /** The cut-out at the top of the screen, as shares of its width and height. */
  cutout?: { width: string; height: string; radius: number };
  /** A hinge down the middle. */
  fold?: boolean;
  /** What it stands on, as a share of the screen's width. */
  base?: string;
}

const PLAIN: Look = { radius: 0 };

const LOOKS: Readonly<Record<string, Look>> = {
  PHONE_ISLAND: { radius: 1, cutout: { width: '36%', height: '5%', radius: 2 } },
  PHONE_NOTCH: { radius: 1, cutout: { width: '50%', height: '4%', radius: 0 } },
  PHONE_PUNCH: { radius: 1, cutout: { width: '9%', height: '5%', radius: 4 } },
  PHONE_CLASSIC: { radius: 0.5 },
  FOLDABLE: { radius: 0.5, fold: true },
  TABLET: { radius: 0.5 },
  LAPTOP: { radius: 0.5, base: '130%' },
  MONITOR: { radius: 0.5, base: '45%' },
};

const spacingOf = (units: number) => (theme: Theme) => theme.spacing(units);

/** A small drawing of a device's shape and frame. The words beside it say the same, so it is hidden from screen readers. */
export default function DevicePreview({ width, height, frame, size = 5 }: Readonly<Props>) {
  const look = LOOKS[frame] ?? PLAIN;
  const longest = Math.max(width, height, 1);
  const units = (side: number) => Math.max(1, (side / longest) * size);
  return (
    <Stack aria-hidden data-testid="device-preview" data-frame={frame} sx={{ alignItems: 'center', justifyContent: 'center' }}>
      <Box
        sx={{
          position: 'relative',
          width: spacingOf(units(width)),
          height: spacingOf(units(height)),
          border: 2,
          borderColor: 'text.secondary',
          borderRadius: look.radius,
          bgcolor: 'action.hover',
          overflow: 'hidden',
        }}
      >
        {look.cutout && (
          <Box
            data-testid="device-cutout"
            sx={{
              position: 'absolute',
              top: '2%',
              left: '50%',
              transform: 'translateX(-50%)',
              width: look.cutout.width,
              height: look.cutout.height,
              borderRadius: look.cutout.radius,
              bgcolor: 'text.secondary',
            }}
          />
        )}
        {look.fold && (
          <Box data-testid="device-fold" sx={{ position: 'absolute', top: 0, bottom: 0, left: '50%', borderLeft: 1, borderColor: 'divider' }} />
        )}
      </Box>
      {look.base && <Box data-testid="device-base" sx={{ height: spacingOf(0.5), width: look.base, bgcolor: 'text.secondary', borderRadius: 1 }} />}
    </Stack>
  );
}
