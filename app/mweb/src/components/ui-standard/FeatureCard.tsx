import type { ReactNode } from 'react';
import { Box, Stack, alpha } from '@mui/material';
import { UI } from './layout';

interface Props {
  children: ReactNode;
  /** Right-side art (a photo or an illustration), faded into the card from its left edge. */
  media?: ReactNode;
  /** How much of the card the media covers. */
  mediaWidth?: string;
  /** A soft accent wash from the left (the host card); off = the plain surface. */
  tinted?: boolean;
  minHeight?: number;
  testId?: string;
}

/** The left-edge fade that lets the media melt into the card instead of meeting it at a seam. */
const FADE = 'linear-gradient(100deg, transparent 0, #000 34%)';

/**
 * The standard's feature card: the surface with 20px corners and a hairline,
 * text on the left, optional media on the right. The text keeps clear of the
 * media's solid part, so it always sits on the card colour (AA by the theme's
 * own pairs). Native twin: FeatureCard.
 */
export default function FeatureCard({ children, media, mediaWidth = '52%', tinted = false, minHeight, testId }: Readonly<Props>) {
  return (
    <Box
      data-testid={testId}
      sx={(theme) => ({
        position: 'relative',
        overflow: 'hidden',
        minHeight,
        borderRadius: UI.cardRadius,
        border: '1px solid var(--duncit-card-border)',
        bgcolor: 'background.paper',
        backgroundImage: tinted
          ? `linear-gradient(120deg, ${alpha(theme.palette.primary.main, 0.22)}, transparent 70%)`
          : 'none',
      })}
    >
      {media && (
        <Box
          aria-hidden
          data-testid={testId ? `${testId}-media` : undefined}
          sx={{ position: 'absolute', top: 0, right: 0, bottom: 0, width: mediaWidth, maskImage: FADE, WebkitMaskImage: FADE }}
        >
          {media}
        </Box>
      )}
      <Stack
        sx={{
          position: 'relative',
          py: UI.cardPadY,
          px: UI.cardPadX,
          gap: 0.5,
          maxWidth: media ? '64%' : '100%',
          minHeight,
          boxSizing: 'border-box',
          justifyContent: 'center',
        }}
      >
        {children}
      </Stack>
    </Box>
  );
}
