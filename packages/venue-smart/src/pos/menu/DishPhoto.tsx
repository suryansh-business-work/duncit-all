import { useState } from 'react';
import { Box } from '@mui/material';
import RestaurantIcon from '@mui/icons-material/Restaurant';
import { radii } from '@duncit/auth-tokens';

interface Props {
  /** The dish's first photo; none, or one that no longer loads, shows a plain mark. */
  url: string | null | undefined;
  testId: string;
}

/** A dish's photo across its card. The card already says the name, so the picture is decoration. */
export default function DishPhoto({ url, testId }: Readonly<Props>) {
  const [broken, setBroken] = useState(false);
  return (
    <Box sx={{ aspectRatio: '16 / 9', mb: 1, borderRadius: `${radii.xs}px`, overflow: 'hidden', display: 'grid', placeItems: 'center', bgcolor: 'action.hover', color: 'text.secondary' }}>
      {url && !broken ? (
        <Box
          component="img"
          src={url}
          alt=""
          loading="lazy"
          onError={() => setBroken(true)}
          data-testid={testId}
          sx={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
        />
      ) : (
        <RestaurantIcon />
      )}
    </Box>
  );
}
