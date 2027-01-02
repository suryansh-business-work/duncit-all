import { useState } from 'react';
import Box from '@mui/material/Box';
import ImageNotSupportedIcon from '@mui/icons-material/ImageNotSupported';
import { radii } from '@duncit/auth-tokens';

const SIZE = { width: 96, height: 54, borderRadius: `${radii.xs}px`, flexShrink: 0 };

/**
 * The offer's 16:9 cover, whole. A template's URL is whatever was uploaded for
 * it, and an image that has since been deleted or moved 404s at request time
 * rather than arriving empty — so the dead URL is caught on its error event and
 * swapped for a placeholder instead of the browser's broken-image glyph.
 */
export function AutoPodThumb({ url }: Readonly<{ url: string }>) {
  const [broken, setBroken] = useState(false);
  if (broken) {
    return (
      <Box sx={{ ...SIZE, display: 'flex', alignItems: 'center', justifyContent: 'center', bgcolor: 'action.hover', color: 'text.disabled' }}>
        <ImageNotSupportedIcon />
      </Box>
    );
  }
  return (
    <Box
      component="img"
      src={url}
      alt=""
      onError={() => setBroken(true)}
      sx={{ ...SIZE, objectFit: 'contain', bgcolor: 'action.hover' }}
    />
  );
}
