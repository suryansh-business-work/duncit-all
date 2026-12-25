import { Box, Typography, useTheme } from '@mui/material';
import { scrim } from './learningStyles';
import type { CaptionStyle } from './learningStyle';

interface Props {
  line: string | null;
  captionStyle: CaptionStyle;
  /** How much of the bottom the controls take, in px (0 while hidden): the line sits above them. */
  inset: number;
  /** The floating player: the line is smaller. */
  compact?: boolean;
}

/** How much larger than body text each size is. */
const SIZE_SCALE = { sm: 0.9, md: 1.15, lg: 1.5, xl: 2 } as const;
const COLOR_KEY = { white: 'common.white', yellow: 'warning.light', cyan: 'info.light', green: 'success.light' } as const;

/** The subtitle line over the picture, in the viewer's size, colour, background and place. */
export default function LearningCaptionOverlay({ line, captionStyle, inset, compact = false }: Readonly<Props>) {
  const theme = useTheme();
  if (!line) return null;
  const top = captionStyle.position === 'top';
  const background = { none: 'transparent', dim: scrim(theme), solid: theme.palette.common.black }[captionStyle.background];
  const edge = theme.spacing(2);
  const scale = SIZE_SCALE[captionStyle.size] * (compact ? 0.6 : 1);
  return (
    <Box
      sx={{
        position: 'absolute',
        insetInline: 0,
        [top ? 'top' : 'bottom']: top || inset === 0 ? edge : `calc(${inset}px + ${edge})`,
        px: 2,
        textAlign: 'center',
        pointerEvents: 'none',
        transition: theme.transitions.create('bottom'),
      }}
    >
      <Typography
        component="span"
        data-testid="learning-caption"
        sx={{
          bgcolor: background,
          color: COLOR_KEY[captionStyle.color],
          fontSize: `calc(${scale} * ${theme.typography.body1.fontSize})`,
          px: 1,
          py: 0.5,
          borderRadius: 1,
          whiteSpace: 'pre-line',
          textShadow: captionStyle.background === 'none' ? `0 0 ${theme.spacing(0.5)} ${theme.palette.common.black}` : 'none',
        }}
      >
        {line}
      </Typography>
    </Box>
  );
}
