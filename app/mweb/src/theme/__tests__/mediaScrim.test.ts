import { describe, expect, it } from 'vitest';
import { MEDIA_SCRIM, MEDIA_SCRIM_FADE } from '@duncit/utils';
import { mediaScrimSx } from '../mediaScrim';

describe('mediaScrimSx', () => {
  it('grounds a block at the foot of a picture and fades out above it', () => {
    const scrim = mediaScrimSx('bottom')['&::before'];
    expect(scrim).toMatchObject({ top: -MEDIA_SCRIM_FADE, bottom: 0, zIndex: -1, pointerEvents: 'none' });
    // Full strength is reached exactly where the block starts, and holds to its foot.
    expect(scrim.background).toBe(`linear-gradient(to bottom, ${MEDIA_SCRIM.clear} 0, ${MEDIA_SCRIM.text} ${MEDIA_SCRIM_FADE}px)`);
  });

  it('grounds a block at the top and fades out under it', () => {
    const scrim = mediaScrimSx('top')['&::before'];
    expect(scrim).toMatchObject({ top: 0, bottom: -MEDIA_SCRIM_FADE });
    expect(scrim.background).toBe(`linear-gradient(to top, ${MEDIA_SCRIM.clear} 0, ${MEDIA_SCRIM.text} ${MEDIA_SCRIM_FADE}px)`);
  });
});
