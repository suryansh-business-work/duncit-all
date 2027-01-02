import type { SvgIconComponent } from '@mui/icons-material';
import { Box, ButtonBase, Typography } from '@mui/material';
import { radii } from '@duncit/auth-tokens';
import { MEDIA_SCRIM } from '@duncit/utils';
import { AIRY } from './layout';

interface Props {
  label: string;
  icon: SvgIconComponent;
  image: string;
  onClick: () => void;
  testId: string;
}

/** Dark enough for the white icon on top and the label in the lower half, whatever the photo. */
const SHADE = `linear-gradient(180deg, ${MEDIA_SCRIM.control}, ${MEDIA_SCRIM.text} 40%)`;

/**
 * A way into another part of the app, as a small photo card: the icon on top,
 * its name at the foot. Tiles share a row equally. Native twin: PhotoTile.
 */
export default function PhotoTile({ label, icon: Icon, image, onClick, testId }: Readonly<Props>) {
  return (
    <ButtonBase
      data-testid={testId}
      onClick={onClick}
      sx={(theme) => ({
        position: 'relative',
        flex: '1 1 0',
        minWidth: 0,
        height: 136,
        p: 1.5,
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'flex-start',
        justifyContent: 'space-between',
        borderRadius: `${radii.xs}px`,
        overflow: 'hidden',
        color: 'common.white',
        bgcolor: 'action.hover',
        '&:focus-visible': { outline: `3px solid ${theme.palette.primary.main}`, outlineOffset: 2 },
      })}
    >
      <Box
        component="img"
        src={image}
        alt=""
        loading="lazy"
        sx={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover' }}
      />
      <Box aria-hidden sx={{ position: 'absolute', inset: 0, background: SHADE }} />
      <Icon aria-hidden sx={{ position: 'relative', fontSize: 24 }} />
      <Typography
        component="span"
        sx={{ position: 'relative', fontSize: 13, fontWeight: 600, lineHeight: '16px', textAlign: 'left' }}
      >
        {label}
      </Typography>
    </ButtonBase>
  );
}
