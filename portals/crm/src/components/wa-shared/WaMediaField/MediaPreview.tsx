import { Box, Stack, Typography } from '@mui/material';
import InsertDriveFileIcon from '@mui/icons-material/InsertDriveFile';

interface Props {
  kind: string;
  src: string;
  /** The file's name; also what a screen reader hears. */
  name: string;
  alt: string;
}

const BOX_SX = { maxWidth: '100%', maxHeight: 220, borderRadius: 1, display: 'block' } as const;

/** A photo, video, audio clip or document as it will look, or was sent. */
export default function MediaPreview({ kind, src, name, alt }: Readonly<Props>) {
  if (kind === 'IMAGE') return <Box component="img" src={src} alt={alt} sx={BOX_SX} />;
  if (kind === 'VIDEO') {
    return (
      <Box component="video" src={src} controls aria-label={alt} sx={BOX_SX}>
        <track kind="captions" />
      </Box>
    );
  }
  if (kind === 'AUDIO') {
    return (
      <Box component="audio" src={src} controls aria-label={alt} sx={{ width: '100%' }}>
        <track kind="captions" />
      </Box>
    );
  }
  return (
    <Stack direction="row" spacing={1} sx={{ alignItems: 'center', minWidth: 0 }}>
      <InsertDriveFileIcon color="action" />
      <Typography variant="body2" noWrap>
        {name}
      </Typography>
    </Stack>
  );
}
