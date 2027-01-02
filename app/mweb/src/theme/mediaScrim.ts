import { MEDIA_SCRIM, MEDIA_SCRIM_FADE } from '@duncit/utils';

/**
 * The dark ground for a block of white words over a photo or video: solid
 * behind the whole block however tall it grows, then fading out past it. The
 * block must be positioned. Native twin: components/MediaScrim.
 */
export const mediaScrimSx = (edge: 'top' | 'bottom') =>
  ({
    isolation: 'isolate',
    '&::before': {
      content: '""',
      position: 'absolute',
      zIndex: -1,
      left: 0,
      right: 0,
      top: edge === 'bottom' ? -MEDIA_SCRIM_FADE : 0,
      bottom: edge === 'top' ? -MEDIA_SCRIM_FADE : 0,
      pointerEvents: 'none',
      background: `linear-gradient(to ${edge}, ${MEDIA_SCRIM.clear} 0, ${MEDIA_SCRIM.text} ${MEDIA_SCRIM_FADE}px)`,
    },
  }) as const;
