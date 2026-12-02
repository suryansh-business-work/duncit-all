import type { ReactNode } from 'react';
import { Box, alpha } from '@mui/material';
import { UI } from './layout';

interface Props {
  /** The city's photo; without one the header is the plain page ground. */
  photoUrl?: string | null;
  children: ReactNode;
  testId?: string;
}

/** The photo fades out downwards and from the left, where the brand and the text sit. */
const PHOTO_FADE = 'linear-gradient(180deg, #000 38%, transparent 92%), linear-gradient(90deg, transparent, #000 40%)';

/**
 * The standard's header shell: the selected city's photo behind the header
 * content, faded down into the page and scrimmed with the page colour so the
 * text over it keeps the theme's AA contrast in light and dark. Native twin:
 * CityPhotoHeader.
 */
export default function CityPhotoHeader({ photoUrl, children, testId = 'city-photo-header' }: Readonly<Props>) {
  return (
    <Box data-testid={testId} sx={{ position: 'relative', isolation: 'isolate', px: UI.gutter, pt: UI.gutter, pb: UI.innerGap }}>
      {photoUrl && (
        <Box
          aria-hidden
          data-testid={`${testId}-photo`}
          sx={(theme) => ({
            position: 'absolute',
            inset: 0,
            zIndex: -1,
            overflow: 'hidden',
            '&::before': {
              content: '""',
              position: 'absolute',
              inset: 0,
              left: '25%',
              backgroundImage: `url(${JSON.stringify(photoUrl)})`,
              backgroundSize: 'cover',
              backgroundPosition: 'center top',
              maskImage: PHOTO_FADE,
              WebkitMaskImage: PHOTO_FADE,
              maskComposite: 'intersect',
              WebkitMaskComposite: 'source-in',
            },
            // The page colour over the photo: the text reads on it whatever the photo is.
            '&::after': {
              content: '""',
              position: 'absolute',
              inset: 0,
              background: `linear-gradient(180deg, ${alpha(theme.palette.background.default, 0.25)}, ${alpha(theme.palette.background.default, 0.5)} 60%, ${theme.palette.background.default} 98%)`,
            },
          })}
        />
      )}
      {children}
    </Box>
  );
}
