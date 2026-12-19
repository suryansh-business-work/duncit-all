import { Box } from '@mui/material';

/** The picture's shape (width over height) before the first one arrives: a phone stands upright, a CCTV camera is wide. */
export const PHONE_ASPECT = 3 / 4;
export const CCTV_ASPECT = 16 / 9;

/** An upright picture gets a narrower frame than a wide one, so both fit on one screen. */
export const frameMaxWidth = (aspect: number): number => (aspect < 1 ? 420 : 640);

interface Props {
  src: string;
  /** Told when the picture's own shape is known. */
  onAspect: (aspect: number) => void;
}

/** The newest picture of a live camera, filling its frame. The frame itself carries the words for a screen reader. */
export function LivePicture({ src, onAspect }: Readonly<Props>) {
  return (
    <Box
      component="img"
      src={src}
      alt=""
      draggable={false}
      onLoad={({ currentTarget }: { currentTarget: HTMLImageElement }) => {
        const { naturalWidth, naturalHeight } = currentTarget;
        if (naturalWidth > 0 && naturalHeight > 0) onAspect(naturalWidth / naturalHeight);
      }}
      sx={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'contain', pointerEvents: 'none' }}
      data-testid="live-picture"
    />
  );
}
