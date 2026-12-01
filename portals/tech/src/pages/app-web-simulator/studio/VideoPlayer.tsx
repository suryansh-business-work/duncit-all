import type { Ref } from 'react';
import { Box } from '@mui/material';

interface Props {
  src: string;
  poster: string;
  /** The accessible name of the player. */
  label: string;
  ref?: Ref<HTMLVideoElement>;
}

/** Plays a private file by its signed link. A finished video draws its captions in the picture and offers them as a file. */
export default function VideoPlayer({ src, poster, label, ref }: Readonly<Props>) {
  return (
    // eslint-disable-next-line jsx-a11y/media-has-caption -- a raw recording has no captions; a finished video has them in the picture and as a file
    <Box
      component="video"
      ref={ref}
      src={src}
      poster={poster}
      controls
      playsInline
      preload="metadata"
      aria-label={label}
      sx={{ width: '100%', maxHeight: '60vh', borderRadius: 1, bgcolor: 'action.hover' }}
    />
  );
}
