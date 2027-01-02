import type { ReactNode } from 'react';
import { Box } from '@mui/material';
import EventIcon from '@mui/icons-material/Event';
import { POD_COVER_RATIO } from '@duncit/utils';
import WholePicture from '../../components/WholePicture';

interface Props {
  /** The pod's cover; none shows an icon on the soft ground. */
  src: string | undefined;
  testId?: string;
  /** What sits on the photo's top-left corner (the status chip). */
  children: ReactNode;
}

/** The booking's photo across its card, 16:9 and never cut. Native twin:
 * PodHistoryCover. */
export default function PodHistoryCover({ src, testId, children }: Readonly<Props>) {
  return (
    <Box
      data-testid={testId}
      sx={{
        position: 'relative',
        width: '100%',
        aspectRatio: String(POD_COVER_RATIO),
        overflow: 'hidden',
        bgcolor: 'action.hover',
        display: 'grid',
        placeItems: 'center',
        color: 'text.secondary',
      }}
    >
      {src ? <WholePicture src={src} /> : <EventIcon sx={{ fontSize: 40 }} />}
      <Box sx={{ position: 'absolute', top: 12, left: 12 }}>{children}</Box>
    </Box>
  );
}
